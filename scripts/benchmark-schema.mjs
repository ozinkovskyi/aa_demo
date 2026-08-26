import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkDefinition, unsupportedBy } from "./check-schema.mjs";

const SCHEMA_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  "../schema/benchmark.schema.json"
);

export const BENCHMARK_SCHEMA = JSON.parse(readFileSync(SCHEMA_PATH, "utf8"));

const unsupported = unsupportedBy(BENCHMARK_SCHEMA);
if (unsupported.length) {
  throw new Error(`benchmark schema is unsupported: ${unsupported.join("; ")}`);
}

export function assertBenchmark(value, definition, label = definition) {
  const report = { problems: [], fail(message) { this.problems.push(message); } };
  checkDefinition(value, BENCHMARK_SCHEMA, definition, report);
  if (report.problems.length) {
    throw new Error(`${label} is invalid:\n  ${report.problems.join("\n  ")}`);
  }
  return value;
}
