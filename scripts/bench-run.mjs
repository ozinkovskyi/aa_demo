#!/usr/bin/env node
/**
 * Run one cell of the benchmark: one task, one arm, one model, one repetition.
 *
 * The question being measured is whether a Feature Model helps an agent find
 * where a change belongs. So the two arms differ in exactly one thing — the
 * treatment arm is handed the model document — and everything else is held
 * still: same task text, same tools, same repository state, a fresh session
 * each time.
 *
 * Nothing is graded here. This writes down what happened; bench-report.mjs
 * decides what it is worth. Keeping those apart means a scoring rule can be
 * changed and every past run rescored without paying for it again.
 *
 * Usage:
 *   node scripts/bench-run.mjs <task file> <arm> <opus|sonnet> <repetition>
 *
 * Run it with no arguments to see which arms are runnable; bench-arms.mjs is
 * the list, and a retired arm is not on it.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { RUNNABLE_ARMS } from "./bench-arms.mjs";
import { buildPrompt, promptSha256 } from "./bench-brief.mjs";
import { assistantText, readsOf } from "./bench-reads.mjs";
import { readDocument } from "./bench-document.mjs";
import { usageOf } from "./bench-usage.mjs";

const CLONE = process.env.BENCH_REPO ?? join(homedir(), "dev/bench/trigger.dev");
const ARENA = process.env.BENCH_ARENA ?? join(homedir(), "dev/bench/trigger.dev-arena");

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();

/**
 * A worktree the agent may freely dirty. Both arms are barred from editing,
 * but they can run shell commands, and a benchmark that quietly mutates the
 * repository it is measuring would poison every later run.
 */
function prepareArena(commit) {
  if (!existsSync(ARENA)) git("-C", CLONE, "worktree", "add", "--detach", ARENA, commit);
  git("-C", ARENA, "checkout", "--detach", commit);
  git("-C", ARENA, "reset", "--hard", commit);
  git("-C", ARENA, "clean", "-fdq");
}

/**
 * The operator's own instructions, kept out of the measurement.
 *
 * Claude Code loads `~/.claude/CLAUDE.md` into the first user message of every
 * session, and for ten paid runs it loaded 2,401 bytes of this machine's owner
 * telling the agent to "use subagents liberally … offload research, exploration
 * and parallel analysis to subagents". The report printed, under a table of
 * delegations, that each one was "a decision the agent made on its own —
 * nothing in either prompt asks for it". Something in the prompt did, and it
 * belonged to neither the benchmark nor the repository under test.
 *
 * It fell equally on every arm, so it did not bias one against another. What it
 * did was make the instrument carry a person's configuration, which anyone
 * reproducing this from the repository alone would not have. Excluding the whole
 * user scope rather than the one file: the rule is that nothing personal to
 * whoever runs the sweep reaches the agent, and a second file dropped into
 * `~/.claude/rules/` would otherwise reopen this silently.
 *
 * Measured, not assumed: with these two excluded the first user message loses
 * exactly those 2,401 bytes, the system prompt is byte-identical at 29,402, and
 * the same nine tools are offered. `CLAUDE_CODE_DISABLE_AUTO_MEMORY` was tried
 * and rejected — it removes a further 13 KB of system prompt, which is a second
 * change, and no run ever wrote a memory for the arena to inherit.
 */
const OPERATOR_INSTRUCTIONS = [
  join(homedir(), ".claude", "CLAUDE.md"),
  join(homedir(), ".claude", "rules", "**"),
];

/**
 * `traceDir` turns on Claude Code's raw body dump for this child process only:
 * every API request and response it makes is written there as JSON, system
 * prompt, tool definitions, cache breakpoints and all. It costs nothing — no
 * extra tokens, no collector, no exporter — and it is the only record of what
 * the context window actually held on each pass, which the transcript does not
 * keep. Verified not to disturb stdout, which is where this run's JSON comes
 * back on.
 */
function askClaude(prompt, model, traceDir) {
  const output = execFileSync(
    "claude",
    [
      "-p", prompt,
      "--output-format", "json",
      "--model", model,
      // The arms answer; they do not edit. Bash stays available on purpose:
      // searching a repository from the shell is how the control arm would
      // normally work, and taking it away would be putting a thumb on the scale.
      "--disallowedTools", "Edit Write NotebookEdit",
      "--permission-mode", "bypassPermissions",
      "--strict-mcp-config", "--mcp-config", '{"mcpServers":{}}',
      "--settings", JSON.stringify({ claudeMdExcludes: OPERATOR_INSTRUCTIONS }),
    ],
    {
      cwd: ARENA,
      encoding: "utf8",
      maxBuffer: 1 << 28,
      env: traceDir ? { ...process.env, OTEL_LOG_RAW_API_BODIES: `file:${traceDir}` } : process.env,
    }
  );
  return JSON.parse(output);
}

const [taskFile, arm, model, repetition] = process.argv.slice(2);
if (!taskFile || !RUNNABLE_ARMS.includes(arm) || !model || !repetition) {
  console.error(
    `usage: node scripts/bench-run.mjs <task file> <${RUNNABLE_ARMS.join("|")}> <opus|sonnet> <repetition>`
  );
  process.exit(2);
}

const task = JSON.parse(readFileSync(taskFile, "utf8"));
/* Tasks live at <project>/<feature>/<task>.json, so the project directory is
   two levels up and results land beside them. A second application is then a
   second folder and needs no change here. */
const results = join(dirname(dirname(taskFile)), "results");
prepareArena(task.commit);

const document = readDocument(dirname(dirname(taskFile)), task, arm);
const cell = `${task.id}--${arm}--${model}--${repetition}`;
/* Absolute, because the child runs with the arena as its working directory and
   Claude Code resolves this path against that. A relative one wrote the dumps
   into the worktree being measured, where the next cell's `git clean` deleted
   them — and where they read, correctly, as the run having dirtied the arena. */
const traceDir = process.env.BENCH_TRACE === "1" ? resolve(results, "traces", cell) : null;
const prompt = buildPrompt(task, document);
const startedAt = new Date().toISOString();
const response = askClaude(prompt, model, traceDir);
const dirtyAfter = git("-C", ARENA, "status", "--porcelain");

const usage = usageOf(response);
const reads = readsOf({ raw: response });
const result = {
  task: task.id,
  arm,
  model,
  repetition: Number(repetition),
  commit: task.commit,
  startedAt,
  /* What this run was told, so a later sweep can tell whether the brief has
     changed since. Any edit to the task, the document or the wording around
     it lands here, and the cells run under the old wording stop counting as
     run. Without it an edit to the prompt is invisible, which is the same
     failure the document sha was added to catch, one level up. */
  promptSha256: promptSha256(prompt),
  // null for the control arm, which is handed no document at all.
  modelDocument: document && { path: document.path, bytes: document.bytes, sha256: document.sha256 },
  // Recorded rather than asserted: a run that changed the tree is still
  // evidence, and hiding it would be the one failure that invalidates a sweep.
  arenaCleanAfter: dirtyAfter === "",
  // Null unless the run was traced. Recorded so a later reading of the bodies
  // can find them without guessing, and so an untraced run says so plainly.
  traceDir,
  /* Not `response.result`: that is only the agent's last message, and an agent
     that adds a word after its answer leaves the FILES block out of it. The
     transcript holds everything it said; `result` is the fallback. */
  answer: assistantText(response.session_id) ?? response.result ?? null,
  failed: response.is_error === true || response.subtype !== "success",
  cost: {
    /* Counted from the transcript, not from `num_turns`, which reported 1 for
       runs that made 25 tool calls. This is the honest measure of how much
       looking around an arm had to do. */
    toolCalls: reads?.calls ?? null,
    cacheWriteTokens: usage.cacheWrite,
    cacheReadTokens: usage.cacheRead,
    outputTokens: usage.output,
    totalTokens: usage.tokens,
    usd: usage.usd,
    // Transcript span, not `duration_ms`: see readsOf. The reported field is
    // kept as a fallback for a run whose transcript has been cleaned up.
    ms: reads?.ms ?? response.duration_ms,
  },
  raw: response,
};

mkdirSync(results, { recursive: true });
const path = join(results, `${cell}.json`);
writeFileSync(path, JSON.stringify(result, null, 2));

console.log(
  `${path}\n  ${result.failed ? "FAILED" : "ok"} · ${result.cost.toolCalls} tool calls · ` +
    `${result.cost.totalTokens.toLocaleString()} tokens · ` +
    `$${result.cost.usd?.toFixed(3)} · ${(result.cost.ms / 1000).toFixed(0)}s` +
    (result.arenaCleanAfter ? "" : "\n  WARNING: the arena was left dirty")
);
