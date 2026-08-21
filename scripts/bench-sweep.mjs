#!/usr/bin/env node
/**
 * Run a chosen slice of the benchmark matrix, then report.
 *
 * Every cell costs real money, so the default is to describe the work rather
 * than do it: `--plan` prints the matrix and an estimate drawn from runs
 * already on disk. Nothing is spent until the sweep is asked for explicitly.
 *
 * Cells run one at a time — they share a single worktree, and two agents
 * resetting the same tree would score each other's runs. A cell whose result
 * file already exists is skipped, so an interrupted sweep resumes by rerunning
 * the same command.
 *
 * Usage:
 *   node scripts/bench-sweep.mjs --plan
 *   node scripts/bench-sweep.mjs --tasks traps --models sonnet --reps 2
 *
 * Options (defaults in brackets):
 *   --tasks   all | traps | <id,id>   which tasks            [traps]
 *   --arms    control,model                                  [control,model]
 *   --models  sonnet,opus                                    [sonnet]
 *   --reps    <n>                                            [2]
 *   --project <dir>                                          [bench/trigger-dev]
 *   --force   rerun cells that already have a result
 *   --plan    print the matrix and estimate, run nothing
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { readDocument } from "./bench-document.mjs";

/** Measured on 2026-08-20, Sonnet. Only used where history has nothing yet. */
const ASSUMED_USD = { control: 0.25, model: 0.4 };
const OPUS_MULTIPLIER = 5;

function parseOptions(argv) {
  const options = {
    tasks: "traps", arms: "control,model", models: "sonnet", reps: "2",
    project: "bench/trigger-dev", force: false, plan: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i].replace(/^--/, "");
    if (key === "force" || key === "plan") options[key] = true;
    else if (key in options) options[key] = argv[++i];
    else throw new Error(`unknown option: ${argv[i]}`);
  }
  return options;
}

function loadTasks(projectDir) {
  const tasks = [];
  for (const entry of readdirSync(projectDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || ["results", "reports"].includes(entry.name)) continue;
    for (const file of readdirSync(join(projectDir, entry.name))) {
      const path = join(projectDir, entry.name, file);
      tasks.push({ ...JSON.parse(readFileSync(path, "utf8")), path });
    }
  }
  return tasks;
}

function selectTasks(tasks, spec) {
  if (spec === "all") return tasks;
  if (spec === "traps") return tasks.filter((t) => t.role === "trap");
  const wanted = new Set(spec.split(","));
  const chosen = tasks.filter((t) => wanted.has(t.id));
  const missing = [...wanted].filter((id) => !chosen.some((t) => t.id === id));
  if (missing.length) throw new Error(`no such task: ${missing.join(", ")}`);
  return chosen;
}

/**
 * Alternate which arm goes first between repetitions. If one arm always ran
 * first, any drift in the service over the sweep would land on it and read as
 * an effect of the arm.
 */
function buildMatrix(tasks, arms, models, reps) {
  const cells = [];
  for (let rep = 1; rep <= reps; rep++) {
    const order = rep % 2 ? arms : [...arms].reverse();
    for (const task of tasks) for (const model of models) for (const arm of order) {
      cells.push({ task, arm, model, rep });
    }
  }
  return cells;
}

/** Mean observed cost per arm and model, so the estimate improves as runs accrue. */
function costHistory(resultsDir) {
  const totals = new Map();
  if (!existsSync(resultsDir)) return totals;
  for (const file of readdirSync(resultsDir).filter((f) => f.endsWith(".json"))) {
    const run = JSON.parse(readFileSync(join(resultsDir, file), "utf8"));
    const key = `${run.arm}:${run.model}`;
    const seen = totals.get(key) ?? { sum: 0, n: 0 };
    totals.set(key, { sum: seen.sum + (run.cost.usd ?? 0), n: seen.n + 1 });
  }
  return totals;
}

const estimateCell = (cell, history) => {
  const seen = history.get(`${cell.arm}:${cell.model}`);
  if (seen?.n) return seen.sum / seen.n;
  return ASSUMED_USD[cell.arm] * (cell.model === "opus" ? OPUS_MULTIPLIER : 1);
};

/* A bad flag or a mistyped task id is an ordinary mistake, not a crash. A stack
   trace here would tell the reader nothing they can act on. */
let options, resultsDir, tasks, matrix;
try {
  options = parseOptions(process.argv.slice(2));
  resultsDir = join(options.project, "results");
  const available = loadTasks(options.project);
  tasks = selectTasks(available, options.tasks);
  matrix = buildMatrix(
    tasks, options.arms.split(","), options.models.split(","), Number(options.reps)
  );
} catch (problem) {
  console.error(`${problem.message}\n`);
  console.error("run with --plan to see what would happen without spending anything");
  process.exit(2);
}

/**
 * A cell counts as run only if what it was run against is what would be handed
 * over now. Existence alone was the test once, and it meant a sweep skipped
 * every cell after the document had been rewritten — the reruns that the
 * rewrite existed to measure were the exact ones silently declared complete.
 *
 * The control arm is unaffected by a rewrite: it is handed no document, so a
 * stored control run at the same task, commit and model is still the same run.
 */
const done = (cell) => {
  const path = join(resultsDir, `${cell.task.id}--${cell.arm}--${cell.model}--${cell.rep}.json`);
  if (!existsSync(path)) return false;
  if (cell.arm !== "model") return true;

  const stored = JSON.parse(readFileSync(path, "utf8")).modelDocument;
  return stored?.sha256 === readDocument(options.project, cell.task)?.sha256;
};
const pending = options.force ? matrix : matrix.filter((cell) => !done(cell));
const history = costHistory(resultsDir);
const estimate = pending.reduce((sum, cell) => sum + estimateCell(cell, history), 0);

console.log(
  `${matrix.length} cells requested · ${matrix.length - pending.length} already run · ` +
    `${pending.length} to run\n` +
    `tasks: ${tasks.map((t) => `${t.id} (${t.role})`).join(", ")}\n` +
    `estimate: $${estimate.toFixed(2)}` +
    (history.size ? " from measured runs" : " from assumed rates — no history yet") +
    `, roughly ${Math.ceil((pending.length * 40) / 60)} minutes\n`
);
for (const cell of pending) console.log(`  ${cell.task.id} · ${cell.arm} · ${cell.model} · rep ${cell.rep}`);

if (options.plan || !pending.length) process.exit(0);

console.log("");
for (const [index, cell] of pending.entries()) {
  console.log(`[${index + 1}/${pending.length}] ${cell.task.id} · ${cell.arm} · ${cell.model} · rep ${cell.rep}`);
  try {
    execFileSync(
      "node",
      ["scripts/bench-run.mjs", cell.task.path, cell.arm, cell.model, String(cell.rep)],
      { stdio: "inherit" }
    );
  } catch {
    // One failed cell is not a reason to abandon the rest; the report shows
    // which cells are missing, and rerunning the same command fills them in.
    console.log("  cell failed — continuing");
  }
}

execFileSync("node", ["scripts/bench-report.mjs", options.project], { stdio: "inherit" });
