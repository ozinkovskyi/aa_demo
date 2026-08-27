import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { assertBenchmark } from "../benchmark-schema.mjs";
import { SCORING_VERSION } from "./benchmark-scorecard.mjs";

const sortedUnique = (values) => [...new Set(values)].sort();

export function compatibilityOf(matrix) {
  return {
    protocolVersion: matrix.protocolVersion,
    instrumentSha256: matrix.instrumentSha256,
    scoringVersion: SCORING_VERSION,
    taskSha256s: sortedUnique(matrix.cells.map((cell) => cell.taskSha256)),
    repositoryCommits: sortedUnique(matrix.cells.map((cell) => cell.repositoryCommit)),
    arms: [...matrix.arms],
    models: [...matrix.models],
    repetitions: matrix.repetitions,
    documents: sortedUnique(matrix.cells.flatMap((cell) => cell.document ? [cell.document.sha256] : [])),
  };
}

export function createBaseline(matrix, scorecard, capturedAt = new Date().toISOString()) {
  return assertBenchmark({
    ...compatibilityOf(matrix),
    capturedAt,
    matrixId: matrix.matrixId,
    summary: scorecard.byModel,
  }, "baseline");
}

export function readBaseline(path) {
  return assertBenchmark(JSON.parse(readFileSync(path, "utf8")), "baseline", path);
}

export function writeBaseline(path, baseline) {
  if (existsSync(path)) throw new Error(`${path} already exists; baselines are immutable`);
  writeFileSync(path, `${JSON.stringify(baseline, null, 2)}\n`, { flag: "wx" });
  return path;
}

export function assertComparable(matrix, baseline) {
  const current = compatibilityOf(matrix);
  const mismatches = Object.keys(current).filter(
    (key) => JSON.stringify(current[key]) !== JSON.stringify(baseline[key])
  );
  if (mismatches.length) throw new Error(`baseline is incompatible: ${mismatches.join(", ")}`);
  return baseline;
}

export function comparisonRows(scorecard, baseline) {
  const rows = [];
  for (const [model, current] of Object.entries(scorecard.byModel)) {
    for (const [arm, now] of Object.entries(current.arms)) {
      const before = baseline.summary[model]?.arms?.[arm];
      if (!before) throw new Error(`baseline has no ${model}/${arm} summary`);
      rows.push({ model, arm, recall: now.treatment - before.treatment,
        tokens: now.usage.treatment.tokens - before.usage.treatment.tokens,
        usd: now.usage.treatment.usd - before.usage.treatment.usd });
    }
  }
  return rows;
}
