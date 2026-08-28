#!/usr/bin/env node
/**
 * One report, the same shape for every benchmark.
 *
 * The section list below is the contract. It does not vary with the project, the
 * task set, the arm set, or how much of the data happens to be present — a section
 * whose input is missing prints its heading and says what is absent. That is the
 * whole mechanism: the previous generation lost four analysis sections when the
 * verdict path was rewritten and nobody noticed, because a reader cannot miss what
 * was never printed. Here, absence is a line of text and it is also collected into
 * the closing caveats, so it cannot pass unread.
 *
 * This module owns the order and the file. What each section says is its own
 * module; how any number is phrased is `format.mjs`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { buildFeatures } from "../build-model.mjs";
import { documentPath } from "./document.mjs";
import { auditAll, auditSummary } from "./audit.mjs";
import { reconcile } from "./cells.mjs";
import { cellOf, taskOf, verifyMatrix } from "./matrix.mjs";
import { buildScorecard, scoreAnswer } from "./score.mjs";
import { baseline, caveats, reconciliation } from "./sections-audit.mjs";
import { agents, cost, effort, opened } from "./sections-cost.mjs";
import { floor, header, perFile, perTask, verdict } from "./sections-quality.mjs";

/**
 * Every source file the model names, so "opened though already named" can be
 * measured against something. Read from the model the document is rendered from,
 * not from the rendered document: the rendering abbreviates directories, and
 * re-expanding them here would be a second implementation of that rule.
 */
function documentFiles(matrix) {
  const task = matrix.tasks[0];
  const treatment = matrix.arms.find((arm) => arm !== "control");
  if (!task || !treatment) return null;
  const path = documentPath(matrix.project, task, treatment);
  if (!path) return null;
  const featureDir = dirname(path);
  const files = new Set();
  for (const { dir, feature } of buildFeatures(dirname(featureDir))) {
    if (dir !== featureDir) continue;
    for (const part of Object.values(feature)) {
      if (!Array.isArray(part)) continue;
      for (const item of part) if (item?.file) files.add(item.file);
    }
  }
  return files.size ? files : null;
}

export function buildReport(matrix, { baselineFile = null } = {}) {
  verifyMatrix(matrix);
  const cells = reconcile(matrix);

  const scored = [...cells.valid.values()].map(({ run }) => {
    const cell = cellOf(matrix, run.cellId);
    return { cell, run, score: scoreAnswer(run.answer, taskOf(matrix, cell.taskId).groundTruth) };
  });
  const scorecard = buildScorecard({ matrix, scored });
  const audit = auditSummary(auditAll(scored.map((entry) => entry.run)));
  const named = documentFiles(matrix);
  const stored = baselineFile && existsSync(baselineFile) ? JSON.parse(readFileSync(baselineFile, "utf8")) : null;

  /* Assembled as [name, lines] so a section that rendered its unavailable form can
     be collected and named in the caveats, rather than relying on a reader to
     spot an italic line eight sections earlier. */
  const parts = [
    ["Verdict", verdict(scorecard)],
    ["Floor", floor(scorecard)],
    ["Per task", perTask(scorecard, matrix)],
    ["Per file", perFile(scorecard, matrix, named)],
    ["Cost", cost(scorecard)],
    ["Effort", effort(scorecard)],
    ["Agents", agents(scorecard, matrix)],
    ["What each arm opened", opened(scorecard, named)],
    ["Reconciliation", reconciliation(cells, audit, scorecard.scored)],
    ["Against baseline", baseline(scorecard, stored)],
  ];
  const degraded = parts.filter(([, lines]) => lines.some((line) => line.startsWith("*") && line.endsWith("*"))).map(([name]) => name);

  return {
    cells,
    scorecard,
    audit,
    markdown: [
      ...header(matrix, cells),
      ...parts.flatMap(([, lines]) => lines),
      ...caveats(scorecard, matrix, { degraded, audit }),
    ].join("\n"),
  };
}

export function writeReport(matrix, options = {}) {
  const { markdown, ...rest } = buildReport(matrix, options);
  const path = join(matrix.project, "reports", `${matrix.matrixId}.md`);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${markdown}\n`);
  return { path, ...rest };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [matrixPath, , baselineFile] = process.argv.slice(2);
  if (!matrixPath) {
    console.error("usage: node scripts/bench/report.mjs <matrix.json> [--baseline <file>]");
    process.exit(2);
  }
  const matrix = JSON.parse(readFileSync(matrixPath, "utf8"));
  const { path, cells } = writeReport(matrix, { baselineFile });
  console.log(path);
  /* A report is written whether or not the matrix is complete — an incomplete one
     is a legitimate thing to look at while a sweep runs — but the exit code says
     which it was, so a script cannot mistake a partial report for a finished one. */
  if (!cells.complete) {
    console.error(`matrix is incomplete: ${cells.missing.length} cell(s) missing`);
    process.exit(1);
  }
}
