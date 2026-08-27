/**
 * One cell, driven through the Agent SDK in this process.
 *
 * It replaces shelling out to the CLI and then scraping the transcript files back
 * off disk. That mattered for one reason above all: the transcripts are Claude
 * Code's, not ours. They age out — every one of the twelve protocol-v0 runs on
 * this machine now has none — and matching one back to the cell that produced it
 * meant comparing wall-clock timestamps. Here the messages arrive in order, in
 * memory, already attributed.
 *
 * This module owns driving and failing. What the messages *mean* is `capture.mjs`,
 * kept separate because it is pure and can therefore be corrected and re-tested
 * against a recorded stream without paying for another cell.
 */
import { queryOptions } from "./agent.mjs";
import { startSink, summarise } from "./telemetry.mjs";

const SDK = "@anthropic-ai/claude-agent-sdk";

/**
 * How a query ended, in the words of whatever knew.
 *
 * `query()` yields an error result and *then* throws, so the throw is not the
 * story — the result usually is, and it carries the usage the run had already
 * spent. Reading only the thrown error is how the previous runner came to store
 * two kilobytes of echoed command line as the reason sixteen cells failed, when
 * the actual reason was one malformed field named in a 400 the CLI had reported
 * perfectly well.
 */
function failureFrom(result, error) {
  if (result?.is_error && typeof result.result === "string" && result.result.trim()) return result.result;
  if (result?.errors?.length) return result.errors.map((entry) => entry.message ?? String(entry)).join("; ");
  if (result && result.subtype !== "success") return `result subtype ${result.subtype}`;
  return error ? error.message : null;
}

/**
 * The status the record carries, distinguished so a report can tell an agent that
 * did badly from a harness that got in its way.
 *
 * A budget stop and a schema-retry exhaustion are instrument costs: the cell was
 * cut short by a limit we set, not by the agent giving up. Averaging those in with
 * genuine answers would flatter or damn an arm for something it did not do.
 */
function statusOf(result, failure) {
  if (!result) return "failed";
  if (result.subtype === "error_max_budget_usd") return "budget-exhausted";
  if (result.subtype === "error_max_structured_output_retries") return "invalid-answer";
  if (result.stop_reason === "refusal") return "refused";
  if (failure || result.is_error || result.subtype !== "success") return "failed";
  return "success";
}

/**
 * Run one cell.
 *
 * `timeoutMs` is a wall-clock stop the CLI runner never had — it ran with no
 * timeout at all, so a wedged cell would hang a sixteen-cell sweep indefinitely.
 * `maxBudgetUsd` is the other half: a per-cell ceiling enforced by the runtime, so
 * a cell that goes wrong costs a known amount rather than whatever it likes.
 */
export async function runCell({ prompt, model, arena, answerSchema, timeoutMs = 900_000, maxBudgetUsd }) {
  const { query } = await import(SDK);
  const abortController = new AbortController();
  const expiry = setTimeout(() => abortController.abort(), timeoutMs);

  /* Opened before the query so nothing the child exports on startup is missed,
     and closed after a settle so the exporter's last batch is not either. */
  const sink = await startSink();

  const messages = [];
  const startedAt = new Date().toISOString();
  let thrown = null;
  try {
    for await (const message of query({
      prompt,
      options: queryOptions({
        model, cwd: arena, answerSchema, abortController, maxBudgetUsd,
        telemetryEndpoint: sink.endpoint,
      }),
    })) {
      messages.push(message);
    }
  } catch (error) {
    thrown = error;
  } finally {
    clearTimeout(expiry);
  }
  const completedAt = new Date().toISOString();
  const telemetry = summarise(await sink.stop());

  const result = messages.findLast((message) => message.type === "result") ?? null;
  const failure = failureFrom(result, thrown);
  return {
    messages,
    telemetry,
    startedAt,
    completedAt,
    result,
    responseStatus: statusOf(result, failure),
    timedOut: abortController.signal.aborted,
    diagnostic: abortController.signal.aborted
      ? `aborted after ${Math.round(timeoutMs / 1000)}s${failure ? `; ${failure}` : ""}`
      : failure,
  };
}

/**
 * Per-model usage as rows, straight from the runtime's own figures.
 *
 * `modelUsage` is the field to read: the SDK documents that the result's `usage`
 * covers the main loop only and undercounts as soon as anything is delegated,
 * while this covers the whole tree. `costBasis` comes along because a `costUSD`
 * marked `unknown` was priced at a guess at the default model's rate, and a dollar
 * figure that might mean that should say so rather than sit in a total.
 */
export const modelUsageRows = (result) =>
  Object.entries(result?.modelUsage ?? {}).map(([model, usage]) => ({
    model,
    inputTokens: usage.inputTokens ?? 0,
    outputTokens: usage.outputTokens ?? 0,
    cacheReadTokens: usage.cacheReadInputTokens ?? 0,
    cacheWriteTokens: usage.cacheCreationInputTokens ?? 0,
    webSearchRequests: usage.webSearchRequests ?? 0,
    costUsd: usage.costUSD ?? 0,
    contextWindow: usage.contextWindow ?? 0,
    maxOutputTokens: usage.maxOutputTokens ?? 0,
    canonicalModel: usage.canonicalModel ?? null,
    provider: usage.provider ?? null,
    costBasis: usage.costBasis ?? "unknown",
  }));

/**
 * Which of the billed models answered.
 *
 * Claude Code bills a cheap model for its own housekeeping and lists it first, so
 * taking the first key recorded haiku as the model under test on every sonnet
 * cell. The requested alias is the one term both sides share. When nothing names
 * it, the first key stands: a run that never reached the model it asked for should
 * say so plainly rather than borrow that model's name.
 */
export function answeringModel(result, requested) {
  const billed = Object.keys(result?.modelUsage ?? {});
  return billed.find((name) => name.includes(requested)) ?? billed[0] ?? requested;
}

export const mainLoopUsage = (result) => ({
  inputTokens: result?.usage?.input_tokens ?? 0,
  cacheReadTokens: result?.usage?.cache_read_input_tokens ?? 0,
  cacheWriteTokens: result?.usage?.cache_creation_input_tokens ?? 0,
  outputTokens: result?.usage?.output_tokens ?? 0,
  thinkingTokens: result?.usage?.output_tokens_details?.thinking_tokens ?? 0,
});
