/**
 * Who inside a run spent the tokens.
 *
 * A run is not one agent. When it delegates, a second agent starts with its own
 * empty context, does its own searching, and bills its own requests — and until
 * the transcripts under `<session>/subagents/` were found, all of that was
 * invisible here. It is not a footnote: on the stored sweep the runs that
 * delegated spent roughly half their tokens inside the agent they delegated to,
 * and every one of those runs was in the same arm.
 *
 * So the question "which arm is cheaper" cannot be answered by a per-run total
 * alone. An arm that hands its hardest reading to a sub-agent looks frugal in
 * the parent's figures and is not.
 */
import { allEvents, delegatedAgents } from "./bench-transcript.mjs";
import { passesOf } from "./bench-passes.mjs";
import { sumTokens } from "./bench-reconcile.mjs";
import { armName } from "../bench/arms.mjs";

/** The agent the task was handed to, as opposed to the ones it spawned. */
const MAIN = "main agent";

/** One row per agent that ran inside this run, the main one first. */
export function agentsIn(run) {
  const passes = passesOf(run);
  if (!passes) return null;
  const meta = delegatedAgents(run.raw?.session_id);

  const agents = new Map();
  for (const pass of passes) {
    const id = pass.agentId ?? MAIN;
    const agent = agents.get(id) ?? {
      id,
      kind: id === MAIN ? MAIN : (meta[id]?.agentType ?? "sub-agent"),
      // What the parent asked it to do, in the parent's own words.
      asked: meta[id]?.description ?? null,
      model: pass.model,
      passes: 0, tokens: 0, output: 0, thinking: 0, toolCalls: 0,
    };
    agent.passes++;
    agent.tokens += sumTokens(pass);
    agent.output += pass.output;
    agent.thinking += pass.thinking;
    agents.set(id, agent);
  }

  for (const event of allEvents(run.raw?.session_id) ?? []) {
    const agent = agents.get(event.agentId ?? MAIN);
    if (!agent || !Array.isArray(event.message?.content)) continue;
    for (const block of event.message.content) if (block.type === "tool_use") agent.toolCalls++;
  }
  return [...agents.values()];
}

/** Per arm, what the main agent spent and what it handed on. */
function summarise(runs) {
  const arms = {};
  for (const run of runs) {
    const agents = agentsIn(run);
    if (!agents) continue;
    const arm = (arms[run.arm] ??= { runs: 0, delegating: 0, kinds: {}, spawned: [] });
    arm.runs++;
    if (agents.length > 1) arm.delegating++;

    for (const agent of agents) {
      const kind = (arm.kinds[agent.kind] ??= { agents: 0, passes: 0, tokens: 0, toolCalls: 0 });
      kind.agents++;
      kind.passes += agent.passes;
      kind.tokens += agent.tokens;
      kind.toolCalls += agent.toolCalls;
      if (agent.kind !== MAIN) {
        arm.spawned.push({ run: `${run.task} rep ${run.repetition}`, ...agent });
      }
    }
  }
  return arms;
}

/** Returns the section as markdown lines. */
export function renderAgents(runs) {
  const head = ["## Which agent spent it", ""];
  const arms = summarise(runs);
  if (!Object.keys(arms).length) {
    return [...head, "No transcripts found for these runs, so there is nothing to report here.", ""];
  }

  const rows = [];
  for (const [arm, summary] of Object.entries(arms)) {
    const armTokens = Object.values(summary.kinds).reduce((sum, kind) => sum + kind.tokens, 0);
    for (const [kind, counts] of Object.entries(summary.kinds)) {
      rows.push(
        `| ${armName(arm)} | ${kind} | ${counts.agents} | ${counts.passes} | ` +
          `${counts.toolCalls} | ${counts.tokens.toLocaleString()} | ` +
          `${Math.round((100 * counts.tokens) / armTokens)}% |`
      );
    }
  }

  const spawned = Object.entries(arms).flatMap(([arm, summary]) =>
    summary.spawned.map(
      (agent) =>
        `- **${armName(arm)}**, ${agent.run} → \`${agent.kind}\`: ${agent.asked ?? "no description recorded"} ` +
        `— ${agent.passes} passes, ${agent.toolCalls} tool calls, ${agent.tokens.toLocaleString()} tokens`
    )
  );

  return [
    ...head,
    "Every agent that ran, counted separately. A sub-agent is a second agent " +
      "with its own empty context: it re-reads the repository from nothing, and " +
      "its bill arrives under the same run. The share column is of that arm's " +
      "total, so it says how much of the work the arm did not do itself.",
    "",
    "| arm | agent | how many | passes | tool calls | tokens | share of arm |",
    "|---|---|---:|---:|---:|---:|---:|",
    ...rows,
    "",
    ...(spawned.length
      ? [
          `${spawned.length} delegation(s) happened. Neither the task nor the ` +
            "document asks for one, and the repository's own CLAUDE.md and " +
            "AGENTS.md do not mention sub-agents; the operator's user-scope " +
            "instructions, which Claude Code would otherwise load into every " +
            "session, are excluded by bench-run.mjs. Runs made before " +
            "2026-08-25 were not, and carried an instruction to delegate:",
          "",
          ...spawned,
          "",
        ]
      : ["No run delegated to a sub-agent.", ""]),
  ];
}
