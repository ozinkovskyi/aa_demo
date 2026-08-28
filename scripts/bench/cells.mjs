/**
 * Does every cell of a matrix have exactly one run that may be believed?
 *
 * Named for what it reconciles. The previous generation had `bench-reconcile.mjs`
 * and `benchmark-reconcile.mjs` — one summing tokens against what was billed, the
 * other checking cell completeness — two unrelated jobs behind two names nobody
 * could tell apart. The token side is `audit.mjs`; this is the cell side.
 *
 * Everything here fails closed. A cell with no valid run, two valid runs, or a run
 * from a different matrix stops a verdict rather than shrinking the population it
 * is computed over. Missing cells are the failure mode that produces a plausible
 * report of an experiment that never finished.
 */
import { readRecords } from "./record.mjs";

/**
 * Why a run cannot stand for its cell.
 *
 * `actualModel` is checked, not just `requestedModel`. The previous reconciler
 * checked only what was asked for, so a run that asked for sonnet and was answered
 * by the housekeeping model would have passed as valid while carrying a false
 * statement about which model was measured. `.ai/TASKS.md` has carried that as an
 * open item; this is it closed.
 */
export function reasonRunIsInvalid(run, matrix, cell) {
  if (run.matrixId !== matrix.matrixId) return "foreign matrix";
  if (!cell) return "foreign cell";
  if (run.conditionSha256 !== matrix.conditionSha256) return "different condition";
  if (run.repositoryCommit !== cell.repositoryCommit) return "wrong repository commit";
  if (run.requestedModel !== cell.model) return "wrong requested model";
  if (!run.actualModel?.includes(cell.model) && run.actualModel !== cell.model) {
    return `answered by ${run.actualModel}, not ${cell.model}`;
  }
  if (run.responseStatus !== "success") return `response status ${run.responseStatus}`;
  if (!run.arenaCleanAfter) return "arena dirty after the run";
  if (!run.answer) return "no structured answer";
  /* The observed condition is what the runtime actually assembled. Its absence
     used to be tolerated, on the reasoning that such a run predated the check —
     but every stored v2 record carries one, and tolerating the field's absence
     is what let an unverified run count as valid. Demanded rather than guarded:
     a run nobody read the condition back from is not a run of this experiment. */
  if (!run.observed) return "condition never read back";
  if (run.observed.tools?.length === 0) return "observed no tools";
  return null;
}

export function reconcile(matrix, projectDir = matrix.project) {
  const byCell = new Map(matrix.cells.map((cell) => [cell.cellId, cell]));
  const valid = new Map();
  const rejected = [];
  const invalid = [];
  const foreign = [];
  const duplicates = [];

  for (const { path, record } of readRecords(projectDir, matrix.matrixId)) {
    const cell = byCell.get(record.cellId);
    const reason = reasonRunIsInvalid(record, matrix, cell);
    if (!cell) {
      foreign.push({ path, reason: reason ?? "foreign cell" });
      continue;
    }
    if (reason) {
      /* A run that failed honestly is a rejected attempt, kept as evidence and
         allowed to be followed by one that succeeds. A run that is structurally
         wrong for this matrix is invalid, and no retry rescues the matrix. */
      const structural = ["foreign matrix", "different condition", "wrong repository commit", "wrong requested model"];
      (structural.includes(reason) ? invalid : rejected).push({ path, cellId: record.cellId, reason });
      continue;
    }
    if (valid.has(record.cellId)) {
      duplicates.push({ path, cellId: record.cellId, reason: "a second accepted run for one cell" });
      continue;
    }
    valid.set(record.cellId, { path, run: record });
  }

  const missing = matrix.cells.filter((cell) => !valid.has(cell.cellId));
  return {
    valid, missing, invalid, rejected, foreign, duplicates,
    complete: missing.length === 0 && invalid.length === 0 && foreign.length === 0 && duplicates.length === 0,
  };
}

/** One line per problem, in the words a person would need to fix it. */
export function failureLines(reconciliation) {
  const lines = [];
  for (const cell of reconciliation.missing) {
    lines.push(`missing: ${cell.taskId} · ${cell.arm} · ${cell.model} · rep ${cell.repetition}`);
  }
  for (const [label, rows] of [
    ["invalid", reconciliation.invalid],
    ["foreign", reconciliation.foreign],
    ["duplicate", reconciliation.duplicates],
  ]) {
    for (const row of rows) lines.push(`${label}: ${row.reason} (${row.path})`);
  }
  return lines;
}
