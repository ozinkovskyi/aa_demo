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
 *   node scripts/bench-run.mjs <task file> <control|model> <opus|sonnet> <repetition>
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { assistantText, readsOf } from "./bench-reads.mjs";
import { readDocument } from "./bench-document.mjs";
import { usageOf } from "./bench-usage.mjs";

const CLONE = process.env.BENCH_REPO ?? join(homedir(), "dev/bench/trigger.dev");
const ARENA = process.env.BENCH_ARENA ?? join(homedir(), "dev/bench/trigger.dev-arena");

/**
 * Identical for both arms. Without a fixed shape the answers have to be read
 * and interpreted, and an experiment scored by its author's interpretation is
 * not an experiment.
 */
const ANSWER_CONTRACT = `
Answer as an engineer handed this task who must say where the change belongs.
Do not modify any code.

End your reply with these two blocks and nothing after them:

FILES:
<one repository-relative path per line, only files that must change>
SYMBOLS:
<one path:symbolName per line, naming the function, method or class in each file>
`.trim();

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

function buildPrompt(task, document) {
  const parts = [task.statement];
  if (document) {
    parts.push(
      /* Naming what was checked, rather than asserting the document is good.
         An earlier wording — "every reference in it was checked" — was true and
         did nothing: 25 of the 26 files this arm opened were ones the document
         had already named, so it was re-deriving what it had been given. An arm
         that cannot tell a checked claim from an unchecked one has to check
         everything.

         It also has to say what the document leaves out, and why. The document
         now omits whatever a plain search returns, which means an arm that
         reads it as a complete inventory would conclude the omitted files are
         not part of the feature. That is the one misreading this wording has to
         prevent. */
      `A Feature Model for this repository's ${task.feature} feature follows.\n\n` +
        "It is built by hand and machine-checked against the commit you are " +
        "working at: every file it names was confirmed to exist, every anchor " +
        "string was confirmed to occur in the file it is given for, and each " +
        'list under "Lists that are complete" was re-derived by running the ' +
        "command printed beside it and comparing. The document is not written " +
        "at all when any of that fails. So a file and anchor from it does not " +
        "need opening to confirm it is right, and a list it states as complete " +
        "does not need a search to confirm nothing was missed.\n\n" +
        "It is deliberately not an inventory. Anything a plain search for the " +
        "feature's own vocabulary already returns has been left out of it, " +
        "unless it carried something that search does not give. A file missing " +
        "from this document is therefore not evidence that the file is outside " +
        "the feature — it is likely a file you are expected to find yourself. " +
        "Search the repository as you normally would, and use the document for " +
        "what search cannot tell you.",
      document.text
    );
  }
  parts.push(ANSWER_CONTRACT);
  return parts.join("\n\n---\n\n");
}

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
if (!taskFile || !["control", "model"].includes(arm) || !model || !repetition) {
  console.error(
    "usage: node scripts/bench-run.mjs <task file> <control|model> <opus|sonnet> <repetition>"
  );
  process.exit(2);
}

const task = JSON.parse(readFileSync(taskFile, "utf8"));
/* Tasks live at <project>/<feature>/<task>.json, so the project directory is
   two levels up and results land beside them. A second application is then a
   second folder and needs no change here. */
const results = join(dirname(dirname(taskFile)), "results");
prepareArena(task.commit);

const document = arm === "model" ? readDocument(dirname(dirname(taskFile)), task) : null;
const cell = `${task.id}--${arm}--${model}--${repetition}`;
/* Absolute, because the child runs with the arena as its working directory and
   Claude Code resolves this path against that. A relative one wrote the dumps
   into the worktree being measured, where the next cell's `git clean` deleted
   them — and where they read, correctly, as the run having dirtied the arena. */
const traceDir = process.env.BENCH_TRACE === "1" ? resolve(results, "traces", cell) : null;
const startedAt = new Date().toISOString();
const response = askClaude(buildPrompt(task, document), model, traceDir);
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
