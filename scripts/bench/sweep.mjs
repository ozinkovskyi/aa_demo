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
import { existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ARM_IDS } from "./arms.mjs";
import { reconcile, failureLines } from "./cells.mjs";
import { createMatrix, loadTasks } from "./matrix.mjs";
import { estimate } from "./price.mjs";
import { currentCondition, runOne } from "./run.mjs";
import { writeReport } from "./report.mjs";

const DEFAULTS = {
  tasks: "all", arms: "control,toon", models: "sonnet", reps: "2",
  project: "bench/trigger-dev", mode: "confirmatory", matrix: null,
  budget: "8", timeout: "900", "only-arm": null, "only-model": null,
};

/**
 * The axes a session may buy one value of at a time.
 *
 * A matrix is a function of the experiment and identical in every session that
 * asks for it, so a filter is the one place a session can say *which part* of it
 * to buy without changing what is being bought — which is what lets two sessions
 * fill one matrix with no coordination beyond running the same command.
 *
 * `--only-model` exists for the same reason as `--only-arm` and one more: model
 * legs differ in price tenfold, so a four-model matrix bought in one command is a
 * single unstoppable purchase priced by its dearest leg. Per leg, `--budget` can
 * be set to that leg's own ceiling and the sweep can be stopped between them.
 *
 * The cost either way is that the cells stop being counterbalanced; the report
 * reads that back off the runs' own timestamps rather than being told.
 */
const SELECTORS = [
  { flag: "only-arm", field: "arm", axis: "arms" },
  { flag: "only-model", field: "model", axis: "models" },
];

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
    const free = ["matrix", "plan", "budget", "timeout", ...SELECTORS.map(({ flag }) => flag)];
    const clashes = [...given].filter((key) => !free.includes(key));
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

/**
 * Which cells this session buys, and how to name the part it bought.
 *
 * `keep` admits everything when no selector was given, so an unfiltered sweep runs
 * the same code path rather than a second one — the previous shape carried the
 * unfiltered case as a separate ternary at every site that mentioned the filter,
 * and there were four of them.
 */
export function selection(matrix, options) {
  const chosen = SELECTORS.filter(({ flag }) => options[flag]);
  for (const { flag, axis } of chosen) {
    if (!matrix[axis].includes(options[flag])) {
      throw new Error(`--${flag} ${options[flag]}: this matrix has ${matrix[axis].join(", ")}`);
    }
  }
  return {
    label: chosen.map(({ flag }) => options[flag]).join(" · ") || null,
    keep: (cell) => chosen.every(({ flag, field }) => cell[field] === options[flag]),
    /* A cell, named on the filtered axes only — so what is left reads as the legs
       still to buy rather than as a list of every remaining cell. */
    leg: (cell) => chosen.map(({ field }) => cell[field]).join(" · "),
    flags: (cell) => chosen.map(({ flag, field }) => `--${flag} ${cell[field]}`).join(" "),
  };
}

const matrixPath = (matrix) => join(matrix.project, "matrices", `${matrix.matrixId}.json`);

function persist(matrix) {
  const path = matrixPath(matrix);
  mkdirSync(join(matrix.project, "matrices"), { recursive: true });
  /* Registering the same experiment twice is resuming it, not a collision — the
     id is a function of the experiment now, so an identical file is expected. */
  if (!existsSync(path)) writeFileSync(path, `${JSON.stringify(matrix, null, 2)}\n`);
  return path;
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
  const only = selection(matrix, options);
  const wanted = before.missing.filter(only.keep);
  const cost = estimate(matrix, wanted, Number(options.budget));
  console.log(
    `${matrix.mode} matrix ${matrix.matrixId}\n` +
    `${matrix.cells.length} cells · ${before.valid.size} valid · ${before.missing.length} to run` +
    `${only.label ? `, ${wanted.length} of them ${only.label} and bought by this session` : ""}\n` +
    `condition ${matrix.conditionSha256}\n`
  );
  for (const cell of wanted) {
    console.log(`  ${cell.taskId} · ${cell.arm} · ${cell.model} · rep ${cell.repetition}`);
  }
  console.log(
    wanted.length === 0
      ? `\nnothing to run: every ${only.label ? `${only.label} ` : ""}cell of this matrix already has a valid record`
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
    /* The model is in the label because a multi-model matrix has cells that differ
       in nothing else: without it the progress log, the failure list and the line
       a signal prints all name two different cells identically. */
    const label = `${cell.taskId} · ${cell.arm} · ${cell.model} · rep ${cell.repetition}`;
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
  const elsewhere = after.missing.filter((cell) => !only.keep(cell));
  if (only.label && elsewhere.length) {
    const legs = [...new Set(elsewhere.map(only.leg))];
    console.log(
      `${elsewhere.length} cell(s) still to buy, in ${legs.join(", ")}. ` +
      `The same command with ${only.flags(elsewhere[0])} buys the next of them; the matrix id is a function ` +
      "of the experiment, so another session computes it independently and resumes this one."
    );
  }
  const { path } = writeReport(matrix);
  console.log(path);
  /* Done means everything this session set out to buy. Under a selector the rest
     of the matrix is deliberately absent, and exiting non-zero for it would report
     a session that finished exactly as asked as a session that failed. */
  const outstanding = after.missing.filter(only.keep);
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
