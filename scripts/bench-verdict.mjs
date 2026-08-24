/**
 * The reading the benchmark is allowed to give, and the rule that fixes it.
 *
 * Its own module because of what it holds: two thresholds set before the first
 * run, so that a result cannot be reinterpreted once it is known which way it
 * went. A rule that must never be edited after seeing the numbers should not sit
 * in the middle of a file that is edited every time the report gains a section.
 *
 * The rule is applied here, not decided here.
 */
import { armName } from "./bench-arms.mjs";

/** Fixed before any run. See the plan; changing it after a sweep is cheating. */
export const HELPS_AT = 0.25;
export const INDISTINGUISHABLE_AT = 0.1;

/**
 * The population both measures are read from. The floor task is excluded on
 * purpose — both arms should pass it — and an unparsed answer has no score to
 * average. Stated once so the verdict and the baseline cannot drift apart.
 */
export const countsToward = (run, tasks) => tasks.get(run.task).role === "trap" && run.score.parsed;

const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;
const pct = (value) => (value === null ? "—" : `${Math.round(value * 100)}%`);

export function verdict(runs, tasks, model) {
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

/** Returns the section as markdown lines. */
export function renderVerdict(runs, tasks, models) {
  return [
    "## Verdict",
    "",
    `Fixed before the first run: a gap of ${HELPS_AT} or more in mean recall on the ` +
      `trap tasks means the model earns its keep; a gap within ${INDISTINGUISHABLE_AT} ` +
      "means it does not. The floor task is excluded — both arms should pass it.",
    "",
    `| model | trap tasks | ${armName("control")} recall | ${armName("model")} recall | gap | reading |`,
    "|---|---:|---:|---:|---:|---|",
    ...models.map((m) => {
      const v = verdict(runs, tasks, m);
      const coverage = v.traps === undefined ? "—" : `${v.covered}/${v.traps}`;
      return v.control === undefined
        ? `| ${m} | ${coverage} | — | — | — | ${v.verdict} |`
        : `| ${m} | ${coverage} | ${pct(v.control)} | ${pct(v.treatment)} | ${v.gap >= 0 ? "+" : ""}${pct(v.gap)} | ${v.verdict} |`;
    }),
    "",
  ];
}

/** One line per model, for the terminal rather than the report. */
export const verdictSummary = (runs, tasks, model) => {
  const v = verdict(runs, tasks, model);
  return v.control === undefined ? v.verdict : `${pct(v.control)} → ${pct(v.treatment)} · ${v.verdict}`;
};
