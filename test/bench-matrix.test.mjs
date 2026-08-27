import assert from "node:assert/strict";
import test from "node:test";
import { createMatrix, verifyMatrix } from "../scripts/bench/matrix.mjs";
import { sha256 } from "../scripts/stable-json.mjs";

const withoutIdentity = (matrix) =>
  Object.fromEntries(Object.entries(matrix).filter(([key]) => !["matrixId", "createdAt"].includes(key)));

const COMMIT = "d98f64bb00e2c04940dc0cb565001607aa226446";

const task = (id, role) => ({
  schemaVersion: 1, id, feature: "scheduled-tasks", role,
  repository: "trigger.dev", commit: COMMIT,
  statement: `state the rule for ${id}`,
  groundTruth: {
    files: ["apps/webapp/app/v3/services/deleteTaskSchedule.server.ts"],
    symbols: [{ file: "apps/webapp/app/v3/services/deleteTaskSchedule.server.ts", symbol: "S" }],
    exclusions: [],
  },
  provenance: { kind: "authored", author: "human:test", derivation: "d", verification: "v" },
});

const condition = { tools: ["Read", "Grep", "Glob"], sdkVersion: "0.3.247" };

/* The treatment arm needs a document, and reading one is a filesystem fact about
   the models directory. These tests are about identity, so they use the control
   arm plus a stub treatment that the document reader can satisfy. */
const build = (over = {}) => createMatrix({
  projectDir: "bench/trigger-dev-d98f64bb0",
  tasks: [task("declarative-delete", "floor"), task("window-surfaces", "trap")],
  arms: ["control", "toon"],
  models: ["sonnet"],
  repetitions: 2,
  condition,
  conditionSha256: sha256(condition),
  createdAt: "2026-08-27T10:00:00.000Z",
  resolveCommit: () => COMMIT,
  checkTruth: () => true,
  ...over,
});

test("the same experiment has the same identity whenever it is asked for", () => {
  const morning = build({ createdAt: "2026-08-27T09:00:00.000Z" });
  const afternoon = build({ createdAt: "2026-08-27T15:30:00.000Z" });
  /* The defect this replaces: createdAt was inside the hashed core, so --plan
     printed an id no run would ever register and re-running an interrupted
     sweep re-bought every cell instead of resuming it. */
  assert.equal(morning.matrixId, afternoon.matrixId);
  assert.notEqual(morning.createdAt, afternoon.createdAt);
});

test("changing the experiment changes its identity", () => {
  const base = build().matrixId;
  assert.notEqual(build({ repetitions: 3 }).matrixId, base);
  assert.notEqual(build({ models: ["opus"] }).matrixId, base);
  const other = { ...condition, tools: ["Read"] };
  assert.notEqual(build({ condition: other, conditionSha256: sha256(other) }).matrixId, base);
});

test("a matrix carries one cell per task, arm, model and repetition", () => {
  const matrix = build();
  assert.equal(matrix.cells.length, 2 * 2 * 1 * 2);
  assert.equal(new Set(matrix.cells.map((cell) => cell.cellId)).size, matrix.cells.length);
});

test("arm order alternates between repetitions so one arm does not always pay the cold cache", () => {
  const matrix = build();
  const armsIn = (repetition) =>
    matrix.cells.filter((cell) => cell.repetition === repetition).map((cell) => cell.arm);
  assert.equal(armsIn(1)[0], "control");
  assert.equal(armsIn(2)[0], "toon");
});

test("a confirmatory matrix without a floor task is refused", () => {
  assert.throws(
    () => build({ tasks: [task("window-surfaces", "trap")] }),
    /requires a floor task/
  );
  /* Exploratory is allowed to skip it, and forfeits the protocol verdict. */
  assert.equal(build({ tasks: [task("window-surfaces", "trap")], mode: "exploratory" }).cells.length, 4);
});

test("a tampered matrix does not verify", () => {
  const matrix = build();
  assert.equal(verifyMatrix(matrix), matrix);
  assert.throws(() => verifyMatrix({ ...matrix, repetitions: 9 }), /does not match the experiment/);
  /* The condition summary is inside the hashed core, so editing it is caught by
     the id check. It is not separately checkable against conditionSha256, which
     also covers source the matrix does not carry — a run re-derives that from
     its own source and refuses the matrix if it differs. */
  assert.throws(
    () => verifyMatrix({ ...matrix, condition: { ...condition, tools: [] } }),
    /does not match the experiment/
  );
  const cells = [...matrix.cells];
  cells[0] = { ...cells[0], model: "opus" };
  const swappedCell = { ...matrix, cells };
  assert.throws(
    () => verifyMatrix({ ...swappedCell, matrixId: sha256(withoutIdentity(swappedCell)) }),
    /does not match what it describes/
  );
});

test("createdAt is recorded even though it is not hashed", () => {
  assert.equal(build().createdAt, "2026-08-27T10:00:00.000Z");
});
