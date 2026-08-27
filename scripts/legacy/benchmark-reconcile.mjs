import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { assertBenchmark } from "../benchmark-schema.mjs";

function reasonRunIsInvalid(run, matrix, cell) {
  if (run.matrixId !== matrix.matrixId) return "foreign matrix";
  if (!cell) return "foreign cell";
  if (run.instrumentSha256 !== matrix.instrumentSha256) return "wrong instrument";
  if (run.repositoryCommit !== cell.repositoryCommit) return "wrong repository commit";
  if (run.requestedModel !== cell.model) return "wrong requested model";
  if (run.responseStatus !== "success") return `response status ${run.responseStatus}`;
  if (!run.arenaCleanAfter) return "dirty arena";
  if (!run.answer) return "missing structured answer";
  return null;
}

export function reconcileMatrix(matrix, projectDir) {
  const directory = join(projectDir, "runs", matrix.matrixId);
  const attempts = new Map(matrix.cells.map((cell) => [cell.cellId, []]));
  const invalid = [];
  const rejected = [];
  const foreign = [];

  if (existsSync(directory)) for (const file of readdirSync(directory).filter((name) => name.endsWith(".json"))) {
    const path = join(directory, file);
    let run;
    try {
      run = assertBenchmark(JSON.parse(readFileSync(path, "utf8")), "run", path);
    } catch (error) {
      invalid.push({ path, reason: error.message });
      continue;
    }
    if (basename(path) !== `${run.cellId}--${run.attempt}.json`) {
      invalid.push({ path, reason: "filename does not match cell and attempt" });
      continue;
    }
    const cell = matrix.cells.find((candidate) => candidate.cellId === run.cellId);
    const reason = reasonRunIsInvalid(run, matrix, cell);
    if (!cell) foreign.push({ path, reason });
    else if (reason) rejected.push({ path, cellId: cell.cellId, reason });
    else attempts.get(cell.cellId).push({ path, run });
  }

  const valid = new Map();
  const duplicates = [];
  for (const [cellId, accepted] of attempts) {
    if (accepted.length === 1) valid.set(cellId, accepted[0]);
    if (accepted.length > 1) duplicates.push({ cellId, paths: accepted.map(({ path }) => path) });
  }
  const missing = matrix.cells.filter((cell) => !valid.has(cell.cellId));
  return { valid, missing, invalid, rejected, foreign, duplicates, complete:
    missing.length === 0 && invalid.length === 0 && foreign.length === 0 && duplicates.length === 0 };
}
