/**
 * A second opinion on what a cell spent, from the runtime's own telemetry.
 *
 * Everything else in the accounting is derived from one place: the message
 * stream, or the usage block that closes it. Both come out of the same pipe, so
 * agreeing with themselves is not evidence. Claude Code's native OpenTelemetry is
 * a genuinely separate path — a different emitter, a different transport, a
 * different serialisation — and where it agrees, the number is corroborated
 * rather than merely consistent.
 *
 * It also answers a question the stream can only answer by inference. Every
 * `claude_code.api_request` event carries a `query_source`, so a request that
 * came from a sub-agent says so, and the small model Claude Code bills for its
 * own housekeeping turns out to say `generate_session_title` — which is the
 * request the report had been describing as "billed with no observed pass".
 *
 * A sink rather than a collector: OTLP over http/json is a POST of a JSON body,
 * and Node's own http server receives it in a dozen lines. Console exporters do
 * not work here — they write to the child's stdout, which the SDK is consuming as
 * the message stream, so nothing reaches the stderr callback.
 *
 * Telemetry is emitted while a run happens and never afterwards, so this cannot
 * be added to a finished sweep. That is the reason it belongs in the runner.
 */
import { createServer } from "node:http";

/* The exporter *settings* live in `agent.mjs`, not here. They change what the
   child process does, so they belong to the condition; this module owns only the
   sink that receives what they emit and the reading of it, which are capture.
   Keeping them here would have let an edit to this file change the agent's
   environment without rotating the condition — the exact leak the three
   identities exist to prevent. */

/**
 * Listen on an ephemeral port and keep whatever arrives.
 *
 * Ephemeral because a fixed port is a collision waiting for the first person to
 * run two sweeps at once, and the port is a fact about this process rather than
 * about the experiment — like the arena path, it is recorded and not hashed.
 */
export async function startSink() {
  const payloads = [];
  const server = createServer((request, response) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      payloads.push({ path: request.url, body: Buffer.concat(chunks).toString("utf8") });
      response.writeHead(200, { "content-type": "application/json" });
      response.end("{}");
    });
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const { port } = server.address();
  return {
    endpoint: `http://127.0.0.1:${port}`,
    payloads,
    /* The exporter batches on an interval, so the last events land after the
       query returns. Closing immediately would lose the tail of every run. */
    async stop(settleMs = 3000) {
      await new Promise((resolve) => setTimeout(resolve, settleMs));
      await new Promise((resolve) => server.close(resolve));
      return payloads;
    },
  };
}

const valueOf = (value = {}) =>
  value.stringValue ?? value.intValue ?? value.doubleValue ?? value.boolValue ?? null;

const attributesOf = (list = []) =>
  Object.fromEntries(list.map((entry) => [entry.key, valueOf(entry.value)]));

const number = (value) => (value === null || value === undefined ? 0 : Number(value));

/** Every log record the sink received, flattened out of the OTLP envelope. */
export function eventsFrom(payloads) {
  const events = [];
  for (const payload of payloads) {
    if (payload.path !== "/v1/logs") continue;
    let parsed;
    try {
      parsed = JSON.parse(payload.body);
    } catch {
      continue;
    }
    for (const resource of parsed.resourceLogs ?? []) {
      for (const scope of resource.scopeLogs ?? []) {
        for (const record of scope.logRecords ?? []) {
          const attributes = attributesOf(record.attributes);
          events.push({ name: valueOf(record.body) ?? attributes["event.name"] ?? "", ...attributes });
        }
      }
    }
  }
  return events;
}

/**
 * One row per API request, and a rollup by the subsystem that issued it.
 *
 * `bySource` is the point of the exercise. `sdk` is the main loop; anything a
 * sub-agent issues carries its own source; `generate_session_title` is the
 * housekeeping the cost table has to keep separate from the model under test.
 */
export function summarise(payloads) {
  const requests = eventsFrom(payloads)
    .filter((event) => event.name === "claude_code.api_request")
    .map((event) => ({
      requestId: event.request_id ?? null,
      model: event.model ?? null,
      querySource: event.query_source ?? "unknown",
      inputTokens: number(event.input_tokens),
      outputTokens: number(event.output_tokens),
      cacheReadTokens: number(event.cache_read_tokens),
      cacheWriteTokens: number(event.cache_creation_tokens),
      costUsd: event.cost_usd !== undefined && event.cost_usd !== null
        ? number(event.cost_usd)
        : number(event.cost_usd_micros) / 1e6,
      durationMs: Math.round(number(event.duration_ms)),
    }));

  const sources = new Map();
  for (const request of requests) {
    const seen = sources.get(request.querySource) ?? {
      querySource: request.querySource, requests: 0,
      inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, costUsd: 0,
    };
    seen.requests += 1;
    for (const field of ["inputTokens", "outputTokens", "cacheReadTokens", "cacheWriteTokens", "costUsd"]) {
      seen[field] += request[field];
    }
    sources.set(request.querySource, seen);
  }

  return {
    requests,
    bySource: [...sources.values()].sort((left, right) => right.costUsd - left.costUsd),
    /* Kept so a report can say "telemetry was on and produced nothing", which is
       a different statement from "telemetry was off". */
    received: payloads.length,
  };
}

/**
 * Telemetry against the message stream, on the main loop only.
 *
 * Restricted to the sources the stream can see: the housekeeping model never
 * enters it, so including that request would manufacture a disagreement out of a
 * known and reported absence.
 */
export function agreesWithStream(telemetry, passes, mainLoopSources = ["sdk"]) {
  const mine = telemetry.requests.filter((request) => mainLoopSources.includes(request.querySource));
  const sum = (rows, field) => rows.reduce((total, row) => total + row[field], 0);
  const fields = ["inputTokens", "outputTokens", "cacheReadTokens", "cacheWriteTokens"];
  const residue = Object.fromEntries(fields.map((field) => [field, sum(mine, field) - sum(passes, field)]));
  return {
    telemetryRequests: mine.length,
    streamPasses: passes.length,
    residue,
    agrees: mine.length === passes.length && fields.every((field) => residue[field] === 0),
  };
}
