/**
 * What a run did, folded out of the message stream it produced.
 *
 * A pure function over an array of messages, so it is testable against a recorded
 * stream and costs nothing to re-derive. That is the whole reason it is separate
 * from the module that runs the query: every measurement below can be corrected,
 * and every correction re-tested, without paying for another cell.
 *
 * It replaces reading Claude Code's transcript files off disk. Those are the
 * agent's, not ours: they age out — all twelve protocol-v0 runs on this machine
 * now have none — and matching them back to a cell meant comparing timestamps.
 * The stream carries `parent_tool_use_id` on every message, so attribution is a
 * field rather than an inference.
 *
 * One API request appears twice: `message_start` opens it with an id, a model and
 * a placeholder usage, `message_delta` closes it with the real one. They are
 * paired by arrival within an agent rather than by id, because the delta does not
 * carry one — and per agent rather than globally, so interleaved sub-agents do not
 * close each other's passes.
 */

const MAIN = "main";
const agentKeyOf = (message) => message.parent_tool_use_id ?? MAIN;

/**
 * What a tool call was aimed at, read per tool.
 *
 * The previous reader took `input.file_path ?? input.command`. `command` is a Bash
 * field, Bash is not in the toolset, and so every Grep and Glob contributed
 * nothing at all to the one column that shows an arm re-deriving what its document
 * had already told it. Each tool states its own target here instead.
 */
export function targetOf(name, input = {}) {
  if (name === "Read") return { kind: "file", target: input.file_path ?? null };
  if (name === "Grep") return { kind: "pattern", target: input.pattern ?? null };
  if (name === "Glob") return { kind: "pattern", target: input.pattern ?? null };
  return { kind: "none", target: null };
}

/** Absolute arena paths are an accident of where the run happened. */
export const repositoryRelative = (path, arena) =>
  typeof path === "string" && arena && path.startsWith(arena)
    ? path.slice(arena.length).replace(/^\/+/, "")
    : path;

const usageOfPass = (usage = {}) => ({
  inputTokens: usage.input_tokens ?? 0,
  cacheReadTokens: usage.cache_read_input_tokens ?? 0,
  cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
  cacheWrite5m: usage.cache_creation?.ephemeral_5m_input_tokens ?? 0,
  cacheWrite1h: usage.cache_creation?.ephemeral_1h_input_tokens ?? 0,
  outputTokens: usage.output_tokens ?? 0,
  thinkingTokens: usage.output_tokens_details?.thinking_tokens ?? 0,
});

function foldPasses(messages) {
  const open = new Map();
  const passes = [];
  for (const message of messages) {
    if (message.type !== "stream_event") continue;
    const key = agentKeyOf(message);
    if (message.event?.type === "message_start") {
      open.set(key, {
        index: passes.length,
        agentKey: key,
        messageId: message.event.message?.id ?? null,
        model: message.event.message?.model ?? null,
        ttftMs: message.ttft_ms ?? null,
        ...usageOfPass(message.event.message?.usage),
        stopReason: null,
      });
      continue;
    }
    if (message.event?.type !== "message_delta") continue;
    const pass = open.get(key);
    if (!pass) continue;
    open.delete(key);
    /* Input and cache are fixed when the request is made; only output grows, so
       the delta is authoritative for output and the start for everything else. */
    const final = usageOfPass(message.event.usage);
    passes.push({
      ...pass,
      index: passes.length,
      outputTokens: final.outputTokens,
      thinkingTokens: final.thinkingTokens || pass.thinkingTokens,
      stopReason: message.event.delta?.stop_reason ?? null,
    });
  }
  /* A pass still open never received its delta — the turn errored or was aborted
     mid-response. Kept, with its placeholder output flagged, rather than dropped:
     a request that was made and billed should not vanish from the accounting. */
  for (const pass of open.values()) {
    passes.push({ ...pass, index: passes.length, stopReason: "unfinished", outputUnmeasured: true });
  }
  return passes;
}

function foldTools(messages, arena) {
  const calls = [];
  const byToolUseId = new Map();
  for (const message of messages) {
    for (const block of message.message?.content ?? []) {
      if (block.type === "tool_use") {
        const { kind, target } = targetOf(block.name, block.input);
        const call = {
          index: calls.length,
          agentKey: agentKeyOf(message),
          name: block.name,
          toolUseId: block.id ?? null,
          targetKind: kind,
          target: repositoryRelative(target, arena),
          resultBytes: 0,
          isError: false,
        };
        calls.push(call);
        if (block.id) byToolUseId.set(block.id, call);
      }
      if (block.type === "tool_result") {
        const call = byToolUseId.get(block.tool_use_id);
        if (!call) continue;
        const body = typeof block.content === "string" ? block.content : JSON.stringify(block.content ?? "");
        call.resultBytes = body.length;
        call.isError = block.is_error === true;
      }
    }
  }
  return calls;
}

/**
 * One row per agent, main first.
 *
 * Delegation is impossible under the current condition — `Agent` is not granted —
 * so this is a table of one on every real run today. It is built anyway, and
 * tested against a stream that does delegate, because the alternative is a column
 * that reads zero for a reason nobody can check.
 */
function foldAgents(passes, tools, messages) {
  const spawns = new Map();
  for (const message of messages) {
    for (const block of message.message?.content ?? []) {
      /* Renamed from Task to Agent in Claude Code 2.1.63; system/init and
         permission_denials still say Task, so both are matched. */
      if (block.type === "tool_use" && (block.name === "Agent" || block.name === "Task")) {
        spawns.set(block.id, {
          agentType: block.input?.subagent_type ?? null,
          description: block.input?.description ?? null,
          parentKey: agentKeyOf(message),
        });
      }
    }
  }
  const keys = [MAIN, ...new Set([...passes, ...tools].map((row) => row.agentKey).filter((key) => key !== MAIN))];
  return keys.map((key) => {
    const own = passes.filter((pass) => pass.agentKey === key);
    const spawn = spawns.get(key);
    return {
      agentKey: key,
      kind: key === MAIN ? "main" : "subagent",
      agentType: spawn?.agentType ?? null,
      description: spawn?.description ?? null,
      parentKey: spawn?.parentKey ?? null,
      passes: own.length,
      toolCalls: tools.filter((call) => call.agentKey === key).length,
      inputTokens: own.reduce((total, pass) => total + pass.inputTokens, 0),
      cacheReadTokens: own.reduce((total, pass) => total + pass.cacheReadTokens, 0),
      cacheWriteTokens: own.reduce((total, pass) => total + pass.cacheWriteTokens, 0),
      outputTokens: own.reduce((total, pass) => total + pass.outputTokens, 0),
      thinkingTokens: own.reduce((total, pass) => total + pass.thinkingTokens, 0),
    };
  });
}

/** Everything the agent said in its own voice — its answer, not a delegate's summary. */
const proseOf = (messages) =>
  messages
    .filter((message) => message.type === "assistant" && !message.parent_tool_use_id)
    .flatMap((message) => (message.message?.content ?? []).filter((block) => block.type === "text"))
    .map((block) => block.text)
    .filter((text) => text.trim())
    .join("\n\n") || null;

export function observe(messages, { arena } = {}) {
  const init = messages.find((message) => message.type === "system" && message.subtype === "init") ?? null;
  const result = messages.find((message) => message.type === "result") ?? null;
  const passes = foldPasses(messages);
  const tools = foldTools(messages, arena);
  return {
    init,
    result,
    passes,
    tools,
    agents: foldAgents(passes, tools, messages),
    prose: proseOf(messages),
    rateLimit: messages.findLast((message) => message.type === "rate_limit_event")?.rate_limit_info ?? null,
  };
}
