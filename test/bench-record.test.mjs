import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { evidencePath, nextAttempt, readEvidence, readRecords, readStream, writeRecord } from "../scripts/bench/record.mjs";

const MATRIX = "a".repeat(64);
const CELL = "b".repeat(64);

const record = (over = {}) => ({
  recordVersion: 2,
  matrixId: MATRIX, cellId: CELL, attempt: 1,
  conditionSha256: "c".repeat(64), captureSha256: "d".repeat(64),
  startedAt: "2026-08-27T09:00:00.000Z", completedAt: "2026-08-27T09:00:22.000Z",
  repositoryCommit: "e".repeat(40),
  requestedModel: "sonnet", actualModel: "claude-sonnet-5",
  responseStatus: "success", arenaCleanAfter: true, timedOut: false,
  answer: { files: ["apps/webapp/a.ts"], symbols: [{ file: "apps/webapp/a.ts", symbol: "Service" }] },
  usage: {
    byModel: [
      { model: "claude-sonnet-5", inputTokens: 16, outputTokens: 1337, cacheReadTokens: 83409, cacheWriteTokens: 15982, costUsd: 0.0701, costBasis: "list" },
      { model: "claude-haiku-4-5-20251001", inputTokens: 1009, outputTokens: 12, cacheReadTokens: 0, cacheWriteTokens: 0, costUsd: 0.0011, costBasis: "list" },
    ],
    mainLoop: { inputTokens: 16, cacheReadTokens: 83409, cacheWriteTokens: 15982, outputTokens: 1337, thinkingTokens: 38 },
    estimatedUsd: 0.0711,
    pricedBySdkVersion: "0.3.247",
  },
  passes: [{ index: 0, agentKey: "main", inputTokens: 2, cacheReadTokens: 0, cacheWriteTokens: 8708, outputTokens: 103, thinkingTokens: 0 }],
  tools: [{ index: 0, agentKey: "main", name: "Grep", targetKind: "pattern", target: "Schedule", resultBytes: 40, isError: false }],
  agents: [{ agentKey: "main", kind: "main", passes: 1, toolCalls: 1 }],
  ...over,
});

const evidence = { prompt: "where does this change belong?", prose: "It belongs in a.ts.", messages: [{ type: "result" }] };

test("a record and its evidence are written together, and the record names the evidence hash", () => {
  const project = mkdtempSync(join(tmpdir(), "bench-record-"));
  const paths = writeRecord(project, record(), evidence);

  const stored = JSON.parse(readFileSync(paths.record, "utf8"));
  assert.equal(stored.evidence.path, `${CELL}--1.evidence.json`);
  assert.match(stored.evidence.sha256, /^[0-9a-f]{64}$/);

  /* The hash has to be of the bytes on disk, or it proves nothing about them. */
  const onDisk = readFileSync(paths.evidence, "utf8");
  assert.equal(createHash("sha256").update(onDisk).digest("hex"), stored.evidence.sha256);

  assert.equal(readEvidence(project, MATRIX, CELL, 1).prose, "It belongs in a.ts.");
});

test("evidence is immutable and a retry takes the next attempt", () => {
  const project = mkdtempSync(join(tmpdir(), "bench-record-"));
  writeRecord(project, record(), evidence);
  assert.throws(() => writeRecord(project, record(), evidence), /immutable/);

  assert.equal(nextAttempt(project, MATRIX, CELL), 2);
  writeRecord(project, record({ attempt: 2, responseStatus: "failed", answer: null }), evidence);
  assert.equal(nextAttempt(project, MATRIX, CELL), 3);

  /* Both attempts stand: a failure is evidence, not something a retry erases. */
  const stored = readRecords(project, MATRIX);
  assert.equal(stored.length, 2);
  assert.deepEqual(stored.map((entry) => entry.record.responseStatus), ["success", "failed"]);
});

test("reading a matrix's records skips the evidence siblings", () => {
  const project = mkdtempSync(join(tmpdir(), "bench-record-"));
  writeRecord(project, record(), evidence);
  const stored = readRecords(project, MATRIX);
  assert.equal(stored.length, 1);
  assert.equal(stored[0].record.recordVersion, 2);
});

test("the message stream is a file of its own, and the record names its hash", () => {
  const project = mkdtempSync(join(tmpdir(), "bench-record-"));
  const paths = writeRecord(project, record(), evidence);
  const stored = JSON.parse(readFileSync(paths.record, "utf8"));

  assert.equal(stored.stream.path, `${CELL}--1.stream.json`);
  /* The split is the point: the file that goes into version control must not
     carry the megabyte. */
  assert.equal(readEvidence(project, MATRIX, CELL, 1).messages, undefined);
  assert.deepEqual(readStream(project, MATRIX, CELL, 1), [{ type: "result" }]);

  const onDisk = readFileSync(paths.stream, "utf8");
  assert.equal(createHash("sha256").update(onDisk).digest("hex"), stored.stream.sha256);
});

test("a stream that was never kept reads as absent, and a tampered one is refused", () => {
  const project = mkdtempSync(join(tmpdir(), "bench-record-"));
  const paths = writeRecord(project, record(), evidence);
  const { stream } = JSON.parse(readFileSync(paths.record, "utf8"));

  assert.throws(() => readStream(project, MATRIX, CELL, 1, "f".repeat(64)), /does not match the sha/);

  /* Outside version control, so a fresh clone simply has no stream. That is an
     expected state to report, not a crash. */
  rmSync(paths.stream);
  assert.equal(readStream(project, MATRIX, CELL, 1, stream.sha256), null);
  /* The record and the small sibling are untouched by its absence. */
  assert.equal(readRecords(project, MATRIX).length, 1);
  assert.equal(readEvidence(project, MATRIX, CELL, 1).prose, "It belongs in a.ts.");
});

test("a record that does not validate is never written", () => {
  const project = mkdtempSync(join(tmpdir(), "bench-record-"));
  /* No summed totalTokens: adding cache reads at face value gives a number
     dominated by re-reads that is not billing-weighted. The schema refuses it. */
  assert.throws(
    () => writeRecord(project, record({ usage: { ...record().usage, totalTokens: 99 } }), evidence),
    /unexpected "totalTokens"/
  );
  assert.equal(readRecords(project, MATRIX).length, 0);
  /* And nothing at all is left behind — not even the evidence sibling, which an
     order that wrote first and validated second would have orphaned. */
  assert.equal(existsSync(evidencePath(project, MATRIX, CELL, 1)), false);
});

test("per-model usage survives as rows, not as one folded bucket", () => {
  const project = mkdtempSync(join(tmpdir(), "bench-record-"));
  const paths = writeRecord(project, record(), evidence);
  const { usage } = JSON.parse(readFileSync(paths.record, "utf8"));
  assert.equal(usage.byModel.length, 2);
  /* The housekeeping model is billed to the cell but must stay tellable from
     the model under test — folding them is what made a sonnet cell report
     haiku's tokens as its own. */
  const haiku = usage.byModel.find((row) => row.model.startsWith("claude-haiku"));
  assert.equal(haiku.inputTokens, 1009);
  assert.equal(usage.mainLoop.outputTokens, 1337);
});

test("the record accepts every field the runner actually writes", () => {
  /* This is the test that was missing. `timedOut` was added to the schema with a
     text replace against an anchor that occurs twice, so it landed in the frozen
     protocol-v1 definition and never reached runRecord. The suite stayed green
     because the fixture did not carry the field, and the defect surfaced only
     when a paid cell finished its query and then failed to write. */
  const project = mkdtempSync(join(tmpdir(), "bench-record-"));
  const paths = writeRecord(project, record(), evidence);
  const stored = JSON.parse(readFileSync(paths.record, "utf8"));
  assert.equal(stored.timedOut, false);

  /* And a run that did time out is recordable, not just the happy path. */
  writeRecord(project, record({ attempt: 2, timedOut: true, responseStatus: "failed", answer: null }), evidence);
  assert.equal(readRecords(project, MATRIX)[1].record.timedOut, true);
});
