#!/usr/bin/env node
/**
 * Turn recorded benchmark runs into a report.
 *
 * This file collects, aggregates and writes. Everything it prints is decided
 * elsewhere: scoring in bench-score.mjs, the verdict rule in bench-verdict.mjs,
 * and each section by the module that knows what it is measuring.
 *
 * Usage:
 *   node scripts/bench-report.mjs bench/trigger-dev
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { scoreLegacyAnswer } from "./bench-score.mjs";
import { readBaseline, renderComparison, summarise, writeBaseline } from "./bench-baseline.mjs";
import { renderAgents } from "./bench-agents.mjs";
import { renderPasses } from "./bench-passes.mjs";
import { renderPrompts } from "./bench-prompt.mjs";
import { readsOf, renderReads } from "./bench-reads.mjs";
import { ARM_IDS, armGiven, armName } from "../bench/arms.mjs";
import { countsToward, renderVerdict, verdictSummary } from "./bench-verdict.mjs";

/* Frozen. The one change ever made to this file after protocol v1: `matrices`
   and `runs` were missing here, so `loadTasks` walked a directory of run records,
   tried to parse one as a task, and died with EISDIR on every project on disk.
   The same list lived in the matrix builder, and only that copy was maintained —
   which is why the new spine states it once. */
const GENERATED = ["matrices", "reports", "results", "runs"];
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const pct = (value) => (value === null ? "—" : `${Math.round(value * 100)}%`);

function loadTasks(projectDir) {
  const tasks = new Map();
  for (const entry of readdirSync(projectDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || GENERATED.includes(entry.name)) continue;
    for (const file of readdirSync(join(projectDir, entry.name))) {
      const task = readJson(join(projectDir, entry.name, file));
      tasks.set(task.id, task);
    }
  }
  return tasks;
}

function loadRuns(projectDir, tasks) {
  const dir = join(projectDir, "results");
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => {
      const run = readJson(join(dir, f));
      return { ...run, score: scoreLegacyAnswer(run.answer, tasks.get(run.task).groundTruth) };
    })
    .sort((a, b) => a.task.localeCompare(b.task) || a.arm.localeCompare(b.arm) || a.repetition - b.repetition);
}

function renderRuns(runs) {
  const out = ["| arm | model | rep | recall | precision | symbols | tool calls | tokens | cost | time |",
               "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|"];
  for (const run of runs) {
    const s = run.score;
    /* Tool calls and elapsed time are re-derived rather than read off the stored
       run, for the same reason the scores are: the reader has since been fixed.
       Every run recorded before it could see a sub-agent's transcript has a
       figure on disk that under-counts its own searching — 24 tool calls stored
       against 61 actually made, on the arm that delegates. */
    const reads = readsOf(run);
    const cells = s.parsed
      ? [pct(s.recall), pct(s.precision), pct(s.symbolRecall)]
      : ["no FILES block", "—", "—"];
    out.push(
      `| ${armName(run.arm)} | ${run.model} | ${run.repetition} | ${cells.join(" | ")} | ` +
        `${reads?.calls ?? run.cost.toolCalls ?? "—"} | ` +
        `${(run.cost.totalTokens ?? 0).toLocaleString()} | $${run.cost.usd?.toFixed(2)} | ` +
        `${Math.round((reads?.ms ?? run.cost.ms) / 1000)}s |`
    );
  }
  return out;
}

const projectDir = process.argv[2];
const setBaseline = process.argv.includes("--set-baseline");
if (!projectDir) {
  console.error("usage: node scripts/bench-report.mjs <project directory> [--set-baseline]");
  process.exit(2);
}

const tasks = loadTasks(projectDir);
const runs = loadRuns(projectDir, tasks);
const models = [...new Set(runs.map((r) => r.model))].sort();
/* Named from what actually ran, not from what the benchmark can run. A report
   over two arms that announced three would misdescribe its own table. */
const describeArms = (runs) => {
  const present = ARM_IDS.filter((arm) => runs.some((run) => run.arm === arm));
  return (
    `${present.length} arms: ` +
    present.map((arm) => `**${armName(arm)}** sees ${armGiven(arm)}`).join("; ") +
    "."
  );
};

const today = new Date().toISOString().slice(0, 10);
const current = summarise(runs.filter((r) => countsToward(r, tasks)));

const document = [
  `# Scheduled Tasks — benchmark, ${today}`,
  "",
  "> **Protocol v0 — frozen, and not comparable with any current report.**",
  "> Symbols are matched by substring, which the protocol since forbids, and the",
  "> verdict below is a flat mean over runs rather than the task-weighted rule",
  "> `bench/PROTOCOL.md` mandates. On the same sweep those two rules read 44% → 46%",
  "> here and 43.8% → 45.8% under the current one: the measurement did not move,",
  "> the rule did. Kept so evidence recorded under v0 stays renderable.",
  "",
  `${runs.length} runs at commit \`${runs[0]?.commit}\`. ` + describeArms(runs),
  "",
  ...renderVerdict(runs, tasks, models),
  ...renderComparison(current, readBaseline(projectDir)),
  ...renderReads(runs),
  ...renderPasses(runs),
  ...renderAgents(runs),
  ...renderPrompts(runs, tasks),
];

for (const [id, task] of tasks) {
  const forTask = runs.filter((r) => r.task === id);
  if (!forTask.length) continue;
  document.push(`## ${id} — ${task.role}`, "", task.statement, "", ...renderRuns(forTask), "");

  const missed = [...new Set(forTask.flatMap((r) => r.score.missed ?? []))];
  if (missed.length) {
    document.push("**Walked past by at least one run:**", "", ...missed.map((f) => `- \`${f}\``), "");
  }
  const dirty = forTask.filter((r) => !r.arenaCleanAfter);
  if (dirty.length) document.push(`**${dirty.length} run(s) left the arena dirty.**`, "");
}

/**
 * Who wrote the questions — the caveat that decides how much a good result is
 * worth, so it is derived from the tasks rather than asserted.
 *
 * It was asserted until 2026-08-24, in a sentence saying every task was written
 * by the model's author. That was the honest caveat while it was true, and it
 * became a false one the moment a task was taken from a real merged pull
 * request: the report would have gone on disowning an independence it had.
 * A task states its own origin in `source`; a task without one was written here.
 */
function provenanceNote(tasks) {
  const all = [...tasks.values()];
  const sourced = all.filter((task) => task.source);
  if (!sourced.length) {
    return (
      "The tasks and their ground truth were written by the same person who " +
      "built the model. A good result here argues for repeating the measurement " +
      "against real merged pull requests, where neither the task text nor the " +
      "answer is ours."
    );
  }
  const origins = sourced.map((task) => `**${task.id}** — ${task.source}`).join("; ");
  const rest = all.length - sourced.length;
  return (
    `${sourced.length} of ${all.length} task(s) came from outside this project: ${origins}. ` +
    "Neither the question nor the answer is ours there, which is the only " +
    "condition under which a good result is evidence about the model rather " +
    "than about its author." +
    (rest
      ? ` The remaining ${rest} were written by the same person who built the model.`
      : "")
  );
}

document.push(
  "## What these numbers do not cover",
  "",
  "Recall and precision measure where a change belongs, not whether the change " +
    "would work. They also say nothing about a claim made confidently and " +
    "wrongly: a run can name every right file and still assert something the " +
    "source contradicts. That failure is real — it happened on the first dry " +
    "run, where the model carried a false note and the arm holding it repeated " +
    "the note while the arm without it read the code and got it right. Every " +
    "answer is stored in full alongside this report for that reason.",
  "",
  provenanceNote(tasks),
  ""
);

/* Created rather than assumed: a project's first sweep has no reports directory,
   and until this line existed that sweep paid for every cell and then threw the
   report away at the last statement. bench-run.mjs does the same for results. */
const reports = join(projectDir, "reports");
mkdirSync(reports, { recursive: true });
const path = join(reports, `scheduled-tasks-${today}.md`);
writeFileSync(path, document.join("\n"));
console.log(`${path} — ${runs.length} runs, ${tasks.size} tasks`);
for (const m of models) for (const line of verdictSummary(runs, tasks, m)) console.log(`  ${m} · ${line}`);

if (setBaseline) {
  const replaced = readBaseline(projectDir);
  console.log(
    `  baseline ${replaced ? `replaced (was ${replaced.capturedAt})` : "recorded"} — ` +
      writeBaseline(projectDir, current)
  );
}
