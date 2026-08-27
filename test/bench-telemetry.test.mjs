import assert from "node:assert/strict";
import test from "node:test";
import { agreesWithStream, eventsFrom, summarise } from "../scripts/bench/telemetry.mjs";

/** An OTLP/http-json log payload, shaped as the runtime actually sends one. */
const payload = (records) => ({
  path: "/v1/logs",
  body: JSON.stringify({
    resourceLogs: [{
      scopeLogs: [{
        logRecords: records.map(({ name, ...attributes }) => ({
          body: { stringValue: name },
          attributes: Object.entries(attributes).map(([key, value]) => [
            key,
            typeof value === "number" ? { intValue: value } : { stringValue: String(value) },
          ]).map(([key, value]) => ({ key, value })),
        })),
      }],
    }],
  }),
});

const apiRequest = (over = {}) => ({
  name: "claude_code.api_request",
  request_id: "req_1", model: "claude-sonnet-5", query_source: "sdk",
  input_tokens: 2, output_tokens: 100, cache_read_tokens: 8708, cache_creation_tokens: 0,
  cost_usd_micros: 2750, duration_ms: 1200,
  ...over,
});

test("api_request events are read out of the OTLP envelope", () => {
  const { requests, received } = summarise([payload([apiRequest(), apiRequest({ request_id: "req_2", output_tokens: 158 })])]);
  assert.equal(received, 1);
  assert.equal(requests.length, 2);
  assert.equal(requests[0].outputTokens, 100);
  assert.equal(requests[0].querySource, "sdk");
  /* Cost arrives in millionths; a report that printed micros as dollars would be
     wrong by six orders of magnitude and still look plausible. */
  assert.equal(requests[0].costUsd, 0.00275);
});

test("payloads that are not logs, or are not JSON, are skipped rather than thrown on", () => {
  assert.deepEqual(eventsFrom([{ path: "/v1/metrics", body: "{}" }]), []);
  assert.deepEqual(eventsFrom([{ path: "/v1/logs", body: "not json" }]), []);
});

test("requests roll up by the subsystem that issued them", () => {
  /* This is the point of the exercise: the housekeeping model and a delegated
     request are labelled by the runtime, so neither has to be inferred from an
     absence in the message stream. */
  const { bySource } = summarise([payload([
    apiRequest(),
    apiRequest({ request_id: "req_2", output_tokens: 200, cost_usd_micros: 5000 }),
    apiRequest({ request_id: "req_3", query_source: "generate_session_title", model: "claude-haiku-4-5", input_tokens: 1009, output_tokens: 13, cache_read_tokens: 0, cost_usd_micros: 1070 }),
    apiRequest({ request_id: "req_4", query_source: "subagent", output_tokens: 400, cost_usd_micros: 9000 }),
  ])]);

  const byName = Object.fromEntries(bySource.map((row) => [row.querySource, row]));
  assert.equal(byName.sdk.requests, 2);
  assert.equal(byName.sdk.outputTokens, 300);
  assert.equal(byName.subagent.requests, 1);
  assert.equal(byName.subagent.outputTokens, 400);
  assert.equal(byName.generate_session_title.inputTokens, 1009);
  /* Sorted by spend, so the row that cost most is read first. */
  assert.equal(bySource[0].querySource, "subagent");
});

test("agreement is checked against the main loop only", () => {
  const telemetry = summarise([payload([
    apiRequest({ output_tokens: 100 }),
    apiRequest({ request_id: "req_2", output_tokens: 158, cache_read_tokens: 8708, cache_creation_tokens: 226 }),
    /* Neither of these enters the message stream, so counting them would
       manufacture a disagreement out of a known and reported absence. */
    apiRequest({ request_id: "req_3", query_source: "generate_session_title", input_tokens: 1009, output_tokens: 13 }),
    apiRequest({ request_id: "req_4", query_source: "subagent", output_tokens: 400 }),
  ])]);
  const passes = [
    { inputTokens: 2, outputTokens: 100, cacheReadTokens: 8708, cacheWriteTokens: 0 },
    { inputTokens: 2, outputTokens: 158, cacheReadTokens: 8708, cacheWriteTokens: 226 },
  ];
  const check = agreesWithStream(telemetry, passes);
  assert.equal(check.agrees, true);
  assert.equal(check.telemetryRequests, 2);
  assert.equal(check.streamPasses, 2);
  assert.deepEqual(check.residue, { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 });
});

test("a reader that missed a request is caught, not smoothed over", () => {
  const telemetry = summarise([payload([apiRequest(), apiRequest({ request_id: "req_2", output_tokens: 158 })])]);
  const check = agreesWithStream(telemetry, [{ inputTokens: 2, outputTokens: 100, cacheReadTokens: 8708, cacheWriteTokens: 0 }]);
  assert.equal(check.agrees, false);
  assert.equal(check.residue.outputTokens, 158);
});

test("telemetry that arrived empty is distinguishable from telemetry that was off", () => {
  const empty = summarise([]);
  assert.equal(empty.received, 0);
  assert.deepEqual(empty.requests, []);
  assert.deepEqual(empty.bySource, []);
});
