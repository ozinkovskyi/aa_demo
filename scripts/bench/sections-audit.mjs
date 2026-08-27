/**
 * The sections that say how far the rest of the report may be trusted.
 *
 * These come last and are read first. A reconciliation that does not balance means
 * a request the reader never saw, and nothing above it is worth quoting until that
 * is fixed. Never widen a tolerance to make one of these go away — the mismatch is
 * the finding.
 */
import { absent, count, percent, points, section, table, unavailable } from "./format.mjs";
import { armName } from "./arms.mjs";
import { failureLines } from "./cells.mjs";

export function reconciliation(reconciliationResult, audit) {
  const lines = [
    `Cells: ${reconciliationResult.valid.size} valid of ${reconciliationResult.valid.size + reconciliationResult.missing.length} expected` +
      `${reconciliationResult.rejected.length ? `, ${reconciliationResult.rejected.length} rejected attempt(s) retained as evidence` : ""}.`,
    "",
  ];
  const problems = failureLines(reconciliationResult);
  if (problems.length) lines.push(...problems.map((line) => `- ${line}`), "");

  if (!audit.runs) {
    lines.push("*No run to audit for token soundness.*", "");
    return section("Reconciliation", lines);
  }

  if (audit.broken.length) {
    lines.push(
      `**${audit.broken.length} run(s) do not reconcile.** Input or cache tokens are fixed when a request is made, ` +
        "so a residue there is a request the reader never saw. Nothing above this section should be quoted until it is nil.",
      "",
      ...audit.broken.map((entry) => `- \`${entry.cellId.slice(0, 10)}\` attempt ${entry.attempt}: ${entry.unexplained.join(", ")}`),
      ""
    );
  } else {
    lines.push(`All ${audit.runs} run(s) reconcile: every observed pass sums to what the main loop was billed, to the token.`, "");
  }

  if (audit.unfinishedRuns) {
    lines.push(
      `${audit.unfinishedRuns} run(s) carry ${count(audit.unfinishedTokens)} output tokens beyond the observed passes — ` +
        "a response still streaming when its last message arrived. Reported here, never folded into the totals above.",
      ""
    );
  }
  if (audit.offStreamModels.length) {
    lines.push(
      `Billed with no observed pass: ${audit.offStreamModels.map((model) => `\`${model}\``).join(", ")}, ` +
        `$${audit.offStreamUsd.toFixed(4)} estimated. This is Claude Code's own housekeeping, which never enters the message ` +
        "stream. Reported, never distributed across passes to make a total look tidy.",
      ""
    );
  }
  if (audit.guessedPricing.length) {
    lines.push(
      `**Priced at a guess:** ${audit.guessedPricing.map((model) => `\`${model}\``).join(", ")} had no row in the SDK's price ` +
        "table, so their cost is the default model's rate. Do not sum those figures with the rest.",
      ""
    );
  }
  return section("Reconciliation", lines);
}

/**
 * A delta only where one is permitted.
 *
 * An incompatible baseline is named and refused rather than omitted: silence would
 * read as nothing having changed.
 */
export function baseline(scorecard, stored) {
  if (!stored) {
    return unavailable(
      "Against baseline",
      "No baseline is captured for this matrix. Capturing one is a claim that this result is the thing to measure against, so it is a decision rather than a step."
    );
  }
  const mismatches = [];
  for (const [key, value] of Object.entries(stored.compatibility ?? {})) {
    const current = scorecard.compatibility?.[key];
    if (JSON.stringify(current) !== JSON.stringify(value)) mismatches.push(key);
  }
  if (mismatches.length) {
    return unavailable(
      "Against baseline",
      `The baseline is not comparable with this matrix: ${mismatches.join(", ")} differ. Recall means something different on either side of such a change, so a delta across it would read as a regression that never happened.`
    );
  }
  const rows = [];
  for (const [model, byArm] of Object.entries(scorecard.byModel)) {
    for (const [arm, result] of Object.entries(byArm.arms)) {
      const was = stored.byModel?.[model]?.arms?.[arm];
      if (!was) continue;
      rows.push([
        model, armName(arm),
        percent(result.treatment), percent(was.treatment),
        points(result.treatment - was.treatment),
      ]);
    }
  }
  return section("Against baseline", table(
    ["model", "arm", "recall now", "baseline", "change"], rows, { numeric: [2, 3, 4] }
  ));
}

/**
 * What the numbers do not establish, derived rather than asserted.
 *
 * Including a list of every section that degraded in this report — a reader should
 * not have to notice an italic line eight sections back.
 */
export function caveats(scorecard, matrix, { degraded, audit }) {
  const lines = [];
  const trapTasks = matrix.tasks.filter((task) => task.role === "trap");
  const spreads = Object.values(scorecard.byModel)
    .flatMap((byArm) => Object.values(byArm.arms))
    .flatMap((result) => result.spread ?? []);
  const widest = spreads
    .flatMap((entry) => [entry.control, entry.treatment].filter(Boolean))
    .reduce((worst, entry) => (worst === null || entry.max - entry.min > worst.max - worst.min ? entry : worst), null);

  lines.push(
    `- **Scope.** ${trapTasks.length} trap task(s) on one feature of one repository, at ${matrix.repetitions} repetition(s). ` +
      "Nothing here generalises to another feature, another repository, or another model.",
  );
  if (widest && widest.max > widest.min) {
    lines.push(
      `- **Spread.** The widest gap between repetitions of one arm on one task is ${points(widest.max - widest.min)}, ` +
        `against a no-difference band of ±${points(scorecard.thresholds.indistinguishableAt).replace("+", "")}. ` +
        "On a narrow ground truth a single file moves recall further than a verdict threshold, so read the gap beside this figure.",
    );
  }
  lines.push(
    "- **One difference.** The arms differ in the prompt and nothing else: same condition hash, same commit, same tools. " +
      "That is checked per cell against the registered matrix, not asserted here.",
    "- **Cost is an estimate.** Every dollar figure comes from a price table bundled into the SDK, not from a billing statement.",
    "- **Recall is not correctness.** An arm can name every right file and still be confidently wrong about why. The prose " +
      "answer is stored beside each record for exactly that reading; no measure here looks at it.",
  );
  if (!(matrix.condition?.tools ?? []).includes("Agent")) {
    lines.push("- **Delegation is off.** The Agent tool is not granted, so the sub-agent accounting is exercised by fixture, not by these runs.");
  }
  if (audit?.offStreamModels?.length) {
    lines.push("- **Housekeeping spend is included in the cost totals** and excluded from the main-loop figure; the two are listed separately above.");
  }
  lines.push(
    "- **Context composition is unavailable.** Raw API bodies are deliberately not captured, so what the context window " +
      "held can be inferred from cache growth but not read directly.",
  );
  if (degraded.length) {
    lines.push(`- **Sections that degraded in this report:** ${degraded.join(", ")}.`);
  }
  return section("What this does not establish", lines);
}
