import assert from "node:assert/strict";
import test from "node:test";
import { observe, repositoryRelative, targetOf } from "../scripts/bench/capture.mjs";

const ARENA = "/tmp/arena";

/** One API request, as the stream renders it: opened by a start, closed by a delta. */
const pass = ({ agent = null, id, model = "claude-sonnet-5", input = 0, cacheRead = 0, cacheWrite = 0, output, thinking = 0, stop = "end_turn" }) => [
  {
    type: "stream_event", parent_tool_use_id: agent, ttft_ms: 10,
    event: {
      type: "message_start",
      message: {
        id, model,
        usage: {
          input_tokens: input, cache_read_input_tokens: cacheRead,
          cache_creation_input_tokens: cacheWrite,
          cache_creation: { ephemeral_5m_input_tokens: cacheWrite, ephemeral_1h_input_tokens: 0 },
          output_tokens: 2,
        },
      },
    },
  },
  {
    type: "stream_event", parent_tool_use_id: agent,
    event: {
      type: "message_delta", delta: { stop_reason: stop },
      usage: {
        input_tokens: input, cache_read_input_tokens: cacheRead,
        cache_creation_input_tokens: cacheWrite,
        output_tokens: output, output_tokens_details: { thinking_tokens: thinking },
      },
    },
  },
];

const assistantWithTool = (agent, name, input, id) => ({
  type: "assistant", parent_tool_use_id: agent, request_id: `req_${id}`,
  message: { id: `msg_${id}`, content: [{ type: "tool_use", id, name, input }] },
});

const toolResult = (agent, id, body) => ({
  type: "user", parent_tool_use_id: agent,
  message: { content: [{ type: "tool_result", tool_use_id: id, content: body }] },
});

test("per-pass output reconciles to the billed total", () => {
  const messages = [
    ...pass({ id: "msg_a", input: 4, cacheWrite: 900, cacheRead: 0, output: 103, thinking: 12 }),
    ...pass({ id: "msg_b", input: 4, cacheWrite: 100, cacheRead: 900, output: 178 }),
  ];
  const { passes } = observe(messages, { arena: ARENA });
  assert.equal(passes.length, 2);
  /* The placeholder on message_start is 2; the delta carries the real figure.
     A reader that trusted the start would report 4 output tokens for 281. */
  assert.equal(passes.reduce((total, p) => total + p.outputTokens, 0), 281);
  assert.equal(passes.reduce((total, p) => total + p.cacheWriteTokens, 0), 1000);
  assert.equal(passes[0].thinkingTokens, 12);
  assert.equal(passes[0].cacheWrite5m, 900);
});

test("a pass with no delta is kept and flagged, not dropped", () => {
  const [start] = pass({ id: "msg_a", output: 0 });
  const { passes } = observe([start], { arena: ARENA });
  assert.equal(passes.length, 1);
  assert.equal(passes[0].stopReason, "unfinished");
  assert.equal(passes[0].outputUnmeasured, true);
});

test("sub-agent passes and tools attribute to the sub-agent, not the main loop", () => {
  const messages = [
    ...pass({ id: "msg_main1", output: 50 }),
    assistantWithTool(null, "Agent", { subagent_type: "explorer", description: "find the sites" }, "toolu_sub"),
    ...pass({ agent: "toolu_sub", id: "msg_sub1", output: 400, cacheRead: 5000 }),
    ...pass({ agent: "toolu_sub", id: "msg_sub2", output: 300 }),
    assistantWithTool("toolu_sub", "Read", { file_path: `${ARENA}/apps/webapp/deep.ts` }, "toolu_r1"),
    toolResult("toolu_sub", "toolu_r1", "x".repeat(120)),
    ...pass({ id: "msg_main2", output: 25 }),
  ];
  const { passes, agents, tools } = observe(messages, { arena: ARENA });

  /* Four requests, not five: the Agent spawn is an assistant message carrying a
     tool_use block, not an API request of its own. */
  assert.equal(passes.length, 4);
  assert.equal(agents.length, 2);

  const [main, sub] = agents;
  assert.equal(main.kind, "main");
  assert.equal(main.passes, 2);
  assert.equal(sub.kind, "subagent");
  assert.equal(sub.agentKey, "toolu_sub");
  assert.equal(sub.agentType, "explorer");
  assert.equal(sub.description, "find the sites");
  assert.equal(sub.passes, 2);
  assert.equal(sub.outputTokens, 700);
  assert.equal(sub.cacheReadTokens, 5000);
  assert.equal(sub.toolCalls, 1);

  /* Main must not absorb the sub-agent's spend — that is the undercount the
     result message's own `usage` field makes, and why modelUsage is the source
     for whole-tree accounting. */
  assert.equal(main.outputTokens, 75);

  const read = tools.find((call) => call.name === "Read");
  assert.equal(read.agentKey, "toolu_sub");
  assert.equal(read.target, "apps/webapp/deep.ts");
  assert.equal(read.resultBytes, 120);
});

test("the legacy Task tool name still identifies a spawn", () => {
  const messages = [
    assistantWithTool(null, "Task", { subagent_type: "old", description: "legacy" }, "toolu_old"),
    ...pass({ agent: "toolu_old", id: "msg_o", output: 10 }),
  ];
  const sub = observe(messages, { arena: ARENA }).agents.find((a) => a.kind === "subagent");
  assert.equal(sub.agentType, "old");
});

test("each tool states its own target", () => {
  assert.deepEqual(targetOf("Read", { file_path: "/a/b.ts" }), { kind: "file", target: "/a/b.ts" });
  assert.deepEqual(targetOf("Grep", { pattern: "Schedule", path: "apps" }), { kind: "pattern", target: "Schedule" });
  assert.deepEqual(targetOf("Glob", { pattern: "**/*.ts" }), { kind: "pattern", target: "**/*.ts" });
  assert.deepEqual(targetOf("StructuredOutput", { files: [] }), { kind: "none", target: null });
  /* The reader this replaces used `file_path ?? command`; `command` is a Bash
     field and Bash is not granted, so Grep and Glob contributed nothing. */
  assert.equal(targetOf("Grep", { pattern: "x" }).target, "x");
});

test("prose is the main agent's own voice, not a delegate's", () => {
  const messages = [
    { type: "assistant", parent_tool_use_id: null, message: { content: [{ type: "text", text: "mine" }] } },
    { type: "assistant", parent_tool_use_id: "toolu_sub", message: { content: [{ type: "text", text: "delegate" }] } },
  ];
  assert.equal(observe(messages, { arena: ARENA }).prose, "mine");
});

test("arena paths become repository-relative", () => {
  assert.equal(repositoryRelative(`${ARENA}/packages/core/x.ts`, ARENA), "packages/core/x.ts");
  assert.equal(repositoryRelative("packages/core/x.ts", ARENA), "packages/core/x.ts");
  assert.equal(repositoryRelative(null, ARENA), null);
});
