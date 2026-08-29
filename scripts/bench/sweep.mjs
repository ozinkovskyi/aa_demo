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
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, openSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ARM_IDS } from "./arms.mjs";
import { reconcile, failureLines } from "./cells.mjs";
import { createMatrix, loadTasks } from "./matrix.mjs";
import { readRecords } from "./record.mjs";
import { currentCondition, runOne } from "./run.mjs";
import { writeReport } from "./report.mjs";

const DEFAULTS = {
  tasks: "all", arms: "control,toon", models: "sonnet", reps: "2",
  project: "bench/trigger-dev", mode: "confirmatory", matrix: null,
  budget: "8", timeout: "900", "only-arm": null,
};

/**
 * Re-launch detached, writing to a log.
 *
 * Sixteen cells take the better part of an hour and the sweep only writes a cell
 * when that cell finishes, so anything that kills the parent — a tool's own
 * timeout, a closed terminal — bills a cell and loses it. Detached, the sweep
 * outlives whatever started it; resuming is the same command either way, because
 * a matrix id is a function of the experiment.
 */
function relaunchDetached(argv) {
  const logPath = join(tmpdir(), `bench-sweep-${process.pid}.log`);
  const log = openSync(logPath, "a");
  const child = spawn(process.execPath, [fileURLToPath(import.meta.url), ...argv.filter((a) => a !== "--detach")], {
    detached: true,
    stdio: ["ignore", log, log],
  });
  child.unref();
  console.log(`sweep ${child.pid} detached\n${logPath}\n\ntail -f ${logPath}`);
}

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
    const clashes = [...given].filter((key) => !["matrix", "plan", "budget", "timeout", "only-arm"].includes(key));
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
 * What the cells still to run have cost before, from records already on disk.
 *
 * A range rather than a figure: the same floor cell has been measured at $0.039,
 * $0.071 and $0.113 in one afternoon, so a single number would imply a precision
 * this does not have. A cell never run before contributes nothing and is named, so
 * the total is never quietly built on a guess — which is what the previous
 * driver's estimate did before it stopped being called at all.
 *
 * The range is over samples, and is **not** a bound. Summing every cell's cheapest
 * observation against every cell's dearest gives the range of the mean, not the
 * range of the outcome, and with two or three repetitions the dearest observation
 * is itself well short of the tail. That is how a sweep quoted at $6.89–$7.61 cost
 * $8.30. The ceiling `--budget` enforces per cell is reported beside it, because
 * that one is a bound.
 *
 * Three narrower faults fixed at the same time. The key carries the model, so a
 * two-model sweep cannot price opus cells from sonnet's history. Only the cells
 * that will actually run are priced, so a resume no longer re-quotes what has
 * already been paid for. And costs are pooled only from runs made under this
 * condition, because a retired condition carries a different price table.
 */
function estimate(matrix, missing, budgetPerCell) {
  const seen = new Map();
  for (const other of loadMatrices(matrix.project)) {
    if (other.conditionSha256 !== matrix.conditionSha256) continue;
    const byCell = new Map(other.cells.map((cell) => [cell.cellId, cell]));
    for (const { record } of readRecords(matrix.project, other.matrixId)) {
      const cell = byCell.get(record.cellId);
      if (!cell || record.responseStatus !== "success") continue;
      const key = `${cell.taskId}/${cell.arm}/${cell.model}`;
      seen.set(key, [...(seen.get(key) ?? []), record.usage.estimatedUsd]);
    }
  }
  let low = 0;
  let high = 0;
  let expected = 0;
  let samples = Infinity;
  const unknown = new Set();
  for (const cell of missing) {
    const key = `${cell.taskId}/${cell.arm}/${cell.model}`;
    const costs = seen.get(key);
    if (!costs?.length) { unknown.add(key); continue; }
    low += Math.min(...costs);
    high += Math.max(...costs);
    expected += costs.reduce((total, cost) => total + cost, 0) / costs.length;
    samples = Math.min(samples, costs.length);
  }
  return {
    low, high, expected,
    samples: Number.isFinite(samples) ? samples : 0,
    ceiling: missing.length * budgetPerCell,
    unknown: [...unknown],
  };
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
  const onlyArm = options["only-arm"];
  if (onlyArm && !matrix.arms.includes(onlyArm)) {
    throw new Error(`--only-arm ${onlyArm}: this matrix has ${matrix.arms.join(", ")}`);
  }
  /* The filter chooses what this session buys. It never touches the matrix, which
     is a function of the experiment and therefore identical in every session that
     asks for it — that is what lets two sessions fill one matrix with no
     coordination beyond running the same command. The cost of buying an arm at a
     time is that the arms stop being counterbalanced; the report reads that back
     off the runs' own timestamps rather than being told. */
  const wanted = onlyArm ? before.missing.filter((cell) => cell.arm === onlyArm) : before.missing;
  const cost = estimate(matrix, wanted, Number(options.budget));
  console.log(
    `${matrix.mode} matrix ${matrix.matrixId}\n` +
    `${matrix.cells.length} cells · ${before.valid.size} valid · ${before.missing.length} to run` +
    `${onlyArm ? `, ${wanted.length} of them ${onlyArm} and bought by this session` : ""}\n` +
    `condition ${matrix.conditionSha256}\n`
  );
  for (const cell of wanted) {
    console.log(`  ${cell.taskId} · ${cell.arm} · ${cell.model} · rep ${cell.repetition}`);
  }
  console.log(
    wanted.length === 0
      ? onlyArm
        ? `\nnothing to run: every ${onlyArm} cell of this matrix already has a valid record`
        : "\nnothing to run: every cell of this matrix already has a valid record"
      : `\nexpected $${cost.expected.toFixed(2)}, observed $${cost.low.toFixed(2)}–$${cost.high.toFixed(2)} ` +
        `across ${cost.samples} repetition(s) of each cell under this condition` +
        `${cost.unknown.length ? `, excluding ${cost.unknown.join(", ")} which has never run` : ""}\n` +
        `that range is over samples, not a bound — the bound is $${cost.ceiling.toFixed(2)}, ` +
        `${wanted.length} cell(s) at the $${Number(options.budget).toFixed(2)} ceiling --budget enforces on each`
  );

  if (before.invalid.length || before.foreign.length || before.duplicates.length) {
    console.error("\nthis matrix has invalid, foreign or duplicate runs; reconcile it before spending more");
    for (const line of failureLines(before)) console.error(`  ${line}`);
    return { matrix, ok: false };
  }
  if (options.plan || !wanted.length) return { matrix, ok: true, planned: true };

  persist(matrix);
  const failures = [];
  /* A cell writes nothing until it finishes, so a process killed mid-query — a
     tool timeout, a closed terminal, a Ctrl-C — spends money that leaves no
     record at all. Nothing can recover that spend, but the sweep can at least
     name the cell rather than let it vanish with the process. */
  let inFlight = null;
  const onSignal = (signal) => {
    if (inFlight) {
      console.error(`\n${signal} while running ${inFlight}. That cell was billed and wrote no record;`);
      console.error("its spend is not in any total. Re-running the same command resumes the rest.");
    }
    process.exit(130);
  };
  process.on("SIGINT", onSignal);
  process.on("SIGTERM", onSignal);

  for (const [index, cell] of wanted.entries()) {
    const label = `${cell.taskId} · ${cell.arm} · rep ${cell.repetition}`;
    inFlight = label;
    console.log(`\n[${index + 1}/${wanted.length}] ${label}`);
    try {
      const written = await runOne(matrix, cell.cellId, {
        maxBudgetUsd: Number(options.budget),
        timeoutMs: Number(options.timeout) * 1000,
      });
      console.log(`  ${written.record}`);
      inFlight = null;
    } catch (error) {
      /* Kept as a value and reported at the end. A cell that could not run leaves
         no record at all, so this is the only place its reason survives. */
      failures.push({ label, reason: error.message });
      console.error(`  did not run: ${error.message}`);
      inFlight = null;
    }
  }
  inFlight = null;

  const after = reconcile(matrix);
  console.log(`\n${after.valid.size}/${matrix.cells.length} valid cells`);
  for (const failure of failures) console.error(`  ${failure.label}: ${failure.reason}`);
  if (onlyArm && after.missing.length) {
    const remaining = [...new Set(after.missing.map((cell) => cell.arm))].filter((arm) => arm !== onlyArm);
    if (remaining.length) {
      console.log(
        `${after.missing.length} cell(s) still to buy, in ${remaining.join(", ")}. ` +
        `The same command with --only-arm ${remaining[0]} finishes the matrix; its id is a function of the ` +
        "experiment, so another session computes it independently and resumes this one."
      );
    }
  }
  const { path } = writeReport(matrix);
  console.log(path);
  /* Done means everything this session set out to buy. Under --only-arm the other
     arm is deliberately absent, and exiting non-zero for it would report a session
     that finished exactly as asked as a session that failed. */
  const outstanding = onlyArm ? after.missing.filter((cell) => cell.arm === onlyArm) : after.missing;
  const ok = outstanding.length === 0 && !after.invalid.length && !after.foreign.length && !after.duplicates.length;
  return { matrix, ok, failures };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  if (argv.includes("--detach")) {
    relaunchDetached(argv);
    process.exit(0);
  }
  let options;
  try {
    options = parseOptions(argv);
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
  /* A refusal is a sentence, not a stack trace. Everything `sweep` throws is a
     statement about the experiment the caller asked for — an unknown arm, a
     missing document, a task whose ground truth does not verify — and printing
     the frames instead of the reason buried them all. */
  try {
    const { ok } = await sweep(options);
    process.exit(ok ? 0 : 1);
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
}
