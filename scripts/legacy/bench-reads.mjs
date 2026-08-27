/**
 * What each arm actually opened, read back from Claude Code's own transcripts.
 *
 * The scores say where an arm ended up. They say nothing about how it got
 * there, and that turned out to be where the story was: 25 of the 26 files the
 * treatment arm opened were ones the document had already named with a line
 * range. It was re-deriving what it had been handed. No score could show that,
 * because both arms answered correctly — one just paid twice.
 *
 * So this is the instrument for the trust work. If a document that states what
 * it has verified does not move the "already named" column down, the claims are
 * not specific enough, and no amount of shrinking the document will help.
 *
 * Costs nothing to collect: the transcripts are already on disk from the runs
 * that were already paid for.
 */
import { dirname } from "node:path";
import { buildFeatures } from "../build-model.mjs";
import { allEvents, mainEvents } from "./bench-transcript.mjs";
import { armName } from "../bench/arms.mjs";

const SOURCE_PATH = /(?:apps|packages|internal-packages)\/[\w./$-]+\.tsx?/g;

/**
 * Everything the agent said, in order.
 *
 * Claude Code's `result` is the last assistant message, which is not the same
 * as the answer. An agent that answers, waits for a delegated subagent, and
 * then adds a line of corroboration leaves `result` holding only that line —
 * the FILES block is two messages back and silently lost. Two runs were scored
 * as having produced no answer at all before this was noticed; both had
 * answered.
 */
export function assistantText(sessionId) {
  /* The agent's own session only. A delegated sub-agent reports to the agent,
     not to us, and folding its wording into the answer would score a summary
     the agent never chose to repeat. */
  const events = mainEvents(sessionId);
  if (!events) return null;

  const said = [];
  for (const event of events) {
    if (event.type !== "assistant" || !Array.isArray(event.message?.content)) continue;
    for (const block of event.message.content) {
      if (block.type === "text" && block.text.trim()) said.push(block.text);
    }
  }
  return said.length ? said.join("\n\n") : null;
}

/** Every source path the model declares, so an opened file can be told from a re-opened one. */
function declaredFiles(runs) {
  const withDocument = runs.find((r) => r.modelDocument?.path);
  if (!withDocument) return null;
  const featureDir = dirname(withDocument.modelDocument.path);
  const applicationDir = dirname(featureDir);

  const files = new Set();
  for (const { dir, feature } of buildFeatures(applicationDir)) {
    if (dir !== featureDir) continue;
    for (const section of Object.values(feature)) {
      if (!Array.isArray(section)) continue;
      for (const item of section) if (item?.file) files.add(item.file);
    }
  }
  return files;
}

/**
 * One run's tool activity and how long it took. Returns null when the
 * transcript is gone — sessions are Claude Code's, not ours, and a report that
 * crashed because one had been cleaned up would be worse than one that says so.
 *
 * The elapsed time comes from here rather than from `duration_ms`, which is the
 * third summary field found to describe the last iteration instead of the run:
 * one control run reported 16 seconds for work its transcript spans 172 seconds
 * of, and 304 seconds of API time. A run that delegates to sub-agents is the
 * case that breaks it.
 *
 * Delegated work counts. It was invisible here until the per-pass reader found
 * the tokens missing: a sub-agent's searching is searching the run paid for,
 * and leaving it out flattered every run that handed its hardest reading to
 * someone else.
 */
export function readsOf(run) {
  const events = allEvents(run.raw?.session_id);
  if (!events) return null;

  const reads = { calls: 0, resultBytes: 0, paths: [], ms: null };
  const times = [];
  for (const event of events) {
    if (event.timestamp) times.push(Date.parse(event.timestamp));
    const content = event.message?.content;
    if (!Array.isArray(content)) continue;
    for (const block of content) {
      if (block.type === "tool_use") {
        reads.calls++;
        const text = block.input?.file_path ?? block.input?.command ?? "";
        reads.paths.push(...String(text).match(SOURCE_PATH) ?? []);
      }
      if (block.type === "tool_result") {
        const body = typeof block.content === "string" ? block.content : JSON.stringify(block.content ?? "");
        reads.resultBytes += body.length;
      }
    }
  }
  if (times.length) reads.ms = Math.max(...times) - Math.min(...times);
  return reads;
}

function summarise(runs, declared) {
  const arms = {};
  for (const run of runs) {
    const reads = readsOf(run);
    if (!reads) continue;
    const arm = (arms[run.arm] ??= { runs: 0, calls: 0, resultBytes: 0, named: 0, unnamed: 0 });
    arm.runs++;
    arm.calls += reads.calls;
    arm.resultBytes += reads.resultBytes;
    for (const path of reads.paths) {
      if (declared?.has(path)) arm.named++;
      else arm.unnamed++;
    }
  }
  return arms;
}

/** Returns the section as markdown lines. */
export function renderReads(runs) {
  const head = ["## What each arm opened", ""];
  const declared = declaredFiles(runs);
  const arms = summarise(runs, declared);
  if (!Object.keys(arms).length) {
    return [...head, "No transcripts found for these runs, so there is nothing to report here.", ""];
  }

  const rows = Object.entries(arms).map(([arm, a]) => {
    const perRun = (n) => Math.round(n / a.runs).toLocaleString();
    const named = declared ? `${a.named} / ${a.named + a.unnamed}` : "—";
    return `| ${armName(arm)} | ${a.runs} | ${perRun(a.calls)} | ${perRun(a.resultBytes / 4)} | ${named} |`;
  });

  return [
    ...head,
    "Read from the transcripts the runs already produced. The last column is the " +
      "one to watch: a file the model had already named and anchored that the arm " +
      "opened anyway. Those reads are the model failing to be believed rather " +
      "than failing to be complete, and shrinking the document does not touch " +
      "them.",
    "",
    "| arm | runs | tool calls per run | tokens returned per run | opened though already named |",
    "|---|---:|---:|---:|---:|",
    ...rows,
    "",
  ];
}
