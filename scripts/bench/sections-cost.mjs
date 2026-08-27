/**
 * What a sweep cost and where the effort went.
 *
 * Cost is reported apart from quality and never combined with it. Fewer tokens at
 * the same recall is a win; fewer tokens at lower recall is a trade, and which
 * trades are worth making is a person's call, not a scoring rule's.
 */
import { armName } from "./arms.mjs";
import { absent, count, percent, section, seconds, table, unavailable } from "./format.mjs";

const byArm = (scored) => {
  const arms = new Map();
  for (const entry of scored) {
    const list = arms.get(entry.cell.arm) ?? [];
    list.push(entry);
    arms.set(entry.cell.arm, list);
  }
  return arms;
};

const sum = (rows, pick) => rows.reduce((total, row) => total + pick(row), 0);

/**
 * Per model per arm, with the housekeeping model on its own row.
 *
 * Folding the models together is what made a sonnet cell report the cheap model's
 * tokens as its own. `costBasis` is printed because a figure priced `unknown` was
 * a guess at the default model's rate and must not be read as the others are.
 */
export function cost(scorecard) {
  const rows = [];
  for (const [arm, entries] of byArm(scorecard.scored)) {
    const models = new Map();
    for (const { run } of entries) {
      for (const model of run.usage.byModel) {
        const seen = models.get(model.model) ?? { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, usd: 0, basis: new Set() };
        seen.input += model.inputTokens;
        seen.output += model.outputTokens;
        seen.cacheRead += model.cacheReadTokens;
        seen.cacheWrite += model.cacheWriteTokens;
        seen.usd += model.costUsd;
        seen.basis.add(model.costBasis ?? "unknown");
        models.set(model.model, seen);
      }
    }
    const armTotal = [...models.values()].reduce((total, seen) => total + seen.usd, 0);
    for (const [model, seen] of [...models].sort((a, b) => b[1].usd - a[1].usd)) {
      rows.push([
        armName(arm), model, entries.length,
        count(seen.input), count(seen.cacheWrite), count(seen.cacheRead), count(seen.output),
        `$${seen.usd.toFixed(4)}`, percent(armTotal ? seen.usd / armTotal : 0), [...seen.basis].join("/"),
      ]);
    }
  }
  if (!rows.length) return unavailable("Cost", "No run survived reconciliation, so nothing was billed to report.");
  const sdk = scorecard.scored[0]?.run.usage.pricedBySdkVersion;
  return section("Cost", [
    ...table(
      ["arm", "model billed", "runs", "input", "cache write", "cache read", "output", "estimated", "share", "basis"],
      rows, { numeric: [2, 3, 4, 5, 6, 7, 8] }
    ),
    "",
    `Every dollar figure is the SDK's own estimate, priced by \`${sdk ?? absent}\` from a table bundled at build time. ` +
      "Anthropic's guidance is not to make financial decisions from it. A row whose basis is `unknown` was priced at a " +
      "guess at the default model's rate and should not be summed with the others.",
  ]);
}

/** Passes, tool calls, wall time, and how far the context grew. */
export function effort(scorecard) {
  const rows = [];
  for (const [arm, entries] of byArm(scorecard.scored)) {
    const passes = sum(entries, (entry) => entry.run.passes.length);
    const growth = entries
      .map((entry) => entry.run.passes)
      .filter((list) => list.length)
      .map((list) => list.at(-1).cacheReadTokens);
    rows.push([
      armName(arm), entries.length,
      count(Math.round(passes / entries.length)),
      count(Math.round(sum(entries, (entry) => entry.run.tools.length) / entries.length)),
      count(Math.round(sum(entries, (entry) => sum(entry.run.tools, (tool) => tool.resultBytes)) / entries.length)),
      count(Math.round(sum(entries, (entry) => sum(entry.run.passes, (pass) => pass.thinkingTokens)) / entries.length)),
      seconds(sum(entries, (entry) => entry.run.timings?.durationMs ?? 0) / entries.length),
      growth.length ? count(Math.round(growth.reduce((a, b) => a + b, 0) / growth.length)) : absent,
    ]);
  }
  if (!rows.length) return unavailable("Effort", "No run survived reconciliation.");
  return section("Effort", [
    ...table(
      ["arm", "runs", "passes/run", "tools/run", "bytes read/run", "thinking/run", "wall/run", "context at last pass"],
      rows, { numeric: [1, 2, 3, 4, 5, 6, 7] }
    ),
    "",
    "Context at the last pass is what one request was re-reading from cache by the end, which is where a long run's cost accumulates.",
  ]);
}

/**
 * Main loop against every sub-agent it spawned.
 *
 * Printed even when nothing delegated, because a table that reads "1 agent, main"
 * states a fact about the condition, whereas an absent section leaves a reader to
 * assume delegation was measured and found to be nil.
 */
export function agents(scorecard, matrix) {
  const rows = [];
  let delegated = 0;
  let spawnCalls = 0;
  for (const [arm, entries] of byArm(scorecard.scored)) {
    /* Both kinds are seeded at zero so the sub-agent row is always drawn. Leaving
       it out when nothing delegated made the reader infer the count from a missing
       row — and a count of zero is a measurement, not an absence. */
    const kinds = new Map([
      ["main", { agents: 0, passes: 0, toolCalls: 0, output: 0 }],
      ["subagent", { agents: 0, passes: 0, toolCalls: 0, output: 0 }],
    ]);
    for (const { run } of entries) {
      for (const agent of run.agents) {
        const seen = kinds.get(agent.kind);
        seen.agents += 1;
        seen.passes += agent.passes;
        seen.toolCalls += agent.toolCalls;
        seen.output += agent.outputTokens ?? 0;
        if (agent.kind === "subagent") delegated += 1;
      }
      spawnCalls += run.tools.filter((call) => call.name === "Agent" || call.name === "Task").length;
    }
    for (const [kind, seen] of kinds) {
      rows.push([armName(arm), kind, seen.agents, count(seen.passes), count(seen.toolCalls), count(seen.output)]);
    }
  }
  if (!rows.length) return unavailable("Agents", "No run survived reconciliation.");
  const granted = (matrix.condition?.tools ?? []).some((tool) => tool === "Agent" || tool === "Task");

  /* The runtime's own telemetry labels each request with the subsystem that
     issued it, so delegation is named rather than inferred. Where it agrees with
     the message stream the figures are corroborated by a separate pipeline;
     where it does not, one of the two readers is wrong. */
  const sources = new Map();
  let withTelemetry = 0;
  let disagreeing = 0;
  for (const [arm, entries] of byArm(scorecard.scored)) {
    for (const { run } of entries) {
      if (!run.telemetry) continue;
      withTelemetry += 1;
      if (run.telemetry.agreement && !run.telemetry.agreement.agrees) disagreeing += 1;
      for (const source of run.telemetry.bySource ?? []) {
        const key = `${arm}\u0000${source.querySource}`;
        const seen = sources.get(key) ?? { arm, querySource: source.querySource, requests: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, usd: 0 };
        seen.requests += source.requests;
        seen.input += source.inputTokens ?? 0;
        seen.output += source.outputTokens ?? 0;
        seen.cacheRead += source.cacheReadTokens ?? 0;
        seen.cacheWrite += source.cacheWriteTokens ?? 0;
        seen.usd += source.costUsd ?? 0;
        sources.set(key, seen);
      }
    }
  }

  const telemetryLines = withTelemetry === 0
    ? ["*No run in this matrix carries telemetry — it was captured under an earlier capture identity, and it cannot be added to a finished run.*"]
    : [
      "### Requests by issuing subsystem, from the runtime's own telemetry",
      "",
      ...table(
        ["arm", "query_source", "requests", "input", "output", "cache read", "cache write", "estimated"],
        [...sources.values()]
          .sort((left, right) => left.arm.localeCompare(right.arm) || right.usd - left.usd)
          .map((row) => [
            armName(row.arm), `\`${row.querySource}\``, count(row.requests),
            count(row.input), count(row.output), count(row.cacheRead), count(row.cacheWrite),
            `$${row.usd.toFixed(4)}`,
          ]),
        { numeric: [2, 3, 4, 5, 6, 7] }
      ),
      "",
      disagreeing
        ? `**${disagreeing} of ${withTelemetry} run(s) disagree with the message stream.** Two independent readers of the same requests should not differ; one of them is wrong, and nothing above should be quoted until it is settled.`
        : `All ${withTelemetry} run(s) agree with the message stream request for request — the same figures arrived by a separate emitter, transport and serialisation, so they are corroborated rather than merely self-consistent.`,
    ];
  return section("Agents", [
    ...table(["arm", "kind", "agents", "passes", "tool calls", "output tokens"], rows, { numeric: [2, 3, 4, 5] }),
    "",
    `**${delegated} sub-agent${delegated === 1 ? "" : "s"} across ${scorecard.scored.length} run${scorecard.scored.length === 1 ? "" : "s"}**, ` +
      `from ${count(spawnCalls)} Agent tool call${spawnCalls === 1 ? "" : "s"}.`,
    "",
    delegated
      ? "Sub-agent tokens are inside the per-model totals and outside the main-loop figure, so the difference between those two is the delegated spend."
      : granted
        ? "Nothing delegated, though the Agent tool was available — so this is a fact about what the agent chose, not about what it could do."
        : "Nothing could delegate: the Agent tool is not granted by this condition and the built-in general-purpose agent is disabled. The zero is enforced, not observed behaviour.",
    "",
    ...telemetryLines,
  ]);
}

/**
 * What each arm opened, against what its document had already named and anchored.
 *
 * The reader this replaces took `input.file_path ?? input.command`; `command` is a
 * Bash field, Bash is not granted, and so every Grep and Glob contributed nothing
 * to the one column that shows an arm re-deriving what it was handed.
 */
export function opened(scorecard, documentFiles) {
  const rows = [];
  for (const [arm, entries] of byArm(scorecard.scored)) {
    const files = new Set();
    let searches = 0;
    for (const { run } of entries) {
      for (const tool of run.tools) {
        if (tool.targetKind === "file" && tool.target) files.add(tool.target);
        if (tool.targetKind === "pattern") searches += 1;
      }
    }
    const alreadyNamed = documentFiles ? [...files].filter((file) => documentFiles.has(file)).length : null;
    rows.push([
      armName(arm), entries.length,
      count(Math.round(sum(entries, (entry) => entry.run.tools.length) / entries.length)),
      count(files.size), count(searches),
      documentFiles ? count(alreadyNamed) : absent,
    ]);
  }
  if (!rows.length) return unavailable("What each arm opened", "No run survived reconciliation.");
  return section("What each arm opened", [
    ...table(
      ["arm", "runs", "tool calls/run", "distinct files opened", "searches", "already named by the document"],
      rows, { numeric: [1, 2, 3, 4, 5] }
    ),
    "",
    documentFiles
      ? "A file the document had already named and anchored, opened anyway, is the model failing to be believed rather than failing to be complete. Shrinking the document does not touch those reads."
      : "*The last column is blank: no document is handed to any arm in this matrix.*",
  ]);
}
