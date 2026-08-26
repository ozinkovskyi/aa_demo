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
 *   --arms    control,toon                                   [control,toon]
 *   --models  sonnet,opus                                    [sonnet]
 *   --reps    <n>                                            [2]
 *   --project <dir>                                          [bench/trigger-dev]
 *   --force   rerun cells that already have a result
 *   --plan    print the matrix and estimate, run nothing
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ARM_IDS } from "./bench-arms.mjs";
import { buildPrompt, promptSha256 } from "./bench-brief.mjs";
import { readDocument } from "./bench-document.mjs";
import { estimateLine } from "./bench-estimate.mjs";
import { safeSegment } from "./safe-path.mjs";

function parseOptions(argv) {
  const options = {
    tasks: "traps", arms: "control,toon", models: "sonnet", reps: "2",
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
    for (const file of readdirSync(join(projectDir, entry.name)).filter((name) => name.endsWith(".json"))) {
      const path = join(projectDir, entry.name, file);
      const task = { ...JSON.parse(readFileSync(path, "utf8")), path };
      safeSegment(task.id, "task id");
      safeSegment(task.feature, "task feature");
      if (typeof task.commit !== "string" || !/^[0-9a-f]{7,40}$/.test(task.commit)) {
        throw new Error(`${path}: invalid commit`);
      }
      tasks.push(task);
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
 * Refuse an arm the sweep cannot run, rather than dropping its cells. A matrix
 * quietly narrower than the one asked for produces an estimate for work nobody
 * requested and a report that looks complete, which is the same failure the
 * task selector refuses for a mistyped task id.
 */
function selectArms(spec) {
  const wanted = spec.split(",");
  const unknown = wanted.filter((arm) => !ARM_IDS.includes(arm));
  if (unknown.length) throw new Error(`no such arm: ${unknown.join(", ")}`);
  return wanted;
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

/* A bad flag or a mistyped task id is an ordinary mistake, not a crash. A stack
   trace here would tell the reader nothing they can act on. */
let options, resultsDir, tasks, matrix;
try {
  options = parseOptions(process.argv.slice(2));
  const repetitions = Number(options.reps);
  if (!Number.isSafeInteger(repetitions) || repetitions < 1) {
    throw new Error("--reps must be a positive integer");
  }
  const models = options.models.split(",").map((model) => safeSegment(model, "model"));
  resultsDir = join(options.project, "results");
  const available = loadTasks(options.project);
  tasks = selectTasks(available, options.tasks);
  matrix = buildMatrix(
    tasks, selectArms(options.arms), models, repetitions
  );
} catch (problem) {
  console.error(`${problem.message}\n`);
  console.error("run with --plan to see what would happen without spending anything");
  process.exit(2);
}

/**
 * A cell counts as run only if what it was told is what would be handed over
 * now. Existence alone was the test once, and it meant a sweep skipped every
 * cell after the document had been rewritten — the reruns that the rewrite
 * existed to measure were the exact ones silently declared complete.
 *
 * Comparing the whole prompt closes the same hole one level up. The document
 * sha caught a rewritten document and nothing else, so an edit to the wording
 * wrapped around it — which is every bit as much the treatment — would again
 * have left every cell looking complete. This covers the task statement and the
 * answer contract as well, and it covers the control arm, which has both.
 *
 * A run stored before the prompt was recorded has no sha to compare against and
 * is re-run: there is no way to tell what it was told, and assuming is the
 * failure this exists to prevent.
 */
const done = (cell) => {
  const path = join(resultsDir, `${cell.task.id}--${cell.arm}--${cell.model}--${cell.rep}.json`);
  if (!existsSync(path)) return false;

  const document = readDocument(options.project, cell.task, cell.arm);
  const stored = JSON.parse(readFileSync(path, "utf8")).promptSha256;
  return stored === promptSha256(buildPrompt(cell.task, document));
};
const pending = options.force ? matrix : matrix.filter((cell) => !done(cell));
console.log(
  `${matrix.length} cells requested · ${matrix.length - pending.length} already run · ` +
    `${pending.length} to run\n` +
    `tasks: ${tasks.map((t) => `${t.id} (${t.role})`).join(", ")}\n` +
    `${estimateLine(pending, resultsDir)}\n`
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
