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
import { TREATMENT_ARMS, armName } from "./bench-arms.mjs";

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

/**
 * One reading: this treatment arm against the repository-only arm, on one model.
 *
 * The arm is a parameter because there is more than one treatment now, and the
 * same frozen rule applies to each. Nothing about the rule changes with the arm
 * — a second threshold invented for a second arm would be a threshold chosen
 * after seeing what the first one said.
 */
export function verdict(runs, tasks, model, arm) {
  const scoredFor = (which) =>
    runs.filter((r) => r.model === model && r.arm === which && countsToward(r, tasks));
  const recallOf = (which) => {
    const scored = scoredFor(which);
    return scored.length ? mean(scored.map((r) => r.score.recall)) : null;
  };

  /* A reading averaged over some of the trap tasks is not a weaker version of
     the same answer, it is an answer to a different question — and it reads
     identically. A half-finished sweep once printed a verdict of its own
     off a single task. So coverage is stated, and an incomplete set gets no
     reading at all. */
  const traps = [...tasks.values()].filter((t) => t.role === "trap").length;
  const covered = new Set(
    scoredFor("control")
      .map((r) => r.task)
      .filter((task) => scoredFor(arm).some((r) => r.task === task))
  ).size;
  if (covered < traps) {
    return { model, arm, covered, traps, verdict: `no reading — ${covered} of ${traps} trap tasks have runs in both arms` };
  }

  const control = recallOf("control");
  const treatment = recallOf(arm);
  if (control === null || treatment === null) return { model, arm, covered, traps, verdict: "not enough runs" };

  const gap = treatment - control;
  /* "the document", not "the model": the report's own first column is the model
     that ran, and a verdict about a Feature Model printed beside it read as a
     verdict about Sonnet. */
  const reading =
    gap >= HELPS_AT
      ? "the document earns its keep"
      : Math.abs(gap) <= INDISTINGUISHABLE_AT
        ? "the document makes no difference"
        : "inconclusive — between the thresholds fixed beforehand";
  return { model, arm, covered, traps, control, treatment, gap, verdict: reading };
}

const signed = (value) => `${value >= 0 ? "+" : ""}${pct(value)}`;

/**
 * H3, the question the vault says decides the product: is the advantage the
 * structure, or merely that someone wrote the facts down?
 *
 * Read with the same two thresholds and no others. They were fixed before any
 * run and they are not specific to which pair of arms is being compared, so
 * reusing them here invents nothing; a new number chosen now would be a number
 * chosen after seeing how the first comparison went.
 */
function renderStructureAgainstProse(readings) {
  const lines = [];
  for (const structured of readings) {
    if (structured.arm !== "model" || structured.treatment === undefined) continue;
    const flat = readings.find(
      (v) => v.arm === "prose" && v.model === structured.model && v.treatment !== undefined
    );
    if (!flat) continue;

    const gap = structured.treatment - flat.treatment;
    const reading =
      gap >= HELPS_AT
        ? "the structure is what helps"
        : Math.abs(gap) <= INDISTINGUISHABLE_AT
          ? "the structure is not what helps — having the facts written down is"
          : "inconclusive — between the same two thresholds";
    lines.push(
      `**Structure against prose (${structured.model}):** ${pct(structured.treatment)} ` +
        `against ${pct(flat.treatment)}, ${signed(gap)} — ${reading}. Both arms are ` +
        "handed the same facts, the same preamble and the same task; the flat " +
        "rendering is refused if it drops one of them.",
      ""
    );
  }
  return lines;
}

/** Returns the section as markdown lines. */
export function renderVerdict(runs, tasks, models) {
  const arms = TREATMENT_ARMS.filter((arm) => runs.some((run) => run.arm === arm));
  const readings = models.flatMap((m) => arms.map((arm) => verdict(runs, tasks, m, arm)));

  return [
    "## Verdict",
    "",
    `Fixed before the first run: a gap of ${HELPS_AT} or more in mean recall on the ` +
      `trap tasks means the document earns its keep; a gap within ${INDISTINGUISHABLE_AT} ` +
      "means it does not. The floor task is excluded — both arms should pass it. " +
      "Every treatment arm is read against the same repository-only arm, by that " +
      "same rule.",
    "",
    `| model | arm | trap tasks | ${armName("control")} recall | arm recall | gap | reading |`,
    "|---|---|---:|---:|---:|---:|---|",
    ...readings.map((v) => {
      const coverage = v.traps === undefined ? "—" : `${v.covered}/${v.traps}`;
      return v.control === undefined
        ? `| ${v.model} | ${armName(v.arm)} | ${coverage} | — | — | — | ${v.verdict} |`
        : `| ${v.model} | ${armName(v.arm)} | ${coverage} | ${pct(v.control)} | ` +
          `${pct(v.treatment)} | ${signed(v.gap)} | ${v.verdict} |`;
    }),
    "",
    ...renderStructureAgainstProse(readings),
  ];
}

/** One line per treatment arm, for the terminal rather than the report. */
export const verdictSummary = (runs, tasks, model) =>
  TREATMENT_ARMS.filter((arm) => runs.some((run) => run.arm === arm)).map((arm) => {
    const v = verdict(runs, tasks, model, arm);
    return v.control === undefined
      ? `${armName(arm)}: ${v.verdict}`
      : `${armName(arm)}: ${pct(v.control)} → ${pct(v.treatment)} · ${v.verdict}`;
  });
