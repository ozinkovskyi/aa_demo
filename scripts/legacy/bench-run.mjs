#!/usr/bin/env node
/** Run one protocol-v1 cell from an immutable matrix manifest. */
import { execFileSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { buildPrompt, promptSha256 } from "../bench/brief.mjs";
import { readDocument } from "../bench/document.mjs";
import { readsOf } from "./bench-reads.mjs";
import { usageOf } from "./bench-usage.mjs";
import {
  ANSWER_SCHEMA, MCP_CONFIG, TOOLS, createInstrument, settingsForHome,
} from "./benchmark-instrument.mjs";
import { installedClaudeVersion, readMatrix } from "./benchmark-matrix.mjs";
import { writeResult } from "./benchmark-result.mjs";
import { assertBenchmark } from "../benchmark-schema.mjs";

const CLONE = process.env.BENCH_REPO ?? join(homedir(), "dev/bench/trigger.dev");
const ARENA = join(homedir(), "dev/bench/trigger.dev-arena");
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();

function prepareArena(commit) {
  if (!existsSync(ARENA)) {
    git("-C", CLONE, "worktree", "add", "--detach", ARENA, commit);
    return;
  }
  const arena = realpathSync(ARENA);
  const registered = git("-C", CLONE, "worktree", "list", "--porcelain")
    .split("\n")
    .filter((line) => line.startsWith("worktree "))
    .map((line) => realpathSync(line.slice(9)));
  if (!registered.includes(arena)) throw new Error(`${ARENA} is not a worktree of ${CLONE}`);
  if (git("-C", ARENA, "status", "--porcelain")) {
    throw new Error(`${ARENA} has changes; refusing to discard them`);
  }
  git("-C", ARENA, "checkout", "--detach", commit);
}

/**
 * Why a cell failed, in the words of whatever actually knew.
 *
 * execFileSync names the command it ran, which for a benchmark cell is two
 * kilobytes of prompt and answer schema and not one word about the cause. The
 * CLI already knows better and says so in its own JSON. Recording the wrapper's
 * sentence instead threw that away: sixteen failed cells each stored their own
 * command line, and the one line that mattered — a 400 naming the offending
 * field — survived nowhere on disk.
 *
 * A failed cell is kept as evidence, so what it says is the whole of what a
 * later reader gets. It should be the reason, not the invocation.
 */
function failureFrom(response, error) {
  if (response.is_error === true && typeof response.result === "string") return response.result;
  const stderr = typeof error.stderr === "string" ? error.stderr.trim() : "";
  return stderr || error.message;
}

function askClaude(prompt, model) {
  const environment = { ...process.env };
  delete environment.OTEL_LOG_RAW_API_BODIES;
  const settings = settingsForHome(homedir());
  const arguments_ = [
    "-p", prompt,
    "--output-format", "json",
    "--json-schema", JSON.stringify(ANSWER_SCHEMA),
    "--model", model,
    "--tools", TOOLS.join(","),
    "--permission-mode", "dontAsk",
    "--safe-mode", "--disable-slash-commands",
    "--strict-mcp-config", "--mcp-config", JSON.stringify(MCP_CONFIG),
    "--settings", JSON.stringify(settings),
  ];
  try {
    return { response: JSON.parse(execFileSync("claude", arguments_, {
      cwd: ARENA, encoding: "utf8", maxBuffer: 1 << 28, env: environment,
    })) };
  } catch (error) {
    const output = typeof error.stdout === "string" ? error.stdout : "";
    try {
      const response = JSON.parse(output);
      return { response, failure: failureFrom(response, error) };
    } catch {
      return { response: {}, failure: failureFrom({}, error) };
    }
  }
}

/**
 * Which of the billed models actually answered.
 *
 * The CLI bills every model a session touched, and the cheap one it uses for
 * its own housekeeping is listed first: a sonnet cell returns
 * `claude-haiku-4-5-20251001` and `claude-sonnet-5`, in that order. Taking the
 * first key therefore recorded haiku as the model under test in every run on
 * disk — a false statement about which experiment ran, written into evidence
 * that is deliberately never rewritten.
 *
 * The requested alias is the one term both sides share, so the entry naming it
 * is the one that answered. When no entry names it the first key stands: a run
 * that never reached the model it asked for should say so plainly rather than
 * borrow that model's name and read as if it had.
 */
function answeringModel(modelUsage, requested) {
  const billed = Object.keys(modelUsage ?? {});
  return billed.find((name) => name.includes(requested)) ?? billed[0] ?? requested;
}

function structuredAnswer(response) {
  const raw = response.structured_output ?? response.structuredOutput ?? response.result;
  const answer = typeof raw === "string" ? JSON.parse(raw) : raw;
  return assertBenchmark(answer, "answer", "structured answer");
}

const [matrixPath, cellId, attemptText = "1"] = process.argv.slice(2);
if (!matrixPath || !cellId || !/^[1-9][0-9]*$/.test(attemptText)) {
  console.error("usage: node scripts/bench-run.mjs <matrix.json> <cell id> [attempt]");
  process.exit(2);
}

const matrix = readMatrix(matrixPath);
const cell = matrix.cells.find((candidate) => candidate.cellId === cellId);
if (!cell) throw new Error(`${cellId} is not a cell in ${matrixPath}`);
const currentInstrument = createInstrument(installedClaudeVersion());
if (currentInstrument.instrumentSha256 !== matrix.instrumentSha256) {
  throw new Error("the current runner and CLI do not match the matrix instrument");
}

const task = matrix.tasks.find((candidate) => candidate.id === cell.taskId);
if (!task) throw new Error(`${cell.taskId}: task is missing from ${matrix.project}`);
const document = readDocument(matrix.project, task, cell.arm);
if ((document?.sha256 ?? null) !== (cell.document?.sha256 ?? null)) {
  throw new Error(`${cell.taskId}/${cell.arm}: model document changed after matrix creation`);
}
const prompt = buildPrompt(task, document);
if (promptSha256(prompt) !== cell.promptSha256) throw new Error("prompt changed after matrix creation");

prepareArena(cell.repositoryCommit);
if (git("-C", ARENA, "rev-parse", "HEAD") !== cell.repositoryCommit) {
  throw new Error("arena is not at the matrix commit");
}

const startedAt = new Date().toISOString();
const { response, failure } = askClaude(prompt, cell.model);
const completedAt = new Date().toISOString();
let answer = null;
let responseStatus = failure || response.is_error === true || response.subtype !== "success" ? "failed" : "success";
let diagnostic = failure;
if (responseStatus === "success") {
  try {
    answer = structuredAnswer(response);
  } catch (error) {
    responseStatus = "invalid-answer";
    diagnostic = error.message;
  }
}
const reads = readsOf({ raw: response });
if (!reads) diagnostic = [diagnostic, "transcript unavailable; tool-call count is incomplete"].filter(Boolean).join("; ");
const usage = usageOf(response);
const actualModel = answeringModel(response.modelUsage, cell.model);
const arenaCleanAfter = git("-C", ARENA, "status", "--porcelain") === "";
const result = {
  protocolVersion: 1,
  matrixId: matrix.matrixId,
  cellId,
  attempt: Number(attemptText),
  startedAt,
  completedAt,
  instrumentSha256: matrix.instrumentSha256,
  repositoryCommit: cell.repositoryCommit,
  requestedModel: cell.model,
  actualModel,
  responseStatus,
  arenaCleanAfter,
  answer,
  usage: {
    inputTokens: usage.input,
    cacheWriteTokens: usage.cacheWrite,
    cacheReadTokens: usage.cacheRead,
    outputTokens: usage.output,
    totalTokens: usage.tokens,
    usd: usage.usd,
    toolCalls: reads?.calls ?? 0,
    milliseconds: reads?.ms ?? response.duration_ms ?? 0,
  },
  ...(diagnostic ? { diagnostic } : {}),
};
console.log(writeResult(matrix.project, result));
