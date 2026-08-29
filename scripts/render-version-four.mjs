/**
 * Version four is the strongest candidate that still fits the 15 KB product
 * ceiling. It starts from v2.1, the cheapest representation that improved over
 * v2 without provoking the graph's large thinking cost, then spends the small
 * remaining allowance on longer change-trigger clauses.
 *
 * Search-reachable files get 140 characters and files the feature search misses
 * get 450, preserving the established rule that otherwise unreachable knowledge
 * earns more of the budget. Selection remains semantic: conditions and
 * consequences survive before generic descriptions.
 */
import { minimalFeatureData } from "./render-minimal.mjs";

export const VERSION_FOUR_BUDGET_BYTES = 15_000;

export const versionFourFeatureData = (compact, unreachable, { commit = null } = {}) =>
  minimalFeatureData(compact, unreachable, {
    commit,
    selectBy: "meaning",
    limits: { reachable: 140, unreachable: 450 },
  });
