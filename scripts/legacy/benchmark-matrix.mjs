import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ARM_IDS } from "../bench/arms.mjs";
import { buildPrompt, promptSha256 } from "../bench/brief.mjs";
import { readDocument } from "../bench/document.mjs";
import { createInstrument } from "./benchmark-instrument.mjs";
import { assertBenchmark } from "../benchmark-schema.mjs";
import { checkTaskSemantics, readTask, verifyGroundTruth } from "../benchmark-task.mjs";
import { fullCommitAt, repositoryRoot } from "../repository.mjs";
import { sha256 } from "../stable-json.mjs";

export function loadTasks(projectDir) {
  const tasks = [];
  for (const entry of readdirSync(projectDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || ["matrices", "reports", "results", "runs"].includes(entry.name)) continue;
    for (const file of readdirSync(join(projectDir, entry.name)).filter((name) => name.endsWith(".json"))) {
      tasks.push(readTask(join(projectDir, entry.name, file)));
    }
  }
  const ids = tasks.map((task) => task.id);
  if (new Set(ids).size !== ids.length) throw new Error("task ids must be unique within a project");
  return tasks;
}

function counterbalancedCells(tasks, arms, models, repetitions, details) {
  const cells = [];
  for (let repetition = 1; repetition <= repetitions; repetition++) {
    const taskOrder = repetition % 2 ? tasks : [...tasks].reverse();
    const armOrder = repetition % 2 ? arms : [...arms].reverse();
    for (const task of taskOrder) for (const model of models) for (const arm of armOrder) {
      const detail = details.get(task.id);
      const document = readDocument(detail.projectDir, task, arm);
      if (arm !== "control" && !document) throw new Error(`${task.id}/${arm}: model document is missing`);
      const core = {
        taskId: task.id,
        taskSha256: detail.taskSha256,
        groundTruthSha256: sha256(task.groundTruth),
        repositoryCommit: detail.repositoryCommit,
        arm,
        document: document && { path: document.path, sha256: document.sha256, bytes: document.bytes },
        promptSha256: promptSha256(buildPrompt(task, document)),
        instrumentSha256: detail.instrumentSha256,
        model,
        repetition,
      };
      cells.push({ cellId: sha256(core), ...core });
    }
  }
  return cells;
}

export function createMatrix({
  projectDir, tasks, arms, models, repetitions, claudeCliVersion, createdAt,
  mode = "confirmatory",
}) {
  if (!arms.includes("control") || !arms.some((arm) => arm !== "control")) {
    throw new Error("matrix requires control and at least one treatment arm");
  }
  if (arms.some((arm) => !ARM_IDS.includes(arm)) || new Set(arms).size !== arms.length) {
    throw new Error("matrix arms must be unique registered arms");
  }
  if (mode === "confirmatory" && !tasks.some((task) => task.role === "floor")) {
    throw new Error("a confirmatory matrix requires a floor task");
  }
  if (!tasks.some((task) => task.role === "trap")) throw new Error("a matrix requires a trap task");
  if (!Number.isSafeInteger(repetitions) || repetitions < 1) throw new Error("repetitions must be positive");

  const { instrument, instrumentSha256 } = createInstrument(claudeCliVersion);
  const checkout = repositoryRoot();
  for (const task of tasks) verifyGroundTruth(task, checkout);
  const details = new Map(tasks.map((task) => [task.id, {
    projectDir,
    taskSha256: sha256(task),
    repositoryCommit: fullCommitAt(checkout, task.commit),
    instrumentSha256,
  }]));
  const cells = counterbalancedCells(tasks, arms, models, repetitions, details);
  const core = {
    protocolVersion: 1,
    createdAt,
    mode,
    project: projectDir,
    instrument,
    instrumentSha256,
    tasks: [...tasks].sort((left, right) => left.id.localeCompare(right.id)),
    arms,
    models,
    repetitions,
    cells,
  };
  const matrix = { ...core, matrixId: sha256(core) };
  return verifyMatrix(assertBenchmark(matrix, "matrix"));
}

const without = (object, omitted) => Object.fromEntries(
  Object.entries(object).filter(([key]) => !omitted.includes(key))
);

export function verifyMatrix(matrix) {
  if (sha256(matrix.instrument) !== matrix.instrumentSha256) {
    throw new Error("matrix instrument hash does not match its contents");
  }
  if (sha256(without(matrix, ["matrixId"])) !== matrix.matrixId) {
    throw new Error("matrix id does not match its contents");
  }
  const expected = new Set();
  const tasks = new Map();
  for (const task of matrix.tasks) {
    checkTaskSemantics(task);
    if (tasks.has(task.id)) throw new Error(`matrix repeats task ${task.id}`);
    tasks.set(task.id, task);
  }
  if (!matrix.tasks.some((task) => task.role === "trap")) {
    throw new Error("a matrix requires at least one trap task");
  }
  if (!matrix.arms.includes("control") || !matrix.arms.some((arm) => arm !== "control")) {
    throw new Error("matrix requires control and treatment arms");
  }
  for (const task of matrix.tasks) for (const model of matrix.models) {
    for (let repetition = 1; repetition <= matrix.repetitions; repetition++) {
      for (const arm of matrix.arms) expected.add(`${task.id}\0${model}\0${repetition}\0${arm}`);
    }
  }
  const actual = new Set();
  for (const cell of matrix.cells) {
    const task = tasks.get(cell.taskId);
    const key = `${cell.taskId}\0${cell.model}\0${cell.repetition}\0${cell.arm}`;
    if (actual.has(key)) throw new Error(`matrix repeats cell coordinates ${key}`);
    actual.add(key);
    if (!expected.has(key)) throw new Error(`matrix contains unexpected cell coordinates ${key}`);
    if (sha256(without(cell, ["cellId"])) !== cell.cellId) throw new Error(`${cell.cellId}: invalid cell id`);
    if (cell.instrumentSha256 !== matrix.instrumentSha256) throw new Error(`${cell.cellId}: wrong instrument`);
    if (sha256(task) !== cell.taskSha256) throw new Error(`${cell.cellId}: wrong task hash`);
    if (sha256(task.groundTruth) !== cell.groundTruthSha256) {
      throw new Error(`${cell.cellId}: wrong ground-truth hash`);
    }
    if (task.commit !== cell.repositoryCommit) throw new Error(`${cell.cellId}: wrong repository commit`);
    if (cell.arm === "control" && cell.document !== null) {
      throw new Error(`${cell.cellId}: control cell carries a model document`);
    }
    if (cell.arm !== "control" && cell.document === null) {
      throw new Error(`${cell.cellId}: treatment cell has no model document`);
    }
  }
  if (actual.size !== expected.size) throw new Error(`matrix has ${actual.size} of ${expected.size} required cells`);
  if (matrix.mode === "confirmatory" && !matrix.tasks.some((task) => task.role === "floor")) {
    throw new Error("a confirmatory matrix requires a floor task");
  }
  return matrix;
}

export function readMatrix(path) {
  const matrix = assertBenchmark(JSON.parse(readFileSync(path, "utf8")), "matrix", path);
  return verifyMatrix(matrix);
}

export function writeMatrix(matrix) {
  const directory = join(matrix.project, "matrices");
  const path = join(directory, `${matrix.matrixId}.json`);
  if (existsSync(path)) throw new Error(`${path} already exists; matrices are immutable`);
  mkdirSync(directory, { recursive: true });
  const temporary = `${path}.tmp-${process.pid}`;
  writeFileSync(temporary, `${JSON.stringify(matrix, null, 2)}\n`, { flag: "wx" });
  renameSync(temporary, path);
  return path;
}

export const installedClaudeVersion = () =>
  execFileSync("claude", ["--version"], { encoding: "utf8" }).trim();
