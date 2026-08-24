/**
 * Does what the transcripts say match what the run was billed?
 *
 * Its own module because it is the check that catches the class of mistake this
 * harness keeps making. Three summary fields have now been found describing the
 * last API iteration while reading as totals, and a fourth reader was found
 * blind to sub-agent transcripts — half a run's spend, on the arm that delegates.
 * None of them announced themselves. A subtraction that has to come out at zero
 * does.
 */

/** Our per-pass names against the ones `modelUsage` reports the same thing under. */
export const TOKEN_FIELDS = {
  input: "inputTokens",
  cacheRead: "cacheReadInputTokens",
  cacheWrite: "cacheCreationInputTokens",
  output: "outputTokens",
};

/**
 * Fixed when the request is made, and identical on every record written for it —
 * measured across 49 requests of one run, where input and both cache figures
 * never once differed between records while output differed on 24 of them.
 * That asymmetry is what lets a missing pass be told from an unfinished record.
 */
const FIXED_FIELDS = ["input", "cacheRead", "cacheWrite"];

export const sumTokens = (counts) =>
  Object.keys(TOKEN_FIELDS).reduce((total, field) => total + counts[field], 0);

const zero = () => ({ input: 0, cacheRead: 0, cacheWrite: 0, output: 0 });

/**
 * One entry per model, saying how the per-pass figures differ from the billed
 * ones. Three different things come out of the same subtraction and must not be
 * confused.
 *
 * A residue in the fixed fields means a request the pass reader never saw, and
 * every figure built on it is wrong — flagged, never absorbed.
 *
 * A residue in output alone is the tail of a reply still streaming when its last
 * transcript record was written: a few hundred tokens on the runs that delegate,
 * 1.5% of their output at most. Reported as its own figure, because calling it a
 * rounding error would be deciding it does not matter, and calling it a mismatch
 * would cry wolf on every delegating run.
 *
 * A model billed in `modelUsage` with no transcript entry at all is the small
 * model Claude Code calls off to the side — 6,410 tokens of it on one stored
 * run, to generate a session title. Real spend that belongs to no pass.
 */
export function reconcileUsage(passes, modelUsage = {}) {
  const counted = {};
  for (const pass of passes) {
    const model = (counted[pass.model] ??= zero());
    for (const field of Object.keys(TOKEN_FIELDS)) model[field] += pass[field];
  }

  const models = {};
  for (const name of new Set([...Object.keys(counted), ...Object.keys(modelUsage)])) {
    const transcript = counted[name] ?? null;
    const billed = modelUsage[name] ?? {};
    const residue = zero();
    for (const [field, billedAs] of Object.entries(TOKEN_FIELDS)) {
      residue[field] = (billed[billedAs] ?? 0) - (transcript?.[field] ?? 0);
    }
    models[name] = {
      onTranscript: transcript !== null,
      residue,
      mismatched: transcript !== null && FIXED_FIELDS.some((field) => residue[field] !== 0),
    };
  }
  return models;
}
