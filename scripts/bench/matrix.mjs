/**
 * The experiment, fixed in writing before any of it is paid for.
 *
 * A matrix names every cell that will run — task, arm, model, repetition, the
 * exact prompt, the exact document, the commit, the condition — and is addressed
 * by the hash of that manifest. Registering it first is what lets a report prove
 * which experiment produced it, rather than describing whatever happened to be on
 * disk when someone asked.
 *
 * `createdAt` is recorded and deliberately *not* hashed. In the previous
 * generation it was inside the hashed core, which meant the same command run twice
 * produced two different matrix ids: `--plan` printed an id no run would ever
 * register, and re-running an interrupted sweep silently re-bought every cell
 * instead of resuming it. That happened twice on this project — the handoff
 * records a preview of `18da13c5…` against a run of `ae346d9e…`. A matrix is
 * identified by the experiment it describes, not by the minute someone typed the
 * command.
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { ARM_IDS } from "./arms.mjs";
import { buildPrompt, promptSha256 } from "./brief.mjs";
import { readDocument } from "./document.mjs";
import { checkTaskSemantics, readTask, verifyGroundTruth } from "../benchmark-task.mjs";
import { sha256 } from "../stable-json.mjs";
import { clonePath, fullCommit } from "./arena.mjs";

const GENERATED = ["matrices", "reports", "results", "runs"];

/**
 * Tasks are every JSON file in every feature directory of a project.
 *
 * The list of directories that are *not* feature directories is stated once, here.
 * It used to be written twice, and the copy in the v0 reporter was never updated
 * when protocol v1 added `matrices/` and `runs/` — so that reporter now walks a
 * directory of run records, tries to parse one as a task, and dies on `EISDIR`
 * against every project on disk.
 */
export function loadTasks(projectDir) {
  const tasks = [];
  for (const entry of readdirSync(projectDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || GENERATED.includes(entry.name)) continue;
    for (const file of readdirSync(join(projectDir, entry.name)).filter((name) => name.endsWith(".json"))) {
      tasks.push(readTask(join(projectDir, entry.name, file)));
    }
  }
  const ids = tasks.map((task) => task.id);
  if (new Set(ids).size !== ids.length) throw new Error("task ids must be unique within a project");
  return tasks;
}

/**
 * Cells in a deterministic order that alternates what runs first.
 *
 * Consecutive cells share a warm prompt cache and the first after a cold one pays
 * for it alone, so a fixed arm order would hand one arm that bill every time.
 * Reversing on even repetitions spreads it across both.
 */
function counterbalanced({ tasks, arms, models, repetitions, details }) {
  const cells = [];
  for (let repetition = 1; repetition <= repetitions; repetition++) {
    const taskOrder = repetition % 2 ? tasks : [...tasks].reverse();
    const armOrder = repetition % 2 ? arms : [...arms].reverse();
    for (const task of taskOrder) {
      for (const model of models) {
        for (const arm of armOrder) {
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
            conditionSha256: detail.conditionSha256,
            model,
            repetition,
          };
          cells.push({ cellId: sha256(core), ...core });
        }
      }
    }
  }
  return cells;
}

/* `resolveCommit` and `checkTruth` are parameters with real defaults so the
   identity rules can be tested without a clone of the subject repository on the
   machine running the tests. Nothing else may reach out to git from in here. */
export function createMatrix({
  projectDir, tasks, arms, models, repetitions, condition, conditionSha256, createdAt,
  mode = "confirmatory",
  resolveCommit = (revision) => fullCommit(revision, clonePath()),
  checkTruth = (task) => verifyGroundTruth(task, clonePath()),
}) {
  if (!arms.includes("control") || !arms.some((arm) => arm !== "control")) {
    throw new Error("a matrix needs the control arm and at least one treatment arm");
  }
  if (arms.some((arm) => !ARM_IDS.includes(arm)) || new Set(arms).size !== arms.length) {
    throw new Error("matrix arms must be unique registered arms");
  }
  if (mode === "confirmatory" && !tasks.some((task) => task.role === "floor")) {
    throw new Error("a confirmatory matrix requires a floor task: without one, harm cannot be ruled out");
  }
  if (!tasks.some((task) => task.role === "trap")) throw new Error("a matrix requires a trap task");
  if (!Number.isSafeInteger(repetitions) || repetitions < 1) throw new Error("repetitions must be positive");

  for (const task of tasks) checkTruth(task);
  const details = new Map(tasks.map((task) => [task.id, {
    projectDir,
    taskSha256: sha256(task),
    repositoryCommit: resolveCommit(task.commit),
    conditionSha256,
  }]));

  /* Hashed: the experiment. Unhashed: when someone asked for it. */
  const core = {
    protocolVersion: 1,
    recordVersion: 2,
    mode,
    project: projectDir,
    condition,
    conditionSha256,
    tasks: [...tasks].sort((left, right) => left.id.localeCompare(right.id)),
    arms,
    models,
    repetitions,
    cells: counterbalanced({ tasks, arms, models, repetitions, details }),
  };
  return verifyMatrix({ ...core, matrixId: sha256(core), createdAt });
}

const without = (object, omitted) =>
  Object.fromEntries(Object.entries(object).filter(([key]) => !omitted.includes(key)));

export function verifyMatrix(matrix) {
  if (sha256(without(matrix, ["matrixId", "createdAt"])) !== matrix.matrixId) {
    throw new Error("matrix id does not match the experiment it describes");
  }
  /* `condition` is the readable summary of what the agent was; `conditionSha256`
     additionally covers the source that decides it, which a matrix does not carry
     and could not carry usefully. So they are not checkable against each other
     here — both sit inside the hashed core, so the id check above already binds
     them, and a run re-derives the identity from its own source and refuses the
     matrix if it differs. That comparison is the one that means something. */
  const seen = new Set();
  for (const task of matrix.tasks) {
    checkTaskSemantics(task);
    if (seen.has(task.id)) throw new Error(`matrix repeats task ${task.id}`);
    seen.add(task.id);
  }
  const expected = matrix.tasks.length * matrix.models.length * matrix.arms.length * matrix.repetitions;
  if (matrix.cells.length !== expected) {
    throw new Error(`matrix has ${matrix.cells.length} cells; its own dimensions require ${expected}`);
  }
  for (const cell of matrix.cells) {
    if (cell.cellId !== sha256(without(cell, ["cellId"]))) {
      throw new Error(`cell ${cell.cellId} does not match what it describes`);
    }
    if (cell.conditionSha256 !== matrix.conditionSha256) {
      throw new Error(`cell ${cell.cellId} was built under a different condition`);
    }
  }
  return matrix;
}

export const cellOf = (matrix, cellId) => {
  const cell = matrix.cells.find((candidate) => candidate.cellId === cellId);
  if (!cell) throw new Error(`${cellId} is not a cell of matrix ${matrix.matrixId}`);
  return cell;
};

export const taskOf = (matrix, taskId) => {
  const task = matrix.tasks.find((candidate) => candidate.id === taskId);
  if (!task) throw new Error(`${taskId} is not a task of matrix ${matrix.matrixId}`);
  return task;
};
