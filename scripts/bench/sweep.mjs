#!/usr/bin/env node
/**
 * Plan or run one matrix.
 *
 * `--plan` spends nothing and prints the id the run will actually register. That
 * is only true because `createdAt` left the hashed core: previously the preview
 * printed an id no run would ever use, so it could not be used to address the run
 * it previewed, and re-running an interrupted sweep minted a fresh matrix and
 * re-bought every cell instead of resuming.
 *
 * Cells run in this process, one at a time, each inside its own try. The previous
 * driver spawned a child per cell with `stdio: "inherit"` and a bare `catch {}`,
 * so a cell's exit code, its stderr and its reason reached the terminal and
 * nothing else — a sweep could lose half its cells and the only record of why
 * scrolled past. Here a failure is a value, and the sweep says what it was.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ARM_IDS } from "./arms.mjs";
import { reconcile, failureLines } from "./cells.mjs";
import { createMatrix, loadTasks } from "./matrix.mjs";
import { readRecords } from "./record.mjs";
import { currentCondition, runOne } from "./run.mjs";
import { writeReport } from "./report.mjs";

const DEFAULTS = {
  tasks: "all", arms: "control,toon", models: "sonnet", reps: "2",
  project: "bench/trigger-dev", mode: "confirmatory", matrix: null,
  budget: "8", timeout: "900",
};

function parseOptions(argv) {
  const options = { ...DEFAULTS, plan: false };
  const given = new Set();
  for (let index = 0; index < argv.length; index++) {
    const key = argv[index].replace(/^--/, "");
    given.add(key);
    if (key === "plan") options.plan = true;
    else if (key in options) {
      if (index + 1 === argv.length) throw new Error(`--${key} needs a value`);
      options[key] = argv[++index];
    } else throw new Error(`unknown option: ${argv[index]}`);
  }
  if (options.matrix) {
    const clashes = [...given].filter((key) => !["matrix", "plan", "budget", "timeout"].includes(key));
    if (clashes.length) throw new Error(`--matrix describes the experiment already; drop --${clashes.join(", --")}`);
  }
  return options;
}

const selectTasks = (tasks, specification) => {
  if (specification === "all") return tasks;
  if (specification === "traps") return tasks.filter((task) => task.role === "trap");
  const wanted = new Set(specification.split(","));
  const chosen = tasks.filter((task) => wanted.has(task.id));
  const missing = [...wanted].filter((id) => !chosen.some((task) => task.id === id));
  if (missing.length) throw new Error(`unknown tasks: ${missing.join(", ")}`);
  return chosen;
};

const matrixPath = (matrix) => join(matrix.project, "matrices", `${matrix.matrixId}.json`);

function persist(matrix) {
  const path = matrixPath(matrix);
  mkdirSync(join(matrix.project, "matrices"), { recursive: true });
  /* Registering the same experiment twice is resuming it, not a collision — the
     id is a function of the experiment now, so an identical file is expected. */
  if (!existsSync(path)) writeFileSync(path, `${JSON.stringify(matrix, null, 2)}\n`);
  return path;
}

/** Every matrix registered for a project, for pricing a new one from old runs. */
function loadMatrices(project) {
  const directory = join(project, "matrices");
  if (!existsSync(directory)) return [];
  return readdirSync(directory)
    .filter((name) => name.endsWith(".json"))
    .map((name) => JSON.parse(readFileSync(join(directory, name), "utf8")));
}

/**
 * What a cell has cost before, from records already on disk.
 *
 * A range rather than a figure: the same floor cell has been measured at $0.039,
 * $0.071 and $0.113 in one afternoon, so a single number would imply a precision
 * this does not have. A cell never run before contributes nothing and is named, so
 * the total is never quietly built on a guess — which is what the previous
 * driver's estimate did before it stopped being called at all.
 */
function estimate(matrix) {
  const seen = new Map();
  for (const other of loadMatrices(matrix.project)) {
    const byCell = new Map(other.cells.map((cell) => [cell.cellId, cell]));
    for (const { record } of readRecords(matrix.project, other.matrixId)) {
      const cell = byCell.get(record.cellId);
      if (!cell || record.responseStatus !== "success") continue;
      const key = `${cell.taskId}/${cell.arm}`;
      seen.set(key, [...(seen.get(key) ?? []), record.usage.estimatedUsd]);
    }
  }
  let low = 0;
  let high = 0;
  const unknown = new Set();
  for (const cell of matrix.cells) {
    const costs = seen.get(`${cell.taskId}/${cell.arm}`);
    if (!costs?.length) { unknown.add(`${cell.taskId}/${cell.arm}`); continue; }
    low += Math.min(...costs);
    high += Math.max(...costs);
  }
  return { low, high, unknown: [...unknown] };
}

export async function sweep(options) {
  const matrix = options.matrix
    ? JSON.parse(readFileSync(options.matrix, "utf8"))
    : createMatrix({
      projectDir: options.project,
      tasks: selectTasks(loadTasks(options.project), options.tasks),
      arms: options.arms.split(","),
      models: options.models.split(","),
      repetitions: Number(options.reps),
      mode: options.mode,
      createdAt: new Date().toISOString(),
      ...currentCondition(),
    });

  if (!matrix.arms.every((arm) => ARM_IDS.includes(arm))) throw new Error("matrix contains an unknown arm");

  const before = reconcile(matrix);
  const cost = estimate(matrix);
  console.log(
    `${matrix.mode} matrix ${matrix.matrixId}\n` +
    `${matrix.cells.length} cells · ${before.valid.size} valid · ${before.missing.length} to run\n` +
    `condition ${matrix.conditionSha256}\n`
  );
  for (const cell of before.missing) {
    console.log(`  ${cell.taskId} · ${cell.arm} · ${cell.model} · rep ${cell.repetition}`);
  }
  console.log(
    `\nestimated $${cost.low.toFixed(2)}–$${cost.high.toFixed(2)} from stored runs` +
    `${cost.unknown.length ? `, excluding ${cost.unknown.join(", ")} which has never run` : ""}`
  );

  if (before.invalid.length || before.foreign.length || before.duplicates.length) {
    console.error("\nthis matrix has invalid, foreign or duplicate runs; reconcile it before spending more");
    for (const line of failureLines(before)) console.error(`  ${line}`);
    return { matrix, ok: false };
  }
  if (options.plan || before.complete) return { matrix, ok: true, planned: true };

  persist(matrix);
  const failures = [];
  for (const [index, cell] of before.missing.entries()) {
    const label = `${cell.taskId} · ${cell.arm} · rep ${cell.repetition}`;
    console.log(`\n[${index + 1}/${before.missing.length}] ${label}`);
    try {
      const written = await runOne(matrix, cell.cellId, {
        maxBudgetUsd: Number(options.budget),
        timeoutMs: Number(options.timeout) * 1000,
      });
      console.log(`  ${written.record}`);
    } catch (error) {
      /* Kept as a value and reported at the end. A cell that could not run leaves
         no record at all, so this is the only place its reason survives. */
      failures.push({ label, reason: error.message });
      console.error(`  did not run: ${error.message}`);
    }
  }

  const after = reconcile(matrix);
  console.log(`\n${after.valid.size}/${matrix.cells.length} valid cells`);
  for (const failure of failures) console.error(`  ${failure.label}: ${failure.reason}`);
  const { path } = writeReport(matrix);
  console.log(path);
  return { matrix, ok: after.complete, failures };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let options;
  try {
    options = parseOptions(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
  const { ok } = await sweep(options);
  process.exit(ok ? 0 : 1);
}
