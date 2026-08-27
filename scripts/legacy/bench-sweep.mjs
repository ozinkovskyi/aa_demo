#!/usr/bin/env node
/** Create or resume one immutable protocol-v1 benchmark matrix. */
import { execFileSync } from "node:child_process";
import { ARM_IDS } from "../bench/arms.mjs";
import {
  createMatrix, installedClaudeVersion, loadTasks, readMatrix, writeMatrix,
} from "./benchmark-matrix.mjs";
import { reconcileMatrix } from "./benchmark-reconcile.mjs";
import { nextAttempt } from "./benchmark-result.mjs";

function parseOptions(argv) {
  const options = {
    tasks: "all",
    arms: "control,toon",
    models: "sonnet",
    reps: "2",
    project: "bench/trigger-dev",
    mode: "confirmatory",
    matrix: null,
    plan: false,
  };
  const specified = new Set();
  for (let index = 0; index < argv.length; index++) {
    const key = argv[index].replace(/^--/, "");
    specified.add(key);
    if (key === "plan") options.plan = true;
    else if (key in options) {
      if (index + 1 === argv.length) throw new Error(`--${key} needs a value`);
      options[key] = argv[++index];
    } else throw new Error(`unknown option: ${argv[index]}`);
  }
  if (options.matrix) {
    const conflicts = [...specified].filter((key) => !["matrix", "plan"].includes(key));
    if (conflicts.length) throw new Error(`--matrix cannot be combined with --${conflicts.join(", --")}`);
  }
  return options;
}

function selectedTasks(tasks, specification) {
  if (specification === "all") return tasks;
  if (specification === "traps") return tasks.filter((task) => task.role === "trap");
  const wanted = new Set(specification.split(","));
  const selected = tasks.filter((task) => wanted.has(task.id));
  const missing = [...wanted].filter((id) => !selected.some((task) => task.id === id));
  if (missing.length) throw new Error(`unknown tasks: ${missing.join(", ")}`);
  return selected;
}

function newMatrix(options) {
  const arms = options.arms.split(",");
  if (arms.some((arm) => !ARM_IDS.includes(arm))) throw new Error("matrix contains an unknown arm");
  const models = options.models.split(",");
  if (models.some((model) => !model)) throw new Error("models cannot be empty");
  const repetitions = Number(options.reps);
  return createMatrix({
    projectDir: options.project,
    tasks: selectedTasks(loadTasks(options.project), options.tasks),
    arms,
    models,
    repetitions,
    claudeCliVersion: installedClaudeVersion(),
    createdAt: new Date().toISOString(),
    mode: options.mode,
  });
}

let options;
let matrix;
let matrixPath;
try {
  options = parseOptions(process.argv.slice(2));
  if (options.matrix) {
    matrixPath = options.matrix;
    matrix = readMatrix(matrixPath);
  } else {
    matrix = newMatrix(options);
  }
} catch (error) {
  console.error(error.message);
  process.exit(2);
}

const initial = reconcileMatrix(matrix, matrix.project);
console.log(
  `${matrix.mode} matrix ${matrix.matrixId}\n` +
  `${matrix.cells.length} cells · ${initial.valid.size} valid · ${initial.missing.length} missing\n` +
  `instrument ${matrix.instrumentSha256}\n`
);
for (const cell of initial.missing) {
  console.log(`  ${cell.taskId} · ${cell.arm} · ${cell.model} · rep ${cell.repetition}`);
}
if (initial.invalid.length || initial.foreign.length || initial.duplicates.length) {
  console.error("matrix contains invalid, foreign or duplicate attempts; reconcile it before running");
  process.exit(1);
}
if (initial.rejected.length) {
  console.log(`${initial.rejected.length} rejected attempt(s) retained as diagnostics`);
}
if (options.plan || initial.complete) process.exit(0);

if (!matrixPath) matrixPath = writeMatrix(matrix);
for (const [index, cell] of initial.missing.entries()) {
  const attempt = nextAttempt(matrix.project, matrix.matrixId, cell.cellId);
  console.log(`[${index + 1}/${initial.missing.length}] ${cell.taskId} · ${cell.arm} · rep ${cell.repetition}`);
  try {
    execFileSync("node", ["scripts/bench-run.mjs", matrixPath, cell.cellId, String(attempt)], {
      stdio: "inherit",
    });
  } catch {
    console.error("  cell failed; the immutable matrix can be resumed with --matrix");
  }
}

const final = reconcileMatrix(matrix, matrix.project);
console.log(`${final.valid.size}/${matrix.cells.length} valid cells`);
if (!final.complete) process.exit(1);
