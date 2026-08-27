#!/usr/bin/env node
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { armName } from "../bench/arms.mjs";
import {
  assertComparable, comparisonRows, createBaseline, readBaseline, writeBaseline,
} from "./benchmark-baseline.mjs";
import { readMatrix } from "./benchmark-matrix.mjs";
import { reconcileMatrix } from "./benchmark-reconcile.mjs";
import { buildScorecard } from "./benchmark-scorecard.mjs";

const pct = (value) => `${Math.round(value * 1000) / 10}%`;

function failureLines(reconciliation) {
  return [
    ...reconciliation.missing.map((cell) => `missing ${cell.cellId} (${cell.taskId}/${cell.arm})`),
    ...reconciliation.invalid.map(({ path, reason }) => `invalid ${path}: ${reason}`),
    ...reconciliation.rejected.map(({ path, reason }) => `rejected ${path}: ${reason}`),
    ...reconciliation.foreign.map(({ path, reason }) => `foreign ${path}: ${reason}`),
    ...reconciliation.duplicates.map(({ cellId, paths }) => `duplicate ${cellId}: ${paths.join(", ")}`),
  ];
}

const arguments_ = process.argv.slice(2);
const matrixPath = arguments_[0];
const baselineAt = arguments_.indexOf("--baseline");
const baselinePath = baselineAt === -1 ? null : arguments_[baselineAt + 1];
const setBaselineAt = arguments_.indexOf("--set-baseline");
const newBaselinePath = setBaselineAt === -1 ? null : arguments_[setBaselineAt + 1];
if (!matrixPath) {
  console.error("usage: node scripts/bench-report-v1.mjs <matrix.json> [--baseline file | --set-baseline file]");
  process.exit(2);
}
if ((baselineAt !== -1 && !baselinePath) || (setBaselineAt !== -1 && !newBaselinePath) ||
    (baselinePath && newBaselinePath)) {
  throw new Error("choose exactly one valid --baseline or --set-baseline path");
}
const expectedArguments = 1 + (baselinePath || newBaselinePath ? 2 : 0);
if (arguments_.length !== expectedArguments) throw new Error("unknown or incomplete report option");
const matrix = readMatrix(matrixPath);
const reconciliation = reconcileMatrix(matrix, matrix.project);
if (!reconciliation.complete) {
  console.error("no report: matrix reconciliation failed");
  for (const line of failureLines(reconciliation)) console.error(`  ${line}`);
  process.exit(1);
}
const scorecard = buildScorecard(matrix, reconciliation);
const lines = [
  `# Benchmark protocol v1 — ${matrix.matrixId.slice(0, 12)}`,
  "",
  "> **Frozen instrument.** These cells were run by the CLI runner, before the",
  "> benchmark moved to the Agent SDK. The scoring rule is the current one, so the",
  "> figures below are read correctly — but the agent, its runtime and its prompt",
  "> cache differ from anything measured since, so no delta may be computed across",
  "> that boundary. Kept renderable; not comparable.",
  "",
  `${matrix.mode} matrix with ${matrix.cells.length} valid cells.`,
  `Instrument: \`${matrix.instrumentSha256}\`.`,
  "",
  "## Verdict",
  "",
  "| requested model | actual model | arm | control recall | treatment recall | gap | reading |",
  "|---|---|---|---:|---:|---:|---|",
];
for (const [model, summary] of Object.entries(scorecard.byModel)) {
  for (const [arm, result] of Object.entries(summary.arms)) {
    const reading = matrix.mode === "confirmatory" ? result.reading : "exploratory — no protocol verdict";
    lines.push(
      `| ${model} | ${summary.actualModel} | ${armName(arm)} | ${pct(result.control)} | ` +
      `${pct(result.treatment)} | ${result.gap >= 0 ? "+" : ""}${pct(result.gap)} | ${reading} |`
    );
  }
}
lines.push("", "## Floor", "");
for (const [model, summary] of Object.entries(scorecard.byModel)) {
  for (const [arm, result] of Object.entries(summary.arms)) for (const floor of result.floor) {
    lines.push(
      `- ${model}/${armName(arm)}/${floor.task}: ` +
      `${pct(floor.controlRecall)} → ${pct(floor.treatmentRecall)} recall, ` +
      `${pct(floor.controlPrecision)} → ${pct(floor.treatmentPrecision)} precision — ` +
      `${floor.harmed ? "HARM" : "no harm observed"}`
    );
  }
}
lines.push(
  "", "## Cost", "",
  "Quality and cost are separate; these totals are not combined with recall.", "",
  "| model | arm | runs | tokens | tool calls | elapsed ms | USD |",
  "|---|---|---:|---:|---:|---:|---:|"
);
for (const [model, summary] of Object.entries(scorecard.byModel)) {
  const seen = new Set();
  for (const [arm, result] of Object.entries(summary.arms)) {
    for (const [label, usage] of [["control", result.usage.control], [arm, result.usage.treatment]]) {
      if (seen.has(label)) continue;
      seen.add(label);
      lines.push(`| ${model} | ${armName(label)} | ${usage.runs} | ${usage.tokens} | ` +
        `${usage.toolCalls} | ${usage.milliseconds} | $${usage.usd.toFixed(4)} |`);
    }
  }
}
lines.push("");
if (reconciliation.rejected.length) {
  lines.push("## Rejected attempts", "",
    "These attempts were retained for audit and excluded from every aggregate.", "");
  for (const { path, reason } of reconciliation.rejected) lines.push(`- ${path}: ${reason}`);
  lines.push("");
}
if (baselinePath) {
  const baseline = assertComparable(matrix, readBaseline(baselinePath));
  lines.push("## Against baseline", "", "| model | arm | recall delta | token delta | USD delta |",
    "|---|---|---:|---:|---:|");
  for (const row of comparisonRows(scorecard, baseline)) {
    lines.push(`| ${row.model} | ${armName(row.arm)} | ${row.recall >= 0 ? "+" : ""}${pct(row.recall)} | ` +
      `${row.tokens >= 0 ? "+" : ""}${row.tokens} | ${row.usd >= 0 ? "+" : ""}$${row.usd.toFixed(4)} |`);
  }
  lines.push("");
}
const directory = join(matrix.project, "reports");
mkdirSync(directory, { recursive: true });
if (newBaselinePath) writeBaseline(newBaselinePath, createBaseline(matrix, scorecard));
const path = join(directory, `${matrix.matrixId}.md`);
writeFileSync(path, lines.join("\n"));
console.log(path);
