import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { assertBenchmark, BENCHMARK_SCHEMA } from "../benchmark-schema.mjs";
import { sha256 } from "../stable-json.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const RUNNER_FILES = [
  "scripts/bench-arms.mjs",
  "scripts/bench-brief.mjs",
  "scripts/bench-document.mjs",
  "scripts/bench-run.mjs",
  "scripts/benchmark-instrument.mjs",
  "schema/benchmark.schema.json",
];

export const RUNNER_VERSION = "1";
export const TOOLS = ["Read", "Grep", "Glob"];
export const MCP_CONFIG = { mcpServers: {} };
export const SETTINGS = { claudeMdExcludes: ["~/.claude/CLAUDE.md", "~/.claude/rules/**"] };
/**
 * The answer definition as a schema in its own right, not a pointer to one.
 *
 * This is handed to the API as a tool's input schema, and a tool schema must
 * state its own type. A root of `{ $ref }` does not: every cell of the first
 * v1 sweep was refused with `tools.3.custom.input_schema.type: Field required`
 * before a single token was read, which reads on disk as sixteen agents that
 * failed to answer and was in fact one malformed request sent sixteen times.
 *
 * So `answer` is spread rather than referenced, and `$defs` carries only what
 * its properties still point at. The definition itself stays in
 * benchmark.schema.json, which remains the one place it is written down.
 */
export const ANSWER_SCHEMA = {
  ...BENCHMARK_SCHEMA.$defs.answer,
  $defs: Object.fromEntries(["symbol", "repositoryPath"].map(
    (name) => [name, BENCHMARK_SCHEMA.$defs[name]]
  )),
};

export const settingsForHome = (home) => ({
  claudeMdExcludes: SETTINGS.claudeMdExcludes.map((path) => path.replace(/^~/, home)),
});

const runnerSourceSha256 = () =>
  sha256(RUNNER_FILES.map((path) => [path, readFileSync(join(ROOT, path), "utf8")]));

export function createInstrument(claudeCliVersion) {
  const instrument = {
    protocolVersion: 1,
    runnerVersion: RUNNER_VERSION,
    runnerSourceSha256: runnerSourceSha256(),
    claudeCliVersion,
    tools: TOOLS,
    permissionMode: "dontAsk",
    safeMode: true,
    mcpConfigSha256: sha256(MCP_CONFIG),
    settingsSha256: sha256(SETTINGS),
    answerSchemaSha256: sha256(ANSWER_SCHEMA),
    environmentPolicy: "inherit-auth-without-raw-tracing",
  };
  assertBenchmark(instrument, "instrument");
  return { instrument, instrumentSha256: sha256(instrument) };
}
