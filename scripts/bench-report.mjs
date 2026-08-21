#!/usr/bin/env node
/**
 * Turn recorded benchmark runs into a report.
 *
 * The verdict rule is applied here rather than decided here: it was fixed
 * before the first run, so that a result cannot be reinterpreted once it is
 * known which way it went.
 *
 * Scoring lives in bench-score.mjs. This file collects, aggregates and writes.
 *
 * Usage:
 *   node scripts/bench-report.mjs bench/trigger-dev
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { scoreAnswer } from "./bench-score.mjs";
import { readBaseline, renderComparison, summarise, writeBaseline } from "./bench-baseline.mjs";
import { renderReads } from "./bench-reads.mjs";

/** Fixed before any run. See the plan; changing it after a sweep is cheating. */
const HELPS_AT = 0.25;
const INDISTINGUISHABLE_AT = 0.1;

/**
 * The population both measures are read from. The floor task is excluded on
 * purpose — both arms should pass it — and an unparsed answer has no score to
 * average. Stated once so the verdict and the baseline cannot drift apart.
 */
const countsToward = (run, tasks) => tasks.get(run.task).role === "trap" && run.score.parsed;

const GENERATED = ["results", "reports"];
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;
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
      return { ...run, score: scoreAnswer(run.answer, tasks.get(run.task).groundTruth) };
    })
    .sort((a, b) => a.task.localeCompare(b.task) || a.arm.localeCompare(b.arm) || a.repetition - b.repetition);
}

function verdict(runs, tasks, model) {
  const scoredFor = (arm) =>
    runs.filter((r) => r.model === model && r.arm === arm && countsToward(r, tasks));
  const recallOf = (arm) => {
    const scored = scoredFor(arm);
    return scored.length ? mean(scored.map((r) => r.score.recall)) : null;
  };

  /* A reading averaged over some of the trap tasks is not a weaker version of
     the same answer, it is an answer to a different question — and it reads
     identically. A half-finished sweep once printed "the model earns its keep"
     off a single task. So coverage is stated, and an incomplete set gets no
     reading at all. */
  const traps = [...tasks.values()].filter((t) => t.role === "trap").length;
  const covered = new Set(
    scoredFor("control")
      .map((r) => r.task)
      .filter((task) => scoredFor("model").some((r) => r.task === task))
  ).size;
  if (covered < traps) {
    return { model, covered, traps, verdict: `no reading — ${covered} of ${traps} trap tasks have runs in both arms` };
  }

  const control = recallOf("control");
  const treatment = recallOf("model");
  if (control === null || treatment === null) return { model, covered, traps, verdict: "not enough runs" };

  const gap = treatment - control;
  const reading =
    gap >= HELPS_AT
      ? "the model earns its keep"
      : Math.abs(gap) <= INDISTINGUISHABLE_AT
        ? "the model makes no difference"
        : "inconclusive — between the thresholds fixed beforehand";
  return { model, covered, traps, control, treatment, gap, verdict: reading };
}

function renderRuns(runs) {
  const out = ["| arm | model | rep | recall | precision | symbols | tool calls | tokens | cost | time |",
               "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|"];
  for (const run of runs) {
    const s = run.score;
    const cells = s.parsed
      ? [pct(s.recall), pct(s.precision), pct(s.symbolRecall)]
      : ["no FILES block", "—", "—"];
    out.push(
      `| ${run.arm} | ${run.model} | ${run.repetition} | ${cells.join(" | ")} | ` +
        `${run.cost.toolCalls ?? "—"} | ${(run.cost.totalTokens ?? 0).toLocaleString()} | ` +
        `$${run.cost.usd?.toFixed(2)} | ${Math.round(run.cost.ms / 1000)}s |`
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
const today = new Date().toISOString().slice(0, 10);
const current = summarise(runs.filter((r) => countsToward(r, tasks)));

const document = [
  `# Scheduled Tasks — benchmark, ${today}`,
  "",
  `${runs.length} runs at commit \`${runs[0]?.commit}\`. Two arms: **control** ` +
    "sees the repository alone, **model** sees the same repository plus the " +
    "hand-built Feature Model.",
  "",
  "## Verdict",
  "",
  `Fixed before the first run: a gap of ${HELPS_AT} or more in mean recall on the ` +
    `trap tasks means the model earns its keep; a gap within ${INDISTINGUISHABLE_AT} ` +
    "means it does not. The floor task is excluded — both arms should pass it.",
  "",
  "| model | trap tasks | control recall | model recall | gap | reading |",
  "|---|---:|---:|---:|---:|---|",
  ...models.map((m) => {
    const v = verdict(runs, tasks, m);
    const coverage = v.traps === undefined ? "—" : `${v.covered}/${v.traps}`;
    return v.control === undefined
      ? `| ${m} | ${coverage} | — | — | — | ${v.verdict} |`
      : `| ${m} | ${coverage} | ${pct(v.control)} | ${pct(v.treatment)} | ${v.gap >= 0 ? "+" : ""}${pct(v.gap)} | ${v.verdict} |`;
  }),
  "",
  ...renderComparison(current, readBaseline(projectDir)),
  ...renderReads(runs),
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
  "The tasks and their ground truth were written by the same person who built " +
    "the model. A good result here argues for repeating the measurement against " +
    "real merged pull requests, where neither the task text nor the answer is ours.",
  ""
);

const path = join(projectDir, "reports", `scheduled-tasks-${today}.md`);
writeFileSync(path, document.join("\n"));
console.log(`${path} — ${runs.length} runs, ${tasks.size} tasks`);
for (const m of models) {
  const v = verdict(runs, tasks, m);
  console.log(`  ${m}: ${v.control === undefined ? v.verdict : `${pct(v.control)} → ${pct(v.treatment)} · ${v.verdict}`}`);
}

if (setBaseline) {
  const replaced = readBaseline(projectDir);
  console.log(
    `  baseline ${replaced ? `replaced (was ${replaced.capturedAt})` : "recorded"} — ` +
      writeBaseline(projectDir, current)
  );
}
