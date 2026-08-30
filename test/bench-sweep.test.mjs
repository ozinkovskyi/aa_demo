import assert from "node:assert/strict";
import test from "node:test";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync } from "node:fs";
import { selection } from "../scripts/bench/sweep.mjs";
import { estimate } from "../scripts/bench/price.mjs";

const matrix = {
  project: "bench/nowhere",
  arms: ["control", "v2"],
  models: ["haiku", "sonnet", "opus", "claude-fable-5"],
};

const cell = (over) => ({ taskId: "window-surfaces", arm: "control", model: "sonnet", repetition: 1, ...over });

const CELLS = [
  cell({ arm: "control", model: "haiku" }),
  cell({ arm: "v2", model: "haiku" }),
  cell({ arm: "control", model: "opus" }),
  cell({ arm: "v2", model: "opus" }),
];

const no = { "only-arm": null, "only-model": null };

test("with no selector every missing cell is bought", () => {
  const only = selection(matrix, no);
  assert.equal(only.label, null);
  assert.deepEqual(CELLS.filter(only.keep), CELLS);
});

test("--only-model buys one model across both arms", () => {
  const only = selection(matrix, { ...no, "only-model": "opus" });
  assert.equal(only.label, "opus");
  assert.deepEqual(CELLS.filter(only.keep).map((c) => c.arm), ["control", "v2"]);
});

test("two selectors narrow on both axes at once", () => {
  const only = selection(matrix, { "only-arm": "v2", "only-model": "haiku" });
  const kept = CELLS.filter(only.keep);
  assert.equal(kept.length, 1);
  assert.equal(only.label, "v2 · haiku");
});

test("a model this matrix does not have is refused by name", () => {
  /* The expensive mistake this closes is a typo that silently buys nothing: the
     model is part of the cell id, so a misspelling cannot match a cell and the
     sweep would otherwise report a clean finish having run none of them. */
  assert.throws(
    () => selection(matrix, { ...no, "only-model": "fable" }),
    /--only-model fable: this matrix has haiku, sonnet, opus, claude-fable-5/
  );
});

test("an arm this matrix does not have is refused the same way", () => {
  assert.throws(() => selection(matrix, { ...no, "only-arm": "v5" }), /--only-arm v5: this matrix has control, v2/);
});

test("what is left is named as legs, in the flags that buy the next one", () => {
  const only = selection(matrix, { ...no, "only-model": "haiku" });
  const elsewhere = CELLS.filter((c) => !only.keep(c));
  assert.deepEqual([...new Set(elsewhere.map(only.leg))], ["opus"]);
  assert.equal(only.flags(elsewhere[0]), "--only-model opus");
});

test("a cell kind that has never run contributes nothing and is named", () => {
  /* The four-model matrix is where this stopped being a detail: ten of its twelve
     cell kinds had no history, and an estimate that quietly priced the two it knew
     would have read as an estimate of the purchase. */
  const project = mkdtempSync(join(tmpdir(), "bench-price-"));
  const cost = estimate({ ...matrix, project, conditionSha256: "c".repeat(64) }, CELLS, 12);
  assert.equal(cost.expected, 0);
  assert.equal(cost.low, 0);
  assert.equal(cost.high, 0);
  assert.equal(cost.samples, 0);
  assert.equal(cost.ceiling, 48);
  assert.deepEqual(cost.unknown.sort(), [
    "window-surfaces/control/haiku",
    "window-surfaces/control/opus",
    "window-surfaces/v2/haiku",
    "window-surfaces/v2/opus",
  ]);
});

test("the ceiling counts only the cells this session will buy", () => {
  const project = mkdtempSync(join(tmpdir(), "bench-price-"));
  const only = selection(matrix, { ...no, "only-model": "opus" });
  const cost = estimate({ ...matrix, project, conditionSha256: "c".repeat(64) }, CELLS.filter(only.keep), 12);
  assert.equal(cost.ceiling, 24);
});
