/**
 * What a sweep is about to cost, from what the same cells have cost before.
 *
 * Held apart from the driver because it changes for its own reason: a new price
 * table, a new pooling rule, a new way of saying what has never been measured.
 * Sitting inside `sweep.mjs` it was also unreachable from a test, and the thing a
 * test would have said first is the thing a four-model matrix says out loud —
 * that an estimate covering two of twelve cell kinds is not an estimate of the
 * purchase, however exactly it prices the two.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { readRecords } from "./record.mjs";

/** Every matrix registered for a project, for pricing a new one from old runs. */
export function loadMatrices(project) {
  const directory = join(project, "matrices");
  if (!existsSync(directory)) return [];
  return readdirSync(directory)
    .filter((name) => name.endsWith(".json"))
    .map((name) => JSON.parse(readFileSync(join(directory, name), "utf8")));
}

/**
 * What the cells still to run have cost before, from records already on disk.
 *
 * A range rather than a figure: the same floor cell has been measured at $0.039,
 * $0.071 and $0.113 in one afternoon, so a single number would imply a precision
 * this does not have. A cell never run before contributes nothing and is named, so
 * the total is never quietly built on a guess — which is what the previous
 * driver's estimate did before it stopped being called at all.
 *
 * The range is over samples, and is **not** a bound. Summing every cell's cheapest
 * observation against every cell's dearest gives the range of the mean, not the
 * range of the outcome, and with two or three repetitions the dearest observation
 * is itself well short of the tail. That is how a sweep quoted at $6.89–$7.61 cost
 * $8.30. The ceiling `--budget` enforces per cell is reported beside it, because
 * that one is a bound.
 *
 * Three narrower faults fixed at the same time. The key carries the model, so a
 * two-model sweep cannot price opus cells from sonnet's history. Only the cells
 * that will actually run are priced, so a resume no longer re-quotes what has
 * already been paid for. And costs are pooled only from runs made under this
 * condition, because a retired condition carries a different price table.
 */
export function estimate(matrix, missing, budgetPerCell) {
  const seen = new Map();
  for (const other of loadMatrices(matrix.project)) {
    if (other.conditionSha256 !== matrix.conditionSha256) continue;
    const byCell = new Map(other.cells.map((cell) => [cell.cellId, cell]));
    for (const { record } of readRecords(matrix.project, other.matrixId)) {
      const cell = byCell.get(record.cellId);
      if (!cell || record.responseStatus !== "success") continue;
      const key = `${cell.taskId}/${cell.arm}/${cell.model}`;
      seen.set(key, [...(seen.get(key) ?? []), record.usage.estimatedUsd]);
    }
  }
  let low = 0;
  let high = 0;
  let expected = 0;
  let samples = Infinity;
  const unknown = new Set();
  for (const cell of missing) {
    const key = `${cell.taskId}/${cell.arm}/${cell.model}`;
    const costs = seen.get(key);
    if (!costs?.length) { unknown.add(key); continue; }
    low += Math.min(...costs);
    high += Math.max(...costs);
    expected += costs.reduce((total, cost) => total + cost, 0) / costs.length;
    samples = Math.min(samples, costs.length);
  }
  return {
    low, high, expected,
    samples: Number.isFinite(samples) ? samples : 0,
    ceiling: missing.length * budgetPerCell,
    unknown: [...unknown],
  };
}
