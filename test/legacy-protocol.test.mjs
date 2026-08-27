import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { scoreAnswer } from "../scripts/legacy/bench-score.mjs";
import { verifyMatrix } from "../scripts/legacy/benchmark-matrix.mjs";
import { reconcileMatrix } from "../scripts/legacy/benchmark-reconcile.mjs";
import { buildScorecard } from "../scripts/legacy/benchmark-scorecard.mjs";
import { sha256 } from "../scripts/stable-json.mjs";

const HASH = "a".repeat(64);
const COMMIT = "b".repeat(40);
const task = (id, role, files = ["src/a.ts"]) => ({
  schemaVersion: 1,
  id,
  feature: "scheduled-tasks",
  role,
  repository: "example",
  commit: COMMIT,
  statement: "Find the files.",
  groundTruth: { files, symbols: [{ file: files[0], symbol: "target" }], exclusions: [] },
  provenance: { kind: "authored", author: "test", derivation: "fixture", verification: "fixture" },
});

const instrument = {
  protocolVersion: 1,
  runnerVersion: "1",
  runnerSourceSha256: HASH,
  claudeCliVersion: "test",
  tools: ["Read"],
  permissionMode: "dontAsk",
  safeMode: true,
  mcpConfigSha256: HASH,
  settingsSha256: HASH,
  answerSchemaSha256: HASH,
  environmentPolicy: "inherit-auth-without-raw-tracing",
};

function fixtureMatrix() {
  const tasks = [task("trap-task", "trap"), task("floor-task", "floor")];
  const instrumentSha256 = sha256(instrument);
  const cells = [];
  for (const current of tasks) for (const arm of ["control", "toon"]) {
    const core = {
      taskId: current.id,
      taskSha256: sha256(current),
      groundTruthSha256: sha256(current.groundTruth),
      repositoryCommit: COMMIT,
      arm,
      document: arm === "control" ? null : { path: "models/model.toon", sha256: HASH, bytes: 1 },
      promptSha256: HASH,
      instrumentSha256,
      model: "sonnet",
      repetition: 1,
    };
    cells.push({ cellId: sha256(core), ...core });
  }
  const core = {
    protocolVersion: 1,
    createdAt: "2026-08-26T00:00:00.000Z",
    mode: "confirmatory",
    project: "bench/example",
    instrument,
    instrumentSha256,
    tasks,
    arms: ["control", "toon"],
    models: ["sonnet"],
    repetitions: 1,
    cells,
  };
  return { ...core, matrixId: sha256(core) };
}

function runFor(matrix, cell, answer = { files: ["src/a.ts"], symbols: [{ file: "src/a.ts", symbol: "target" }] }, attempt = 1) {
  return {
    protocolVersion: 1,
    matrixId: matrix.matrixId,
    cellId: cell.cellId,
    attempt,
    startedAt: "2026-08-26T00:00:00.000Z",
    completedAt: "2026-08-26T00:00:01.000Z",
    instrumentSha256: matrix.instrumentSha256,
    repositoryCommit: cell.repositoryCommit,
    requestedModel: cell.model,
    actualModel: "claude-sonnet-test",
    responseStatus: "success",
    arenaCleanAfter: true,
    answer,
    usage: {
      inputTokens: 1, cacheWriteTokens: 0, cacheReadTokens: 0,
      outputTokens: 1, totalTokens: 2, usd: 0, toolCalls: 1, milliseconds: 1,
    },
  };
}

test("matrix identity rejects content changes", () => {
  const matrix = fixtureMatrix();
  assert.equal(verifyMatrix(matrix), matrix);
  assert.throws(() => verifyMatrix({ ...matrix, repetitions: 2 }), /matrix id/);
});

test("matrix binds embedded task and ground truth to every cell", () => {
  const matrix = fixtureMatrix();
  const changed = structuredClone(matrix);
  changed.tasks[0].statement = "A changed task.";
  changed.matrixId = sha256(Object.fromEntries(
    Object.entries(changed).filter(([key]) => key !== "matrixId")
  ));
  assert.throws(() => verifyMatrix(changed), /wrong task hash/);
});

test("symbol scoring is exact", () => {
  const truth = task("task", "trap").groundTruth;
  const score = scoreAnswer({
    files: ["src/a.ts"], symbols: [{ file: "src/a.ts", symbol: "target.call" }],
  }, truth);
  assert.equal(score.recall, 1);
  assert.equal(score.symbolRecall, 0);
});

test("reconciliation requires one valid run for every cell", () => {
  const root = mkdtempSync(join(tmpdir(), "aa-bench-"));
  const matrix = fixtureMatrix();
  matrix.project = root;
  const directory = join(root, "runs", matrix.matrixId);
  mkdirSync(directory, { recursive: true });
  for (const cell of matrix.cells) {
    writeFileSync(join(directory, `${cell.cellId}--1.json`), JSON.stringify(runFor(matrix, cell)));
  }
  const reconciled = reconcileMatrix(matrix, root);
  assert.equal(reconciled.complete, true, JSON.stringify({
    missing: reconciled.missing.map(({ cellId }) => cellId),
    invalid: reconciled.invalid,
    rejected: reconciled.rejected,
    foreign: reconciled.foreign,
  }, null, 2));
  assert.doesNotThrow(() => buildScorecard(matrix, reconciled));
  writeFileSync(join(directory, `${matrix.cells[0].cellId}--2.json`), JSON.stringify(runFor(matrix, matrix.cells[0], undefined, 2)));
  const duplicate = reconcileMatrix(matrix, root);
  assert.equal(duplicate.complete, false);
  assert.equal(duplicate.duplicates.length, 1);
});

test("a rejected attempt can be followed by one valid retry", () => {
  const root = mkdtempSync(join(tmpdir(), "aa-bench-retry-"));
  const matrix = fixtureMatrix();
  const directory = join(root, "runs", matrix.matrixId);
  mkdirSync(directory, { recursive: true });
  for (const cell of matrix.cells) {
    if (cell === matrix.cells[0]) {
      const failed = { ...runFor(matrix, cell, null), responseStatus: "failed", diagnostic: "fixture" };
      writeFileSync(join(directory, `${cell.cellId}--1.json`), JSON.stringify(failed));
      writeFileSync(join(directory, `${cell.cellId}--2.json`), JSON.stringify(runFor(matrix, cell, undefined, 2)));
    } else {
      writeFileSync(join(directory, `${cell.cellId}--1.json`), JSON.stringify(runFor(matrix, cell)));
    }
  }
  const reconciled = reconcileMatrix(matrix, root);
  assert.equal(reconciled.complete, true);
  assert.equal(reconciled.rejected.length, 1);
});

test("floor harm overrides a positive trap verdict", () => {
  const root = mkdtempSync(join(tmpdir(), "aa-bench-floor-"));
  const matrix = fixtureMatrix();
  const directory = join(root, "runs", matrix.matrixId);
  mkdirSync(directory, { recursive: true });
  for (const cell of matrix.cells) {
    const isTrapControl = cell.taskId === "trap-task" && cell.arm === "control";
    const isFloorTreatment = cell.taskId === "floor-task" && cell.arm === "toon";
    const answer = isTrapControl || isFloorTreatment
      ? { files: [], symbols: [] }
      : undefined;
    writeFileSync(join(directory, `${cell.cellId}--1.json`), JSON.stringify(runFor(matrix, cell, answer)));
  }
  const result = buildScorecard(matrix, reconcileMatrix(matrix, root));
  assert.equal(result.byModel.sonnet.arms.toon.gap, 1);
  assert.equal(result.byModel.sonnet.arms.toon.reading, "floor-harm");
});
