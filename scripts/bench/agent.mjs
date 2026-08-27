/**
 * What the agent under test is: the one place a benchmark cell's conditions are
 * written down.
 *
 * Everything here is hashed into the condition identity, because everything here
 * can change what the agent does. Nothing that merely changes what we *record*
 * belongs in this file — that is `capture.mjs`, and keeping the two apart is what
 * stops a diagnostic improvement from orphaning cells somebody paid for.
 *
 * Three of these settings were found by running a cell and reading back what the
 * runtime actually assembled, not by reading documentation:
 *
 * `strictMcpConfig` — `mcpServers: {}` alone does not mean "no MCP". The first
 * sealed run reported the operator's own `claude.ai Google Drive` and
 * `claude.ai Postman` servers attached to the benchmark agent. The CLI runner
 * closed this with `--strict-mcp-config`; a naive port of it does not.
 *
 * `settingSources: []` — its name suggests it isolates the session, and it only
 * isolates *filesystem settings*. Omitted, it loads `~/.claude/CLAUDE.md`, the
 * arena's own `CLAUDE.md` and every parent's, plus user and project skills and
 * agents, into a prompt that is supposed to differ between arms in exactly one
 * thing.
 *
 * `skills: []` — the SDK's own note is that omitting it is "not skills off". It
 * is set for the same reason the empty MCP map is: to say so rather than rely on
 * a default. What the run showed is that it does not empty the *discovered* list
 * reported by `system/init`, and that this does not matter — see
 * `assertObserved` below, which checks capability rather than discovery.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BENCHMARK_SCHEMA } from "../benchmark-schema.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");

/**
 * The answer contract, as a schema in its own right rather than a pointer to one.
 *
 * It is handed to the model as a tool's input schema, and a tool schema must state
 * its own type. A root of `{ $ref }` does not: the first attempt at a protocol-v1
 * sweep had all sixteen cells refused with
 * `tools.3.custom.input_schema.type: Field required` before a token was read,
 * which on disk read as sixteen agents failing to answer and was one malformed
 * request sent sixteen times.
 *
 * So the definition is spread rather than referenced, and `$defs` carries only
 * what its properties still point at. It stays written down once, in the schema.
 */
export const ANSWER_SCHEMA = {
  ...BENCHMARK_SCHEMA.$defs.answer,
  $defs: Object.fromEntries(
    ["symbol", "repositoryPath"].map((name) => [name, BENCHMARK_SCHEMA.$defs[name]])
  ),
};

/** The tools an arm may use. Read-only: the benchmark asks where a change belongs. */
export const TOOLS = ["Read", "Grep", "Glob"];

/**
 * What `system/init` reports when the above is granted.
 *
 * `outputFormat` silently adds a fourth tool, so a check that expected the three
 * granted ones would fail on every healthy run. Recorded as its own constant so
 * the surprise is stated once instead of being absorbed into a fudge.
 */
export const STRUCTURED_OUTPUT_TOOL = "StructuredOutput";
export const OBSERVED_TOOLS = [...TOOLS, STRUCTURED_OUTPUT_TOOL];

export const PERMISSION_MODE = "dontAsk";

/**
 * Environment the child runs with, over the inherited one.
 *
 * `CLAUDE_CODE_PROMPT_CACHE_TTL` is the load-bearing entry. Claude Code chooses
 * the cache TTL by subscription state — a 1-hour write is billed at twice a
 * 5-minute one — so an unpinned TTL makes the cost of an identical cell depend on
 * how much credit the operator had left that afternoon. The first spike confirmed
 * the pin takes: `cache_creation` came back 10,152 ephemeral-5m and 0
 * ephemeral-1h.
 *
 * The two agent variables make delegation impossible rather than merely absent.
 * `Agent` is not in the toolset, so no sub-agent can be spawned; disabling the
 * built-in one closes the path where a tool the arm was never granted could still
 * reach a general-purpose agent.
 */
export const ENVIRONMENT = {
  CLAUDE_CODE_PROMPT_CACHE_TTL: "5m",
  CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL: "5m",
  CLAUDE_AGENT_SDK_DISABLE_BUILTIN_AGENTS: "1",
  CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1",
  /* Native telemetry, declared here rather than switched on by the capture layer:
     a run that exports it is doing work a run that does not is not, and the point
     of this file is that nothing about the child's environment is left unstated.
     The endpoint is deliberately absent — it is an ephemeral port belonging to
     whichever process is running, recorded like the arena path and hashed like
     neither. Console exporters are not an option: they write to the child's
     stdout, which the SDK is consuming as the message stream. */
  CLAUDE_CODE_ENABLE_TELEMETRY: "1",
  OTEL_LOGS_EXPORTER: "otlp",
  OTEL_METRICS_EXPORTER: "otlp",
  OTEL_EXPORTER_OTLP_PROTOCOL: "http/json",
  OTEL_LOGS_EXPORT_INTERVAL: "1000",
  OTEL_METRIC_EXPORT_INTERVAL: "1000",
};

/**
 * The system prompt.
 *
 * The preset, because the hypothesis is about an AI coding agent and that means
 * Claude Code as it actually behaves, not a bare model. `excludeDynamicSections`
 * because cwd, environment info and git status are per-machine noise sitting in
 * the cached prefix: excluding them makes two cells comparable and lets the
 * prefix survive between them.
 */
export const SYSTEM_PROMPT = {
  type: "preset",
  preset: "claude_code",
  excludeDynamicSections: true,
};

/** The SDK version is part of the condition: it carries its own agent runtime. */
export const sdkVersion = () =>
  JSON.parse(
    readFileSync(join(ROOT, "node_modules/@anthropic-ai/claude-agent-sdk/package.json"), "utf8")
  ).version;

/** Everything above, as the object the condition identity hashes. */
export const declaredCondition = (answerSchemaSha256) => ({
  sdkVersion: sdkVersion(),
  tools: TOOLS,
  observedTools: OBSERVED_TOOLS,
  permissionMode: PERMISSION_MODE,
  settingSources: [],
  skills: [],
  strictMcpConfig: true,
  mcpServers: {},
  systemPrompt: SYSTEM_PROMPT,
  environment: ENVIRONMENT,
  forwardSubagentText: true,
  answerSchemaSha256,
});

/** The options one cell is run with. `prompt` is the whole treatment. */
export function queryOptions({ model, cwd, answerSchema, abortController, maxBudgetUsd, telemetryEndpoint }) {
  return {
    model,
    cwd,
    tools: TOOLS,
    allowedTools: TOOLS,
    permissionMode: PERMISSION_MODE,
    settingSources: [],
    skills: [],
    strictMcpConfig: true,
    mcpServers: {},
    systemPrompt: SYSTEM_PROMPT,
    outputFormat: { type: "json_schema", schema: answerSchema },
    /* Without this, an assistant message's output_tokens is the count the API had
       reported before generating — a placeholder every message of one response
       repeats. With it, each message_delta carries the real figure, and the
       per-pass sum reconciles to the result exactly: 1,337 on the run that
       established it. */
    includePartialMessages: true,
    /* Sub-agent messages reach the stream only when this is set. Nothing can
       delegate under this condition, so it changes no run today — but with it off,
       a condition that *did* grant the Agent tool would report per-agent tables
       that under-count while the cost totals stayed right, which is the worst
       shape a measurement error can take. Set here so turning delegation on later
       is one change rather than two, and so the per-agent numbers are never
       quietly wrong. */
    forwardSubagentText: true,
    maxBudgetUsd,
    abortController,
    /* The TypeScript SDK *replaces* the child environment rather than merging
       into it, so PATH has to be carried across by hand. */
    env: {
      ...process.env,
      ...ENVIRONMENT,
      ...(telemetryEndpoint ? { OTEL_EXPORTER_OTLP_ENDPOINT: telemetryEndpoint } : {}),
    },
  };
}

/**
 * What the runtime says it assembled, against what we asked for.
 *
 * Checked on capability, not on inventory. `system/init` reports every skill and
 * slash command it *discovered*, and sealing the session does not empty those
 * lists — but with no `Skill` tool granted and a prompt that never opens with a
 * slash, none of them is reachable, and the cached prefix was byte-identical at
 * 8,708 tokens with and without. Asserting on discovery would fail every healthy
 * run; asserting on the toolset catches the thing that actually differs.
 */
export function assertObserved(init, requestedModel) {
  const problems = [];
  const tools = [...(init.tools ?? [])].sort();
  if (tools.join(",") !== [...OBSERVED_TOOLS].sort().join(",")) {
    problems.push(`tools ${tools.join("+") || "none"}`);
  }
  if (init.permissionMode !== PERMISSION_MODE) problems.push(`permissionMode ${init.permissionMode}`);
  if ((init.mcp_servers ?? []).length) {
    problems.push(`mcp servers ${init.mcp_servers.map((s) => s.name).join(", ")}`);
  }
  if ((init.agents ?? []).length) problems.push(`agents ${init.agents.length}`);
  if (init.model !== requestedModel && !init.model?.includes(requestedModel)) {
    problems.push(`model ${init.model}`);
  }
  if (problems.length) throw new Error(`observed condition differs: ${problems.join("; ")}`);
  return {
    sessionId: init.session_id,
    model: init.model,
    tools: init.tools,
    permissionMode: init.permissionMode,
    runtimeVersion: init.claude_code_version,
    apiKeySource: init.apiKeySource,
    /* How many agents the runtime said it had, not merely that the check passed.
       Without it a record proves no agent *ran*; with it, it proves none was
       offered — and those are different claims about the same zero. */
    agentsAvailable: (init.agents ?? []).length,
    skillsDiscovered: (init.skills ?? []).length,
    slashCommandsDiscovered: (init.slash_commands ?? []).length,
  };
}
