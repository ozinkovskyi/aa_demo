/**
 * What a run actually consumed.
 *
 * Claude Code reports this in two places and they mean different things.
 * `usage` is the last API iteration alone: on one stored run it read 62,664
 * cached tokens while the session had read 2,170,247. `modelUsage` is the
 * session, broken down by every model the run touched — the main one and the
 * small model behind its sub-agents — and its costs add up to `total_cost_usd`
 * to the cent, which is how this was confirmed rather than guessed.
 *
 * Every token figure in every report was the last-iteration one, which is the
 * same mistake `result` caused for answers: a field that looks like a total and
 * is a snapshot. It mattered. On corrected numbers the treatment arm used 64%
 * fewer tokens than control on one task and 63% more on the other, where the
 * old figures had shown a flat 33% penalty that was not there.
 *
 * `num_turns` is left alone here because it cannot be repaired: it reported 1
 * for runs that made 25 tool calls. Count tool calls from the transcript
 * instead — bench-reads.mjs already does.
 */

/** Totals across every model a run used, plus the split that explains them. */
export function usageOf(response) {
  const byModel = response?.modelUsage ?? {};
  const total = { cacheWrite: 0, cacheRead: 0, output: 0, input: 0, usd: 0 };

  for (const model of Object.values(byModel)) {
    total.cacheWrite += model.cacheCreationInputTokens ?? 0;
    total.cacheRead += model.cacheReadInputTokens ?? 0;
    total.output += model.outputTokens ?? 0;
    total.input += model.inputTokens ?? 0;
    total.usd += model.costUSD ?? 0;
  }

  return {
    ...total,
    tokens: total.cacheWrite + total.cacheRead + total.output + total.input,
    // Falls back only when modelUsage is absent, which no run has shown yet;
    // a zero here would read as a free run rather than as a missing figure.
    usd: total.usd || response?.total_cost_usd || 0,
  };
}
