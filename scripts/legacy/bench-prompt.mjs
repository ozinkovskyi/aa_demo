/**
 * What the context window actually held on each pass.
 *
 * The transcript says what a request cost. It does not say what was in it, and
 * the report has been asserting an answer for weeks: that the treatment arm
 * "carries the document's weight on every turn". Claude Code will write out the
 * exact body of every request it sends — system prompt, tool definitions, the
 * whole conversation, and where the cache breakpoints fall — for the price of
 * one environment variable and no tokens at all. This reads those bodies back.
 *
 * The point is not the document's size. It is sent once and cached; what it
 * costs is its share of a prefix that is re-read on every pass, against the
 * conversation that grows on top of it. Those are different quantities, and
 * only one of them can be reduced by making the document shorter.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { armName } from "../bench/arms.mjs";

/** Claude Code's own rough conversion, used here for the same reason: comparability. */
const asTokens = (bytes) => Math.round(bytes / 4);
const bytesOf = (value) => (value === undefined ? 0 : JSON.stringify(value).length);

/**
 * Requests in the order they were sent. Claude Code names a response file after
 * the request id it got back but a request file after nothing at all, so order
 * on disk is what pairs them — and order is all this needs, since the usage
 * figures come from the transcript rather than from here.
 */
function requestsIn(traceDir) {
  if (!traceDir || !existsSync(traceDir)) return null;
  return readdirSync(traceDir)
    .filter((file) => file.endsWith(".request.json"))
    .map((file) => ({ file, at: statSync(join(traceDir, file)).mtimeMs }))
    .sort((a, b) => a.at - b.at)
    .map(({ file }) => JSON.parse(readFileSync(join(traceDir, file), "utf8")));
}

/** Enough of a text to recognise it again inside a request body. */
const marker = (text) => text.trim().slice(0, 120);

const carries = (request, needle) =>
  (request.messages ?? []).some((message) =>
    (Array.isArray(message.content) ? message.content : []).some(
      (block) => typeof block.text === "string" && block.text.includes(needle)
    )
  );

/**
 * One row per request the agent handed the task made.
 *
 * Two kinds of request are deliberately left out. The small model's side calls
 * carry none of the conversation. A sub-agent's requests carry a different
 * conversation entirely — its own, starting from nothing, without the task and
 * without the document — and averaging them in would report a document as
 * present in requests that never held one. What the sub-agents spent is a
 * question for bench-agents.mjs; this is about what the agent itself was
 * working from.
 */
export function shapeOf(run, statement) {
  const requests = requestsIn(run.traceDir);
  if (!requests || !statement) return null;

  const document = run.modelDocument && existsSync(run.modelDocument.path)
    ? readFileSync(run.modelDocument.path, "utf8")
    : null;
  const taskMarker = marker(statement);
  const documentMarker = document && marker(document);

  return requests
    .filter((request) => request.messages?.length && carries(request, taskMarker))
    .map((request) => ({
      model: request.model,
      system: bytesOf(request.system),
      tools: bytesOf(request.tools),
      conversation: bytesOf(request.messages),
      // Checked rather than assumed present: a request that does not hold the
      // document must not be counted as carrying its weight.
      document: documentMarker && carries(request, documentMarker) ? document.length : 0,
      // Everything before the last breakpoint is re-read from cache next pass;
      // everything after it is what the next pass has to pay to write.
      cachedBlocks: (request.system ?? []).filter((block) => block.cache_control).length,
    }));
}

/** Per arm, what a request was made of and how that changed as the run went on. */
function summarise(runs, tasks) {
  const arms = {};
  for (const run of runs) {
    const shape = shapeOf(run, tasks.get(run.task)?.statement);
    if (!shape?.length) continue;

    const arm = (arms[run.arm] ??= {
      runs: 0, requests: 0, system: 0, tools: 0, document: 0,
      firstConversation: 0, lastConversation: 0, conversation: 0,
    });
    arm.runs++;
    arm.requests += shape.length;
    arm.system += shape.reduce((sum, request) => sum + request.system, 0);
    arm.tools += shape.reduce((sum, request) => sum + request.tools, 0);
    arm.conversation += shape.reduce((sum, request) => sum + request.conversation, 0);
    arm.document += shape.reduce((sum, request) => sum + request.document, 0);
    arm.firstConversation += shape[0].conversation;
    arm.lastConversation += shape.at(-1).conversation;
  }
  return arms;
}

/** Returns the section as markdown lines. */
export function renderPrompts(runs, tasks) {
  const head = ["## What was in the context window", ""];
  const arms = summarise(runs, tasks);
  if (!Object.keys(arms).length) {
    return [
      ...head,
      "These runs have no raw API trace, so there is no record of the complete " +
        "request bodies. New runs deliberately do not capture them because they " +
        "can contain prompts, source text and credentials.",
      "",
    ];
  }

  const rows = Object.entries(arms).map(([name, arm]) => {
    const perRequest = (bytes) => asTokens(bytes / arm.requests).toLocaleString();
    const sent = arm.system + arm.tools + arm.conversation;
    return `| ${armName(name)} | ${arm.requests} | ${perRequest(arm.system)} | ` +
      `${perRequest(arm.tools)} | ${perRequest(arm.conversation)} | ` +
      `${asTokens(arm.firstConversation / arm.runs).toLocaleString()} → ` +
      `${asTokens(arm.lastConversation / arm.runs).toLocaleString()} | ` +
      `${arm.document ? `${Math.round((100 * arm.document) / sent)}%` : "—"} |`;
  });

  return [
    ...head,
    "Read from the request bodies themselves, not inferred. Only the requests " +
      "the agent made itself are counted — a sub-agent works from its own " +
      "conversation, which holds neither the task nor the document. Every figure " +
      "is per request and in tokens estimated at four bytes each, so they are " +
      "comparable with each other rather than exact.",
    "",
    "| arm | requests | system prompt | tool definitions | conversation | conversation: first → last | document's share of everything sent |",
    "|---|---:|---:|---:|---:|---:|---:|",
    ...rows,
    "",
    "The conversation column is the one that moves. It starts as the task — plus " +
      "the document, for the arm that gets one — and grows with every tool result " +
      "the agent reads back. The document is a fixed cost paid on every pass; the " +
      "reading an agent does is a cost it chooses, pass after pass, and it is the " +
      "larger of the two by the end of any run that searches.",
    "",
  ];
}
