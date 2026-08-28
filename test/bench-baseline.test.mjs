import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  compatibilityOf, createBaseline, incompatibilities, readBaseline, writeBaseline,
} from "../scripts/bench/baseline.mjs";
import { baseline as baselineSection } from "../scripts/bench/sections-audit.mjs";

const SCORING = "5".repeat(64);
const COMMIT = "d98f64bb00e2c04940dc0cb565001607aa226446";

const matrix = (over = {}) => ({
  matrixId: "a".repeat(64),
  project: "bench/trigger-dev-d98f64bb0",
  conditionSha256: "c".repeat(64),
  arms: ["toon", "control"],
  models: ["sonnet"],
  repetitions: 2,
  cells: [
    { taskId: "window-surfaces", arm: "control", repositoryCommit: COMMIT, document: null },
    { taskId: "window-surfaces", arm: "toon", repositoryCommit: COMMIT, document: { sha256: "b".repeat(64) } },
    { taskId: "declarative-delete", arm: "control", repositoryCommit: COMMIT, document: null },
  ],
  ...over,
});

const scorecard = { byModel: { sonnet: { arms: { toon: { treatment: 0.458, control: 0.458 } } } } };

const capture = (over = {}) => createBaseline({
  matrix: matrix(),
  scorecard,
  compatibility: compatibilityOf(matrix(), SCORING),
  capturedAt: "2026-08-28T12:00:00.000Z",
  ...over,
});

test("compatibility carries every dimension a recall figure only means one thing within", () => {
  const compatibility = compatibilityOf(matrix(), SCORING);
  assert.deepEqual(compatibility.tasks, ["declarative-delete", "window-surfaces"]);
  /* Sorted, so two of them compare by value rather than by the order cells
     happened to be generated in. */
  assert.deepEqual(compatibility.arms, ["control", "toon"]);
  assert.deepEqual(compatibility.documents, [{ arm: "toon", sha256: "b".repeat(64) }]);
  assert.deepEqual(compatibility.repositoryCommits, [
    { task: "declarative-delete", commit: COMMIT },
    { task: "window-surfaces", commit: COMMIT },
  ]);
  assert.equal(compatibility.scoringSha256, SCORING);
});

test("a changed document, commit or task set is named as the reason a delta is refused", () => {
  const stored = compatibilityOf(matrix(), SCORING);
  const rerendered = matrix();
  rerendered.cells[1].document = { sha256: "9".repeat(64) };
  assert.deepEqual(incompatibilities(stored, compatibilityOf(rerendered, SCORING)), ["documents"]);

  /* declarative-delete is the task with one cell. A task's commit comes from the
     task, so every cell of it carries the same one; changing it on one cell of a
     two-cell task would just be overwritten by the other. */
  const moved = matrix();
  moved.cells[2].repositoryCommit = "0".repeat(40);
  assert.deepEqual(incompatibilities(stored, compatibilityOf(moved, SCORING)), ["repositoryCommits"]);

  assert.deepEqual(incompatibilities(stored, compatibilityOf(matrix(), "6".repeat(64))), ["scoringSha256"]);
});

test("a baseline is written once and never overwritten", () => {
  const path = join(mkdtempSync(join(tmpdir(), "bench-baseline-")), "baseline.json");
  writeBaseline(path, capture());
  /* Overwriting silently re-points every future delta at a different claim. */
  assert.throws(() => writeBaseline(path, capture()), /not overwritten/);
  assert.equal(readBaseline(path).compatibility.tasks.length, 2);
});

test("an absent baseline is null; one from an older protocol is not", () => {
  const directory = mkdtempSync(join(tmpdir(), "bench-baseline-"));
  assert.equal(readBaseline(join(directory, "missing.json")), null);
  assert.equal(readBaseline(null), null);

  /* The protocol-v0 file on disk keys on a bare commit and has no version at
     all. Reporting it as "no baseline" would be a lie a reader could act on. */
  const legacy = join(directory, "legacy.json");
  writeFileSync(legacy, JSON.stringify({ capturedAt: "2026-08-21", commit: "c668b72c3", arms: {} }));
  assert.deepEqual(readBaseline(legacy), { foreign: true, path: legacy });
});

test("the section refuses a delta it cannot compute, and says which kind of refusal it is", () => {
  const compatibility = compatibilityOf(matrix(), SCORING);

  const none = baselineSection(scorecard, null, compatibility).join("\n");
  assert.match(none, /No baseline is captured/);

  const foreign = baselineSection(scorecard, { foreign: true, path: "old.json" }, compatibility).join("\n");
  assert.match(foreign, /earlier protocol generation/);
  assert.doesNotMatch(foreign, /No baseline is captured/, "an old baseline is not an absent one");

  const rerendered = matrix();
  rerendered.cells[1].document = { sha256: "9".repeat(64) };
  const refused = baselineSection(scorecard, capture(), compatibilityOf(rerendered, SCORING)).join("\n");
  assert.match(refused, /not comparable with this matrix: documents differ/);
});

test("a compatible baseline yields a delta", () => {
  const compatibility = compatibilityOf(matrix(), SCORING);
  const improved = { byModel: { sonnet: { arms: { toon: { treatment: 0.558 } } } } };
  const text = baselineSection(improved, capture(), compatibility).join("\n");
  assert.match(text, /\+10\.0 pp/);
});
