/**
 * What each API pass cost, read back from the transcripts the runs already wrote.
 *
 * The report knows what a run cost. It has never known what one request cost,
 * and that is where the cost question actually lives: a run is not a purchase,
 * it is a chain of requests, each re-reading everything the ones before it
 * accumulated. On the first run inspected this way the context grew from 20,103
 * to 58,702 cached tokens over seven passes, and the document was carried
 * through every one of them. No per-run total can show that shape — which means
 * the report's standing claim that the treatment arm "carries the document's
 * weight on every turn" had been written without a turn ever being measured.
 *
 * Free, and retroactive: every figure here is already in the transcripts of runs
 * that were paid for once. `usage` is recorded per assistant entry and keyed by
 * the request id the API returned.
 */
import { allEvents } from "./bench-transcript.mjs";
import { reconcileUsage, sumTokens } from "./bench-reconcile.mjs";
import { armName } from "../bench/arms.mjs";

/**
 * One row per API request, in the order they were made, or null when the
 * transcript has been cleaned up — sessions belong to Claude Code, not to us.
 */
export function passesOf(run) {
  const events = allEvents(run.raw?.session_id);
  if (!events) return null;

  /* Several entries share one request id — a reply that interleaves text,
     thinking and tool calls is written as more than one — and the usage block on
     them grows as the reply does. Only the last is the finished figure. Taking
     the first looked right, because the copies in a main transcript happen to be
     identical; in a sub-agent's transcript they are not, and it under-counted
     that agent's output threefold. Last wins, and the sums then reconcile. */
  const passes = new Map();
  for (const event of events) {
    if (event.type !== "assistant" || !event.requestId) continue;
    const usage = event.message?.usage ?? {};
    const pass = passes.get(event.requestId) ?? {
      requestId: event.requestId,
      model: event.message?.model ?? null,
      // A delegated sub-agent's requests are the run's requests too, and they are
      // the case that broke every summary field this harness has stopped trusting.
      subagent: event.isSidechain === true,
      // Null on the agent's own chain. Named sub-agents can then be told apart
      // from each other, not just from their parent.
      agentId: event.agentId ?? null,
      at: Date.parse(event.timestamp),
    };
    passes.set(event.requestId, {
      ...pass,
      input: usage.input_tokens ?? 0,
      cacheRead: usage.cache_read_input_tokens ?? 0,
      cacheWrite: usage.cache_creation_input_tokens ?? 0,
      output: usage.output_tokens ?? 0,
      thinking: usage.output_tokens_details?.thinking_tokens ?? 0,
    });
  }
  return [...passes.values()];
}

/** Per-arm shape of the spend: how many passes, how big, and how fast they grew. */
function summarise(runs) {
  const arms = {};
  for (const run of runs) {
    const passes = passesOf(run);
    const mainChain = passes?.filter((pass) => !pass.subagent) ?? [];
    if (!mainChain.length) continue;

    const arm = (arms[run.arm] ??= {
      runs: 0, passes: 0, tokens: 0, firstRead: 0, lastRead: 0, thinking: 0,
      output: 0, subagentPasses: 0, offTranscript: 0, unfinished: 0, mismatched: [],
    });
    arm.runs++;
    arm.passes += passes.length;
    arm.subagentPasses += passes.length - mainChain.length;
    for (const pass of passes) {
      arm.tokens += sumTokens(pass);
      arm.thinking += pass.thinking;
      arm.output += pass.output;
    }
    /* The ramp is measured on the main chain only. A sub-agent starts from its
       own empty context, so mixing its first pass in would flatten exactly the
       growth this column exists to show. */
    arm.firstRead += mainChain[0].cacheRead;
    arm.lastRead += mainChain.at(-1).cacheRead;

    for (const [name, model] of Object.entries(reconcileUsage(passes, run.raw?.modelUsage))) {
      if (model.onTranscript) arm.unfinished += model.residue.output;
      else arm.offTranscript += sumTokens(model.residue);
      if (model.mismatched) arm.mismatched.push(`${run.task} ${run.arm} rep ${run.repetition} (${name})`);
    }
  }
  return arms;
}

/** Returns the section as markdown lines. */
export function renderPasses(runs) {
  const head = ["## Where the tokens went, pass by pass", ""];
  const arms = summarise(runs);
  if (!Object.keys(arms).length) {
    return [...head, "No transcripts found for these runs, so there is nothing to report here.", ""];
  }

  const share = (part, whole) => (whole ? `${(100 * (part / whole)).toFixed(1)}%` : "—");
  const total = (field) => Object.values(arms).reduce((sum, arm) => sum + arm[field], 0);
  const [unfinished, output] = [total("unfinished"), total("output")];

  const rows = Object.entries(arms).map(([name, arm]) => {
    const per = (n, of = arm.runs) => Math.round(n / of).toLocaleString();
    return `| ${armName(name)} | ${arm.runs} | ${(arm.passes / arm.runs).toFixed(1)} | ` +
      `${per(arm.tokens, arm.passes)} | ${per(arm.firstRead)} → ${per(arm.lastRead)} | ` +
      `${share(arm.thinking, arm.output)} | ${arm.subagentPasses} | ${per(arm.offTranscript)} |`;
  });

  const mismatched = Object.values(arms).flatMap((arm) => arm.mismatched);
  return [
    ...head,
    "One row per API request was summed back into these figures, so the column " +
      "to read is the ramp: what the first request of a run paid to re-read its " +
      "context, against what the last one paid. That growth, multiplied by the " +
      "number of passes, is the whole cost difference between the arms — not the " +
      "size of the document, which is paid for once.",
    "",
    "| arm | runs | passes per run | tokens per pass | cache read: first → last pass | thinking share of output | sub-agent passes | off-transcript tokens per run |",
    "|---|---:|---:|---:|---:|---:|---:|---:|",
    ...rows,
    "",
    "The last column is spend that belongs to no pass: the small model Claude " +
      "Code calls off to the side, which `modelUsage` bills and no transcript " +
      "entry records. It is reported rather than distributed, because attributing " +
      "it to a request would be inventing the attribution.",
    "",
    `${unfinished.toLocaleString()} output tokens across these runs — ` +
      `${share(unfinished, output)} of the total — are billed to requests whose ` +
      "last transcript record was written before the reply had finished " +
      "streaming. They are counted above at the figure the transcript stopped at, " +
      "and they are the only quantity here that is short.",
    "",
    ...(mismatched.length
      ? [
          `**These runs do not reconcile: ${mismatched.join("; ")}.** Their per-pass ` +
            "figures disagree with what the run was billed in fields that cannot " +
            "drift, which means a request is missing from this reading and nothing " +
            "above should be trusted until that is fixed.",
          "",
        ]
      : []),
  ];
}
