/**
 * Does what we observed add up to what we were billed?
 *
 * The other half of the old name collision: `cells.mjs` asks whether the matrix is
 * complete, this asks whether the numbers in one record are internally honest. It
 * exists because a report is a chain of derivations, and a derivation that quietly
 * drops a request produces a smaller, tidier, wrong answer.
 *
 * Three residues, kept apart because they mean different things:
 *
 *   unexplained — input or cache tokens the passes do not account for. These are
 *     fixed when a request is made and never move, so a gap here is a reader that
 *     missed a request. It is a defect, not a rounding, and nothing above it in a
 *     report should be believed until it is nil.
 *   unfinished — output tokens the passes do not account for. A response still
 *     streaming when its last message arrived. Reported as its own figure, never
 *     absorbed into the others.
 *   offStream — a model billed with no observed pass at all. Claude Code's
 *     housekeeping model, which never appears in the message stream. Reported,
 *     never distributed across passes to make a total look tidy.
 *
 * Never widen a tolerance to silence one of these. The mismatch is the finding.
 */

const FIXED = ["inputTokens", "cacheReadTokens", "cacheWriteTokens"];

const sum = (rows, field) => rows.reduce((total, row) => total + (row[field] ?? 0), 0);

export function auditRun(record) {
  const mainPasses = record.passes.filter((pass) => pass.agentKey === "main");
  const delegated = record.passes.filter((pass) => pass.agentKey !== "main");
  const billed = record.usage.mainLoop;

  const residue = {
    inputTokens: sum(mainPasses, "inputTokens") - (billed.inputTokens ?? 0),
    cacheReadTokens: sum(mainPasses, "cacheReadTokens") - (billed.cacheReadTokens ?? 0),
    cacheWriteTokens: sum(mainPasses, "cacheWriteTokens") - (billed.cacheWriteTokens ?? 0),
    outputTokens: sum(mainPasses, "outputTokens") - (billed.outputTokens ?? 0),
  };

  /* A model in byModel that produced no pass is off-stream by nature, not by
     omission — the distinction the report has to keep is between a model we
     never saw and a request we missed. */
  const observedModels = new Set(record.passes.map((pass) => pass.model).filter(Boolean));
  const offStream = record.usage.byModel
    .filter((row) => !observedModels.has(row.model))
    .map((row) => ({
      model: row.model,
      inputTokens: row.inputTokens,
      outputTokens: row.outputTokens,
      costUsd: row.costUsd,
      costBasis: row.costBasis,
    }));

  const unexplained = FIXED.filter((field) => residue[field] !== 0);
  return {
    cellId: record.cellId,
    attempt: record.attempt,
    residue,
    unexplained,
    /* Passes that never received their closing delta carry a placeholder output,
       so an unfinished residue is expected exactly when one of them exists. */
    unmeasuredPasses: record.passes.filter((pass) => pass.outputUnmeasured).length,
    delegatedPasses: delegated.length,
    offStream,
    /* Priced at a guess when the SDK had no row for the model. A dollar figure
       carrying this should not be summed with one that does not. */
    guessedPricing: record.usage.byModel.filter((row) => row.costBasis === "unknown").map((row) => row.model),
    sound: unexplained.length === 0,
  };
}

export const auditAll = (records) => records.map(auditRun);

/** What a report prints: the finding, or the absence of one, never nothing. */
export function auditSummary(audits) {
  const broken = audits.filter((audit) => !audit.sound);
  const unfinished = audits.filter((audit) => audit.residue.outputTokens !== 0);
  const guessed = audits.filter((audit) => audit.guessedPricing.length);
  return {
    runs: audits.length,
    broken,
    unfinishedRuns: unfinished.length,
    unfinishedTokens: sum(unfinished.map((audit) => audit.residue), "outputTokens"),
    offStreamModels: [...new Set(audits.flatMap((audit) => audit.offStream.map((row) => row.model)))],
    offStreamUsd: audits.reduce((total, audit) => total + sum(audit.offStream, "costUsd"), 0),
    guessedPricing: [...new Set(guessed.flatMap((audit) => audit.guessedPricing))],
  };
}
