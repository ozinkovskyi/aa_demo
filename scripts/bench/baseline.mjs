/**
 * The result a later sweep is measured against, and the rules for refusing that.
 *
 * The verdict answers "does the document beat the repository". It cannot answer
 * "did the change we just made to the document make things worse", because its
 * three readings are too coarse: with control at 45.8%, every treatment recall
 * from 35.8% to 55.8% reads no-difference, so twenty points can move without the
 * verdict noticing. A baseline is what makes a smaller movement legible.
 *
 * The whole difficulty is knowing when a delta is meaningless. Recall means
 * something different on either side of a changed task set, a changed commit or a
 * changed document, and a delta computed across one of those reads as a
 * regression that never happened. So a baseline carries the dimensions it is only
 * comparable within, and a mismatch is **named and refused** rather than
 * silently skipped — silence would read as nothing having changed.
 *
 * This module exists because the report has been asking for it since the rewrite
 * and nothing produced it. Worse than nothing: the reader compared
 * `stored.compatibility` against `scorecard.compatibility`, a field the scorer
 * has never returned, so a baseline written with that block would have mismatched
 * on every key forever, and one written without it would have skipped the check
 * entirely and compared across exactly the changes the check exists to catch.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { assertBenchmark } from "../benchmark-schema.mjs";

/**
 * Every dimension a recall figure only means the same thing within.
 *
 * Compatibility is a property of the experiment, not of the scoring, which is why
 * it is assembled here from the matrix rather than returned by the scorer. Adding
 * a field to the scorer's output would rotate the scoring identity for a fact
 * that has nothing to do with how a record is read.
 */
export function compatibilityOf(matrix, scoringSha256) {
  const commits = new Map();
  const documents = new Map();
  for (const cell of matrix.cells) {
    commits.set(cell.taskId, cell.repositoryCommit);
    if (cell.document) documents.set(cell.arm, cell.document.sha256);
  }
  /* Sorted arrays rather than maps. Two objects with the same entries in a
     different order do not compare equal by serialisation, and the comparison is
     the only thing this structure exists for. */
  const sorted = (entries) => [...entries].sort(([left], [right]) => left.localeCompare(right));
  return {
    conditionSha256: matrix.conditionSha256,
    scoringSha256,
    tasks: [...new Set(matrix.cells.map((cell) => cell.taskId))].sort(),
    arms: [...matrix.arms].sort(),
    models: [...matrix.models].sort(),
    repetitions: matrix.repetitions,
    repositoryCommits: sorted(commits).map(([task, commit]) => ({ task, commit })),
    documents: sorted(documents).map(([arm, sha256]) => ({ arm, sha256 })),
  };
}

/** Which dimensions two results differ on, in a stable order. */
export function incompatibilities(stored, current) {
  return Object.keys(current)
    .filter((key) => JSON.stringify(stored?.[key]) !== JSON.stringify(current[key]))
    .sort();
}

export function createBaseline({ matrix, scorecard, compatibility, capturedAt }) {
  return {
    baselineVersion: 2,
    matrixId: matrix.matrixId,
    project: matrix.project,
    capturedAt,
    compatibility,
    byModel: scorecard.byModel,
  };
}

/**
 * Written once and never again.
 *
 * Capturing a baseline is a claim that this result is the thing to measure
 * against. Overwriting one silently re-points every future delta at a different
 * claim, so the file refuses: moving a baseline is a decision that should look
 * like deleting a file, not like running a command twice.
 */
export function writeBaseline(path, baseline) {
  assertBenchmark(baseline, "baselineRecord", path);
  if (existsSync(path)) throw new Error(`${path} already exists; a baseline is not overwritten`);
  mkdirSync(dirname(path), { recursive: true });
  const temporary = `${path}.tmp-${process.pid}`;
  writeFileSync(temporary, `${JSON.stringify(baseline, null, 2)}\n`, { flag: "wx" });
  renameSync(temporary, path);
  return path;
}

/**
 * Null where there is none, a marker where there is one this reader cannot use.
 *
 * A baseline from an earlier protocol generation is not the same thing as no
 * baseline at all, and reporting it as one would be a lie a reader could act on.
 * Two older shapes exist on disk: the protocol-v0 file keyed on a bare commit,
 * and the v1 file keyed on the single instrument hash that was later split into
 * three. Neither is comparable with anything here.
 */
export function readBaseline(path) {
  if (!path || !existsSync(path)) return null;
  const parsed = JSON.parse(readFileSync(path, "utf8"));
  if (parsed.baselineVersion !== 2) return { foreign: true, path };
  return assertBenchmark(parsed, "baselineRecord", path);
}
