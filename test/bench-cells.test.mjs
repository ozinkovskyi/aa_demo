import assert from "node:assert/strict";
import test from "node:test";
import { reasonRunIsInvalid } from "../scripts/bench/cells.mjs";

const CONDITION = "c".repeat(64);
const COMMIT = "d98f64bb00e2c04940dc0cb565001607aa226446";

const matrix = { matrixId: "m".repeat(64), conditionSha256: CONDITION };
const cell = { cellId: "e".repeat(64), repositoryCommit: COMMIT, model: "sonnet" };

/** A run that passes every rule, so each test can break exactly one. */
const run = (over = {}) => ({
  matrixId: matrix.matrixId,
  cellId: cell.cellId,
  conditionSha256: CONDITION,
  repositoryCommit: COMMIT,
  requestedModel: "sonnet",
  actualModel: "claude-sonnet-5",
  responseStatus: "success",
  arenaCleanAfter: true,
  answer: { files: ["src/a.ts"], symbols: [] },
  observed: { tools: ["Read", "Grep", "Glob", "StructuredOutput"], permissionMode: "dontAsk" },
  ...over,
});

test("a run meeting every rule is valid", () => {
  assert.equal(reasonRunIsInvalid(run(), matrix, cell), null);
});

test("a run whose condition was never read back is refused", () => {
  /* The fail-open this closes: `observed` is not a required field, so a record
     without it validated, and the rule used to guard on the field being present
     rather than demand it. A run nobody verified then entered an aggregate
     indistinguishably from a verified one. */
  const { observed, ...withoutObserved } = run();
  assert.equal(reasonRunIsInvalid(withoutObserved, matrix, cell), "condition never read back");
});

test("a run that observed no tools is refused", () => {
  assert.equal(reasonRunIsInvalid(run({ observed: { tools: [] } }), matrix, cell), "observed no tools");
});

test("a run carrying another condition is refused", () => {
  const reason = reasonRunIsInvalid(run({ conditionSha256: "f".repeat(64) }), matrix, cell);
  assert.equal(reason, "different condition");
});

test("a run answered by a different model than was asked for is refused", () => {
  /* Requesting sonnet and being answered by the housekeeping model would once
     have passed as valid while carrying a false statement about what was
     measured. */
  const reason = reasonRunIsInvalid(run({ actualModel: "claude-haiku-4-5-20251001" }), matrix, cell);
  assert.match(reason, /answered by claude-haiku/);
});

test("a run that left the arena dirty is refused, not quietly counted", () => {
  assert.equal(reasonRunIsInvalid(run({ arenaCleanAfter: false }), matrix, cell), "arena dirty after the run");
});

test("a failed or answerless run is refused", () => {
  assert.equal(reasonRunIsInvalid(run({ responseStatus: "failed" }), matrix, cell), "response status failed");
  assert.equal(reasonRunIsInvalid(run({ answer: null }), matrix, cell), "no structured answer");
});

test("a run belonging to another matrix or no cell is refused", () => {
  assert.equal(reasonRunIsInvalid(run({ matrixId: "z".repeat(64) }), matrix, cell), "foreign matrix");
  assert.equal(reasonRunIsInvalid(run(), matrix, undefined), "foreign cell");
});

test("a run made at the wrong commit is refused", () => {
  const reason = reasonRunIsInvalid(run({ repositoryCommit: "0".repeat(40) }), matrix, cell);
  assert.equal(reason, "wrong repository commit");
});
