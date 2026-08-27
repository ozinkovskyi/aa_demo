import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  assertComparable, compatibilityOf, createBaseline, readBaseline, writeBaseline,
} from "../scripts/legacy/benchmark-baseline.mjs";
import { writeResult } from "../scripts/legacy/benchmark-result.mjs";
import { assertBenchmark } from "../scripts/benchmark-schema.mjs";

const HASH = "a".repeat(64);
const OTHER_HASH = "b".repeat(64);
const COMMIT = "c".repeat(40);

const matrix = {
  protocolVersion: 1,
  matrixId: HASH,
  instrumentSha256: HASH,
  arms: ["control", "toon"],
  models: ["sonnet"],
  repetitions: 2,
  cells: [
    {
      taskSha256: HASH, repositoryCommit: COMMIT, document: null,
    },
    {
      taskSha256: HASH, repositoryCommit: COMMIT,
      document: { sha256: OTHER_HASH },
    },
  ],
};

const scorecard = {
  byModel: {
    sonnet: {
      actualModel: "claude-sonnet-test",
      arms: {
        toon: {
          control: 0.5, treatment: 1, gap: 0.5, reading: "earns-its-keep", floor: [],
          usage: {
            control: { runs: 2, tokens: 10, usd: 0, toolCalls: 1, milliseconds: 2 },
            treatment: { runs: 2, tokens: 8, usd: 0, toolCalls: 1, milliseconds: 2 },
          },
        },
      },
    },
  },
};

test("baseline compatibility binds every comparison dimension", () => {
  const baseline = createBaseline(matrix, scorecard, "2026-08-26T00:00:00.000Z");
  assert.equal(assertComparable(matrix, baseline), baseline);
  assert.throws(
    () => assertComparable({ ...matrix, repetitions: 3 }, baseline),
    /repetitions/
  );
  assert.deepEqual(compatibilityOf(matrix).documents, [OTHER_HASH]);
});

test("baseline files and result files are immutable", () => {
  const root = mkdtempSync(join(tmpdir(), "aa-bench-artifacts-"));
  const baselinePath = join(root, "baseline.json");
  const baseline = createBaseline(matrix, scorecard, "2026-08-26T00:00:00.000Z");
  writeBaseline(baselinePath, baseline);
  assert.deepEqual(readBaseline(baselinePath), baseline);
  assert.throws(() => writeBaseline(baselinePath, baseline), /immutable/);

  const run = {
    protocolVersion: 1, matrixId: HASH, cellId: OTHER_HASH, attempt: 1,
    startedAt: "2026-08-26T00:00:00.000Z", completedAt: "2026-08-26T00:00:01.000Z",
    instrumentSha256: HASH, repositoryCommit: COMMIT, requestedModel: "sonnet",
    actualModel: "claude-sonnet-test", responseStatus: "success", arenaCleanAfter: true,
    answer: { files: ["src/a.ts"], symbols: [] },
    usage: { inputTokens: 1, cacheWriteTokens: 0, cacheReadTokens: 0,
      outputTokens: 1, totalTokens: 2, usd: 0, toolCalls: 1, milliseconds: 1 },
  };
  const resultPath = writeResult(root, run);
  assert.deepEqual(JSON.parse(readFileSync(resultPath, "utf8")), run);
  assert.throws(() => writeResult(root, run), /immutable/);
});

test("structured answers reject traversal and extra fields", () => {
  assert.throws(() => assertBenchmark({ files: ["../secret"], symbols: [] }, "answer"), /does not match/);
  assert.throws(() => assertBenchmark({ files: [], symbols: [], prose: "guess" }, "answer"), /unexpected/);
});
