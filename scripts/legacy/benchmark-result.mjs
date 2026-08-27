import { existsSync, mkdirSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { assertBenchmark } from "../benchmark-schema.mjs";

export function resultPath(projectDir, matrixId, cellId, attempt) {
  return join(projectDir, "runs", matrixId, `${cellId}--${attempt}.json`);
}

export function writeResult(projectDir, result) {
  assertBenchmark(result, "run", `run ${result.cellId}`);
  const path = resultPath(projectDir, result.matrixId, result.cellId, result.attempt);
  if (existsSync(path)) throw new Error(`${path} already exists; results are immutable`);
  mkdirSync(dirname(path), { recursive: true });
  const temporary = `${path}.tmp-${process.pid}`;
  writeFileSync(temporary, `${JSON.stringify(result, null, 2)}\n`, { flag: "wx" });
  renameSync(temporary, path);
  return path;
}

export function nextAttempt(projectDir, matrixId, cellId) {
  const directory = join(projectDir, "runs", matrixId);
  if (!existsSync(directory)) return 1;
  const attempts = readdirSync(directory)
    .map((name) => new RegExp(`^${cellId}--([1-9][0-9]*)\\.json$`).exec(name)?.[1])
    .filter(Boolean)
    .map(Number);
  return attempts.length ? Math.max(...attempts) + 1 : 1;
}
