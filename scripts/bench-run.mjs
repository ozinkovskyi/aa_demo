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
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { assistantText } from "./bench-reads.mjs";

const CLONE = process.env.BENCH_REPO ?? join(homedir(), "dev/bench/trigger.dev");
const ARENA = process.env.BENCH_ARENA ?? join(homedir(), "dev/bench/trigger.dev-arena");
/* One rendered document per feature, named by the task's own `feature` field,
   so the arm is handed the feature being changed and not every other one the
   application has modelled. */
const MODEL_DIR = "models/trigger-dev";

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

/**
 * What the treatment arm is handed, and enough to tell one rendering of it from
 * another. The document is regenerated whenever the model or the renderer
 * changes, and two runs against different renderings are not comparable — a
 * recorded answer that does not say which document produced it invites exactly
 * that comparison.
 */
function modelDocument(task) {
  const path = join(MODEL_DIR, task.feature, "README.md");
  const text = readFileSync(path, "utf8");
  return {
    path,
    text,
    bytes: text.length,
    sha256: createHash("sha256").update(text).digest("hex").slice(0, 12),
  };
}

function buildPrompt(task, document) {
  const parts = [task.statement];
  if (document) {
    parts.push(
      /* Naming what was checked, rather than asserting the document is good.
         The earlier wording — "every reference in it was checked" — was true
         and did nothing: 25 of the 26 files this arm opened were ones the
         document had already named with a line range, so it was re-deriving
         what it had been given. An arm that cannot tell a checked claim from
         an unchecked one has to check everything. */
      `A Feature Model for this repository's ${task.feature} feature follows.\n\n` +
        "It is built by hand, and it is machine-checked against the commit you " +
        "are working at: every path and line range in it was confirmed to exist " +
        "and to contain the symbol it names, and each list under \"Lists that " +
        "are complete\" was re-derived by running the command printed beside it " +
        "and comparing. The document is not written at all when any of that " +
        "fails.\n\n" +
        "So a path and line range from this document does not need opening to " +
        "confirm it is right, and a list it states as complete does not need a " +
        "search to confirm nothing was missed. What it does not cover, it does " +
        "not claim — read the source for anything beyond it, and if " +
        "`git rev-parse --short HEAD` disagrees with the commit in its header, " +
        "disregard the document and work from the code.",
      document.text
    );
  }
  parts.push(ANSWER_CONTRACT);
  return parts.join("\n\n---\n\n");
}

function askClaude(prompt, model) {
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
    { cwd: ARENA, encoding: "utf8", maxBuffer: 1 << 28 }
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

const document = arm === "model" ? modelDocument(task) : null;
const startedAt = new Date().toISOString();
const response = askClaude(buildPrompt(task, document), model);
const dirtyAfter = git("-C", ARENA, "status", "--porcelain");

const usage = response.usage ?? {};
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
  /* Not `response.result`: that is only the agent's last message, and an agent
     that adds a word after its answer leaves the FILES block out of it. The
     transcript holds everything it said; `result` is the fallback. */
  answer: assistantText(response.session_id) ?? response.result ?? null,
  failed: response.is_error === true || response.subtype !== "success",
  cost: {
    turns: response.num_turns,
    // How much new material entered the context — the closest thing to
    // "how much of the repository did this agent have to read".
    contextTokens: usage.cache_creation_input_tokens ?? 0,
    outputTokens: usage.output_tokens ?? 0,
    usd: response.total_cost_usd,
    ms: response.duration_ms,
  },
  raw: response,
};

mkdirSync(results, { recursive: true });
const path = join(results, `${task.id}--${arm}--${model}--${repetition}.json`);
writeFileSync(path, JSON.stringify(result, null, 2));

console.log(
  `${path}\n  ${result.failed ? "FAILED" : "ok"} · ${result.cost.turns} turns · ` +
    `${result.cost.contextTokens.toLocaleString()} context tokens · ` +
    `$${result.cost.usd?.toFixed(3)} · ${(result.cost.ms / 1000).toFixed(0)}s` +
    (result.arenaCleanAfter ? "" : "\n  WARNING: the arena was left dirty")
);
