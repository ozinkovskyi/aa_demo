/**
 * Compare a benchmark result against a recorded snapshot.
 *
 * The verdict in bench-report.mjs answers one question — does the model beat
 * the repository alone — against thresholds fixed before the first run. It
 * cannot answer a second one: did a change we just made to the model make
 * things worse. Its three readings are too coarse to see that. With control at
 * 0.61, every model recall from 0.71 to 0.86 reads "inconclusive", so six
 * points of quality can be lost without the report saying anything. And cost
 * is printed but never compared.
 *
 * Hence a second measure, kept deliberately apart: the verdict's thresholds are
 * frozen for the life of the experiment, a baseline moves every time a change
 * is accepted. Two reasons to change, two modules.
 *
 * Quality and cost are shown side by side and never combined. Fewer tokens at
 * the same recall is a win; fewer tokens at lower recall is a trade, and which
 * trades are worth making is a person's call, not a formula's.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BASELINE = "baseline.json";

const sum = (values) => values.reduce((a, b) => a + b, 0);
const mean = (values) => sum(values) / values.length;
const pct = (value) => `${Math.round(value * 100)}%`;
const signed = (value, digits = 0) => `${value >= 0 ? "+" : ""}${value.toFixed(digits)}`;

/**
 * Everything the run was billed for, not just what entered the context. The
 * report's `contextTokens` is cache_creation alone, which understates the total
 * roughly ninefold — useful for "how much did it read", useless for "did this
 * change cost less".
 */
function totalTokens(run) {
  const u = run.raw?.usage ?? {};
  return (
    (u.input_tokens ?? 0) +
    (u.cache_creation_input_tokens ?? 0) +
    (u.cache_read_input_tokens ?? 0) +
    (u.output_tokens ?? 0)
  );
}

function statsFor(runs) {
  const recalls = runs.map((r) => r.score.recall);
  return {
    runs: runs.length,
    // The spread matters as much as the mean here: with ground truths of one to
    // three files, a single run losing a single file moves the mean by more
    // than the width of a verdict threshold. A shift inside this range is noise.
    recall: { mean: mean(recalls), min: Math.min(...recalls), max: Math.max(...recalls) },
    precision: mean(runs.map((r) => r.score.precision)),
    turns: sum(runs.map((r) => r.cost.turns)),
    tokens: sum(runs.map(totalTokens)),
    usd: sum(runs.map((r) => r.cost.usd ?? 0)),
  };
}

/**
 * `trapRuns` are already filtered by the caller to the population the verdict
 * uses, so both measures describe the same runs. Quality and cost drawn from
 * different populations would not be comparable with each other.
 */
export function summarise(trapRuns) {
  const arms = {};
  for (const run of trapRuns) {
    ((arms[run.model] ??= {})[run.arm] ??= []).push(run);
  }
  return {
    capturedAt: new Date().toISOString().slice(0, 10),
    commit: trapRuns[0]?.commit ?? null,
    // Recorded so a later report can refuse to compare across a changed task
    // set. Rewriting a task changes what recall means, and a delta against the
    // old number would read as a regression that never happened.
    tasks: [...new Set(trapRuns.map((r) => r.task))].sort(),
    // The same reasoning for the document the treatment arm was handed. It is
    // regenerated whenever the model or the renderer changes, and a token count
    // measured against one rendering says nothing about another. More than one
    // value here means the sweep itself mixed renderings.
    documents: [
      ...new Set(trapRuns.filter((r) => r.modelDocument).map((r) => r.modelDocument.sha256)),
    ].sort(),
    arms: Object.fromEntries(
      Object.entries(arms).map(([model, byArm]) => [
        model,
        Object.fromEntries(Object.entries(byArm).map(([arm, runs]) => [arm, statsFor(runs)])),
      ])
    ),
  };
}

export const readBaseline = (projectDir) => {
  const path = join(projectDir, "reports", BASELINE);
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;
};

export function writeBaseline(projectDir, snapshot) {
  const path = join(projectDir, "reports", BASELINE);
  writeFileSync(path, `${JSON.stringify(snapshot, null, 2)}\n`);
  return path;
}

const describe = (snapshot) =>
  `commit \`${snapshot.commit}\`, tasks ${snapshot.tasks.join(", ")}, ` +
  `model document ${snapshot.documents?.join(", ") || "none recorded"}`;

const comparable = (current, baseline) =>
  current.commit === baseline.commit &&
  current.tasks.join() === baseline.tasks.join() &&
  (current.documents ?? []).join() === (baseline.documents ?? []).join();

function deltaRow(model, arm, now, was) {
  const points = (now.recall.mean - was.recall.mean) * 100;
  const tokens = ((now.tokens - was.tokens) / was.tokens) * 100;
  const usd = ((now.usd - was.usd) / was.usd) * 100;
  return (
    `| ${model} | ${arm} | ${pct(was.recall.mean)} → ${pct(now.recall.mean)} | ` +
    `${signed(points, 1)} п.п. | ${pct(now.recall.min)}–${pct(now.recall.max)} | ` +
    `${signed(tokens)}% | ${signed(usd)}% |`
  );
}

/**
 * Returns the section as markdown lines. A missing or mismatched baseline is
 * reported rather than skipped: silence would read as "nothing changed".
 */
export function renderComparison(current, baseline) {
  const head = ["## Against the baseline", ""];
  if (!baseline) {
    return [
      ...head,
      "No baseline recorded. Once a result is worth holding on to, capture it " +
        "with `node scripts/bench-report.mjs <project> --set-baseline`; later " +
        "reports will show what moved against it.",
      "",
    ];
  }
  if (!comparable(current, baseline)) {
    return [
      ...head,
      `The baseline of ${baseline.capturedAt} covers ${describe(baseline)}; this ` +
        `run covers ${describe(current)}. Recall and tokens mean different things ` +
        "on either side of that, so no delta is shown.",
      "",
    ];
  }
  if (current.documents?.length > 1) {
    return [
      ...head,
      `This run mixed ${current.documents.length} renderings of the model ` +
        `(${current.documents.join(", ")}). Re-run the treatment arm against one ` +
        "of them before reading a delta.",
      "",
    ];
  }

  const rows = [];
  for (const [model, byArm] of Object.entries(current.arms)) {
    for (const [arm, now] of Object.entries(byArm)) {
      const was = baseline.arms[model]?.[arm];
      if (was) rows.push(deltaRow(model, arm, now, was));
    }
  }
  return [
    ...head,
    `Baseline captured ${baseline.capturedAt}. Quality and cost move ` +
      "independently; read both columns before calling a change an improvement. " +
      "A recall shift inside the spread is noise, not a result.",
    "",
    "| model | arm | recall | change | spread now | tokens | cost |",
    "|---|---|---|---:|---:|---:|---:|",
    ...rows,
    "",
  ];
}
