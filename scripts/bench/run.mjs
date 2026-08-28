#!/usr/bin/env node
/**
 * One cell of a registered matrix, run and written down.
 *
 * Every check here happens before the query, and each one refuses rather than
 * adapts. A cell whose prompt no longer hashes to what the matrix registered is
 * not a cell of that matrix, and running it anyway would put an answer to a
 * different question into an aggregate that claims otherwise.
 */
import { readFileSync } from "node:fs";
import { ANSWER_SCHEMA, assertObserved, declaredCondition, sdkVersion } from "./agent.mjs";
import { prepare, dirtyPaths, isClean } from "./arena.mjs";
import { observe } from "./capture.mjs";
import { captureIdentity, conditionIdentity, recordShape } from "./identity.mjs";
import { cellOf, taskOf, verifyMatrix } from "./matrix.mjs";
import { nextAttempt, writeRecord } from "./record.mjs";
import { answeringModel, mainLoopUsage, modelUsageRows, runCell } from "./session.mjs";
import { agreesWithStream } from "./telemetry.mjs";
import { buildPrompt, promptSha256 } from "./brief.mjs";
import { readDocument } from "./document.mjs";
import { BENCHMARK_SCHEMA } from "../benchmark-schema.mjs";
import { sha256 } from "../stable-json.mjs";

export const currentCondition = () =>
  conditionIdentity({
    sdkVersion: sdkVersion(),
    answerSchema: ANSWER_SCHEMA,
    declared: declaredCondition(sha256(ANSWER_SCHEMA)),
  });

const currentCapture = () => captureIdentity({ runDefinition: recordShape(BENCHMARK_SCHEMA) });

/** Run one cell and write its record. Returns the paths written. */
export async function runOne(matrix, cellId, { attempt, timeoutMs, maxBudgetUsd } = {}) {
  verifyMatrix(matrix);
  const cell = cellOf(matrix, cellId);
  const task = taskOf(matrix, cell.taskId);

  const { conditionSha256 } = currentCondition();
  if (conditionSha256 !== matrix.conditionSha256) {
    throw new Error("the agent has changed since this matrix was registered; its cells are not comparable");
  }

  const document = readDocument(matrix.project, task, cell.arm);
  if ((document?.sha256 ?? null) !== (cell.document?.sha256 ?? null)) {
    throw new Error(`${cell.taskId}/${cell.arm}: the model document changed after the matrix was registered`);
  }
  const prompt = buildPrompt(task, document);
  if (promptSha256(prompt) !== cell.promptSha256) {
    throw new Error(`${cell.taskId}/${cell.arm}: the prompt changed after the matrix was registered`);
  }

  const { arena } = prepare(cell.repositoryCommit);
  const attemptNumber = attempt ?? nextAttempt(matrix.project, matrix.matrixId, cellId);

  const session = await runCell({
    prompt, model: cell.model, arena, answerSchema: ANSWER_SCHEMA, timeoutMs, maxBudgetUsd,
  });
  const seen = observe(session.messages, { arena });

  /* Read back what the runtime assembled. The first sealed run found two of the
     operator's own MCP servers attached to a benchmark agent, so this is not a
     formality — it is the check that caught it. */
  let observed = null;
  let conditionProblem = null;
  try {
    /* No `init` means the condition was never read back, which is not the same
       as a condition that matched. Treating it as `null` let a run with zero
       verification enter an aggregate indistinguishably from a verified one:
       `observed` is not a required field, so the record still validated, and the
       only downstream reader guards on the field being present. */
    if (!seen.init) throw new Error("the runtime never reported the condition it assembled");
    observed = assertObserved(seen.init, cell.model);
  } catch (error) {
    conditionProblem = error.message;
  }

  const answer = session.result?.structured_output ?? null;
  const dirty = dirtyPaths(arena);
  const diagnostic = [session.diagnostic, conditionProblem].filter(Boolean).join("; ") || undefined;

  const record = {
    recordVersion: 2,
    matrixId: matrix.matrixId,
    cellId,
    attempt: attemptNumber,
    conditionSha256,
    captureSha256: currentCapture(),
    startedAt: session.startedAt,
    completedAt: session.completedAt,
    repositoryCommit: cell.repositoryCommit,
    requestedModel: cell.model,
    actualModel: answeringModel(session.result, cell.model),
    /* A condition mismatch is not the agent answering badly; it is the harness
       having run a different experiment, and it must not enter an aggregate. */
    responseStatus: conditionProblem ? "failed" : session.responseStatus,
    resultSubtype: session.result?.subtype ?? null,
    stopReason: session.result?.stop_reason ?? null,
    terminalReason: session.result?.terminal_reason ?? null,
    numTurns: session.result?.num_turns ?? 0,
    arenaCleanAfter: dirty.length === 0,
    /* Whether the cell hit its own wall clock, as a field rather than as prose
       inside a free-text diagnostic that nothing can filter on. */
    timedOut: session.timedOut,
    ...(observed ? { observed } : {}),
    answer,
    usage: {
      byModel: modelUsageRows(session.result),
      mainLoop: mainLoopUsage(session.result),
      estimatedUsd: session.result?.total_cost_usd ?? 0,
      pricedBySdkVersion: sdkVersion(),
    },
    passes: seen.passes,
    tools: seen.tools,
    agents: seen.agents,
    /* The rollup and the verdict on it go in the record, because the report reads
       them; the individual requests go to evidence, because only an audit does. */
    telemetry: {
      received: session.telemetry.received,
      bySource: session.telemetry.bySource,
      agreement: agreesWithStream(session.telemetry, seen.passes.filter((pass) => pass.agentKey === "main")),
    },
    timings: {
      durationMs: session.result?.duration_ms ?? 0,
      apiDurationMs: session.result?.duration_api_ms ?? 0,
      ttftMs: session.result?.ttft_ms ?? null,
    },
    ...(diagnostic ? { diagnostic } : {}),
  };

  return writeRecord(matrix.project, record, {
    prompt,
    prose: seen.prose,
    rateLimit: seen.rateLimit,
    dirtyPaths: dirty,
    telemetryRequests: session.telemetry.requests,
    messages: session.messages,
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [matrixPath, cellId] = process.argv.slice(2);
  if (!matrixPath || !cellId) {
    console.error("usage: node scripts/bench/run.mjs <matrix.json> <cell id>");
    process.exit(2);
  }
  const matrix = JSON.parse(readFileSync(matrixPath, "utf8"));
  const written = await runOne(matrix, cellId);
  console.log(written.record);
  if (!isClean()) console.error("arena is dirty after this cell; inspect before running another");
}
