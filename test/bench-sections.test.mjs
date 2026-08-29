import assert from "node:assert/strict";
import test from "node:test";
import { reconciliation } from "../scripts/bench/sections-audit.mjs";
import { isDegraded, section, unavailable } from "../scripts/bench/format.mjs";
import { purchaseOrder } from "../scripts/bench/sections-cost.mjs";

const cells = { valid: new Set(["a"]), missing: [], rejected: [], invalid: [], foreign: [], duplicates: [] };
const audit = { runs: 2, broken: [], unfinishedRuns: 0, unfinishedTokens: 0, offStreamModels: [], offStreamUsd: 0, guessedPricing: [] };

/**
 * Two repetitions of one arm on one task. They are handed byte-identical text —
 * `promptSha256` covers the task and the document, not the repetition — so the
 * size the runtime built is the thing under observation here.
 */
const runs = (...sizes) => sizes.map((size, index) => ({
  cell: { arm: "control", taskId: "declarative-delete", model: "sonnet", repetition: index + 1 },
  run: {
    cellId: `cell-${index}`,
    passes: [{ cacheWriteTokens: 8708 }],
    telemetry: { bySource: [{ querySource: "generate_session_title", inputTokens: size }] },
  },
}));

test("a prompt the runtime built the same way twice is reported as unchanged", () => {
  const text = reconciliation(cells, audit, runs(1009, 1009)).join("\n");
  assert.match(text, /the runtime built a prompt of the same size every time/);
  /* The claim has to stay the modest one. A spread of zero says nothing entered
     between these two runs; it cannot say nothing is there. */
  assert.match(text, /not that nothing is there/);
});

test("a prompt that grew between two runs of one cell is called out", () => {
  /* The shape an instruction file entering the prompt would take: the harness
     hands both runs the same text, so the difference came from around it. */
  const text = reconciliation(cells, audit, runs(1009, 3410)).join("\n");
  assert.match(text, /\*\*The runtime built a different prompt/);
  assert.match(text, /2,401/, "the spread is the size of what appeared");
  assert.match(text, /Treat every figure above as suspect/);
});

test("the check says it is unavailable rather than passing when telemetry is absent", () => {
  const withoutTelemetry = runs(1009, 1009).map((entry) => ({ ...entry, run: { ...entry.run, telemetry: null } }));
  const text = reconciliation(cells, audit, withoutTelemetry).join("\n");
  assert.match(text, /Assembled-prompt check unavailable/);
  /* An absent check must never read as a passed one. */
  assert.doesNotMatch(text, /same size every time/);
});

test("one run of a cell is not enough to compare against", () => {
  const text = reconciliation(cells, audit, runs(1009)).join("\n");
  assert.match(text, /Assembled-prompt check unavailable/);
});

test("reconciliation still leads with the token soundness it existed for", () => {
  const broken = { ...audit, broken: [{ cellId: "f".repeat(64), attempt: 1, unexplained: ["cacheReadTokens 512"] }] };
  const text = reconciliation(cells, broken, runs(1009, 1009)).join("\n");
  assert.match(text, /\*\*1 run\(s\) do not reconcile\.\*\*/);
  assert.match(text, /Nothing above this section should be quoted/);
});

test("a bold finding is not collected as a section that could not be filled", () => {
  /* The old check was `startsWith("*") && endsWith("*")`, which a wholly bold
     line also satisfies. Two sections open a finding with bold, so that check
     was one rewording away from reporting a problem as an absence. */
  assert.equal(isDegraded(["**3 run(s) do not reconcile.**"]), false);
  assert.equal(isDegraded(["*No baseline is captured.*"]), true);
  assert.equal(isDegraded(unavailable("Against baseline", "nothing stored")), true);
  assert.equal(isDegraded(section("Verdict", ["| a | b |"])), false);
});

/**
 * Purchase order is derived, never declared. `counterbalanced()` alternates arms
 * in the *plan*, and `--only-arm` fills a matrix in an order the plan never
 * described — so the only trustworthy source is the runs' own start times.
 */
const bought = (...pairs) => ({
  scored: pairs.map(([arm, startedAt], index) => ({
    cell: { arm, taskId: "window-surfaces", model: "sonnet", repetition: index + 1 },
    run: { startedAt },
  })),
});

test("arms bought one after the other are called blocked, and the cost is disowned", () => {
  const text = purchaseOrder(bought(
    ["control", "2026-08-29T10:00:00Z"], ["control", "2026-08-29T10:05:00Z"],
    ["toon", "2026-08-30T09:00:00Z"], ["toon", "2026-08-30T09:05:00Z"]
  )).join("\n");
  assert.match(text, /\*\*The arms were bought in blocks/);
  assert.match(text, /not comparable across arms/);
  /* The claim must stay bounded: a cache changes what a prefix costs, never what
     it says, so the quality sections are untouched and must be said to be. */
  assert.match(text, /Recall and precision are untouched/);
});

test("an order read out of sequence still reports the sequence that happened", () => {
  /* The entries arrive in whatever order the records were read off disk. If the
     sort were dropped, this alternating sweep would read as two clean blocks. */
  const text = purchaseOrder(bought(
    ["control", "2026-08-29T10:00:00Z"], ["control", "2026-08-29T10:10:00Z"],
    ["toon", "2026-08-29T10:05:00Z"], ["toon", "2026-08-29T10:15:00Z"]
  )).join("\n");
  assert.match(text, /alternated across 4 block\(s\)/);
  assert.doesNotMatch(text, /bought in blocks/);
});

test("one arm alone is not called blocked — it is the state a split sweep is halfway through", () => {
  const text = purchaseOrder(bought(
    ["control", "2026-08-29T10:00:00Z"], ["control", "2026-08-29T10:05:00Z"]
  )).join("\n");
  assert.match(text, /no arm order to read/);
  assert.doesNotMatch(text, /bought in blocks/);
  assert.match(text, /when the other arm is bought/);
});

test("a run with no start time makes the reading unavailable rather than partial", () => {
  const runs = bought(["control", "2026-08-29T10:00:00Z"], ["toon", "2026-08-30T09:00:00Z"]);
  runs.scored.push({ cell: { arm: "toon" }, run: {} });
  const text = purchaseOrder(runs).join("\n");
  assert.match(text, /Purchase order unavailable/);
  /* An absent check must never read as a passed one, in either direction. */
  assert.doesNotMatch(text, /alternated/);
  assert.doesNotMatch(text, /bought in blocks/);
});

test("the purchase order travels inside the cost section rather than a thirteenth section", () => {
  /* The report's contract is twelve sections, always present, always in order.
     A new finding has to land inside one of them. */
  assert.ok(isDegraded(purchaseOrder(bought(["control", "2026-08-29T10:00:00Z"]))), "one arm is an absence");
});
