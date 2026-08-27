import assert from "node:assert/strict";
import test from "node:test";
import { HELPS_AT, INDISTINGUISHABLE_AT, buildScorecard, readingOf, scoreAnswer } from "../scripts/bench/score.mjs";

const truth = {
  files: ["a.ts", "b.ts", "c.ts", "d.ts"],
  symbols: [{ file: "a.ts", symbol: "Service" }],
  exclusions: [],
};

test("recall and precision are separate measures and never combined", () => {
  const score = scoreAnswer({ files: ["a.ts", "b.ts", "z.ts"], symbols: [] }, truth);
  assert.equal(score.recall, 0.5);
  assert.equal(score.precision, 2 / 3);
  assert.deepEqual(score.surplus, ["z.ts"]);
  assert.deepEqual(score.missed, ["c.ts", "d.ts"]);
});

test("symbols match exactly; a method is not its class", () => {
  const near = scoreAnswer({ files: ["a.ts"], symbols: [{ file: "a.ts", symbol: "Service.call" }] }, truth);
  assert.equal(near.symbolRecall, 0);
  const exact = scoreAnswer({ files: ["a.ts"], symbols: [{ file: "a.ts", symbol: "Service" }] }, truth);
  assert.equal(exact.symbolRecall, 1);
});

test("an unparseable answer scores zero rather than throwing", () => {
  assert.equal(scoreAnswer(null, truth).parsed, false);
  assert.equal(scoreAnswer({ files: "a.ts" }, truth).parsed, false);
});

test("the thresholds are the ones fixed before the first run", () => {
  assert.equal(HELPS_AT, 0.25);
  assert.equal(INDISTINGUISHABLE_AT, 0.1);
  assert.equal(readingOf(0.25), "earns-its-keep");
  assert.equal(readingOf(0.1), "no-difference");
  assert.equal(readingOf(-0.1), "no-difference");
  assert.equal(readingOf(0.2), "inconclusive");
});

const task = (id, role) => ({ id, role, feature: "f", groundTruth: truth, provenance: { kind: "authored" } });

const entry = (taskId, arm, repetition, recall, precision = 1) => ({
  cell: { taskId, arm, model: "sonnet", repetition },
  run: {},
  score: { parsed: true, recall, precision, symbolRecall: 1, found: [], missed: [], surplus: [] },
});

const matrix = {
  mode: "confirmatory",
  arms: ["control", "toon"],
  models: ["sonnet"],
  repetitions: 2,
  tasks: [task("easy", "trap"), task("hard", "trap"), task("floor", "floor")],
};

test("repetitions average within a task, then tasks weigh equally", () => {
  /* `easy` is measured four times and `hard` twice. A flat mean over runs would
     let the task that happens to have more repetitions dominate — which is what
     the v0 reporter did, and why it read 44%→48% where the protocol's own rule
     reads 43.8%→45.8% from the same sweep. */
  const scored = [
    entry("easy", "control", 1, 1), entry("easy", "control", 2, 1),
    entry("easy", "toon", 1, 1), entry("easy", "toon", 2, 1),
    entry("hard", "control", 1, 0), entry("hard", "toon", 1, 0.5),
    entry("floor", "control", 1, 1), entry("floor", "toon", 1, 1),
  ];
  const { byModel } = buildScorecard({ matrix, scored });
  const result = byModel.sonnet.arms.toon;
  assert.equal(result.control, 0.5);      // (1 + 0) / 2, not 3/5
  assert.equal(result.treatment, 0.75);   // (1 + 0.5) / 2
  assert.equal(result.gap, 0.25);
  assert.equal(result.reading, "earns-its-keep");
});

test("a trap task missing from one arm forfeits the reading rather than shrinking it", () => {
  const scored = [
    entry("easy", "control", 1, 1), entry("easy", "toon", 1, 1),
    entry("hard", "control", 1, 0),
    entry("floor", "control", 1, 1), entry("floor", "toon", 1, 1),
  ];
  const { byModel } = buildScorecard({ matrix, scored });
  assert.match(byModel.sonnet.arms.toon.reading, /^no reading — 1 of 2 trap tasks/);
});

test("an arm that did not run is not reported as floor harm", () => {
  /* null < 1 is true in JavaScript, so a missing cell would otherwise read as
     the document damaging the easy control — the most damaging thing this
     report could get wrong. */
  const scored = [
    entry("easy", "control", 1, 1), entry("easy", "toon", 1, 1),
    entry("hard", "control", 1, 1), entry("hard", "toon", 1, 1),
    entry("floor", "control", 1, 1),
  ];
  const [floorResult] = buildScorecard({ matrix, scored }).byModel.sonnet.arms.toon.floor;
  assert.equal(floorResult.treatmentRecall, null);
  assert.equal(floorResult.measured, false);
  assert.equal(floorResult.harmed, false);
});

test("real floor harm overrides an otherwise positive reading", () => {
  const scored = [
    entry("easy", "control", 1, 0), entry("easy", "toon", 1, 1),
    entry("hard", "control", 1, 0), entry("hard", "toon", 1, 1),
    entry("floor", "control", 1, 1), entry("floor", "toon", 1, 0.5),
  ];
  const result = buildScorecard({ matrix, scored }).byModel.sonnet.arms.toon;
  assert.equal(result.gap, 1);
  assert.equal(result.reading, "floor-harm");
});

test("an exploratory matrix reports numbers and forfeits the verdict", () => {
  const scored = [
    entry("easy", "control", 1, 0), entry("easy", "toon", 1, 1),
    entry("hard", "control", 1, 0), entry("hard", "toon", 1, 1),
    entry("floor", "control", 1, 1), entry("floor", "toon", 1, 1),
  ];
  const result = buildScorecard({ matrix: { ...matrix, mode: "exploratory" }, scored }).byModel.sonnet.arms.toon;
  assert.equal(result.gap, 1);
  assert.equal(result.reading, "exploratory — no protocol verdict");
});

test("the spread behind each mean is carried, because one file can outweigh a threshold", () => {
  const scored = [
    entry("easy", "control", 1, 1), entry("easy", "control", 2, 0.25),
    entry("easy", "toon", 1, 1), entry("hard", "control", 1, 1), entry("hard", "toon", 1, 1),
    entry("floor", "control", 1, 1), entry("floor", "toon", 1, 1),
  ];
  const { spread } = buildScorecard({ matrix, scored }).byModel.sonnet.arms.toon;
  const easy = spread.find((row) => row.task === "easy");
  assert.deepEqual(easy.control, { min: 0.25, max: 1, n: 2 });
});
