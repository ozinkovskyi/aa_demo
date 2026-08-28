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
import { compatibilityOf, createBaseline, readBaseline, writeBaseline } from "./baseline.mjs";
import { scoringIdentity } from "./identity.mjs";
import { SCORING_VERSION, THRESHOLDS, buildScorecard, scoreAnswer } from "./score.mjs";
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
  const stored = readBaseline(baselineFile);
  /* The scoring identity is computed here rather than by the scorer: having
     score.mjs return its own hash would make the hash a function of a file that
     changes whenever the hash is added to it, and the report is in no identity
     so nothing rotates by asking for it. */
  const scoringSha256 = scoringIdentity({ thresholds: THRESHOLDS, scoringVersion: SCORING_VERSION });
  const compatibility = compatibilityOf(matrix, scoringSha256);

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
    ["Against baseline", baseline(scorecard, stored, compatibility)],
  ];
  const degraded = parts.filter(([, lines]) => lines.some((line) => line.startsWith("*") && line.endsWith("*"))).map(([name]) => name);

  return {
    cells,
    scorecard,
    audit,
    markdown: [
      ...header(matrix, cells, scoringSha256),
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

/**
 * Flags read by name, not by position.
 *
 * `--baseline` used to be taken as the third positional argument without ever
 * checking that the second was the flag, so `report.mjs m.json anything file`
 * was silently accepted.
 */
function parseArguments(argv) {
  const options = { matrixPath: null, baselineFile: null, setBaseline: false };
  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index];
    if (argument === "--baseline") {
      options.baselineFile = argv[++index] ?? null;
      if (!options.baselineFile) throw new Error("--baseline needs a file");
    } else if (argument === "--set-baseline") {
      options.setBaseline = true;
    } else if (argument.startsWith("--")) {
      throw new Error(`unknown option: ${argument}`);
    } else if (!options.matrixPath) {
      options.matrixPath = argument;
    } else {
      throw new Error(`unexpected argument: ${argument}`);
    }
  }
  return options;
}

const defaultBaselineFile = (matrix) => join(matrix.project, "reports", "baseline.json");

if (import.meta.url === `file://${process.argv[1]}`) {
  let options;
  try {
    options = parseArguments(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
  if (!options.matrixPath) {
    console.error("usage: node scripts/bench/report.mjs <matrix.json> [--baseline <file>] [--set-baseline]");
    process.exit(2);
  }
  const matrix = JSON.parse(readFileSync(options.matrixPath, "utf8"));
  const baselineFile = options.baselineFile ?? defaultBaselineFile(matrix);
  const built = writeReport(matrix, { baselineFile });
  const { path, cells } = built;
  console.log(path);

  if (options.setBaseline) {
    /* Refused on an incomplete matrix. A baseline is a claim that this result is
       the thing to measure against, and a result missing cells is not one: the
       protocol forfeits a reading rather than computing it over what survived. */
    if (!cells.complete) {
      console.error(`baseline not captured: ${cells.missing.length} cell(s) missing`);
      process.exit(1);
    }
    const target = options.baselineFile ?? defaultBaselineFile(matrix);
    try {
      writeBaseline(target, createBaseline({
        matrix,
        scorecard: built.scorecard,
        compatibility: compatibilityOf(matrix, scoringIdentity({ thresholds: THRESHOLDS, scoringVersion: SCORING_VERSION })),
        capturedAt: new Date().toISOString(),
      }));
      console.log(`baseline captured: ${target}`);
    } catch (error) {
      console.error(error.message);
      process.exit(1);
    }
  }
  /* A report is written whether or not the matrix is complete — an incomplete one
     is a legitimate thing to look at while a sweep runs — but the exit code says
     which it was, so a script cannot mistake a partial report for a finished one. */
  if (!cells.complete) {
    console.error(`matrix is incomplete: ${cells.missing.length} cell(s) missing`);
    process.exit(1);
  }
}
