/**
 * The sections that answer the question the benchmark exists to ask.
 *
 * Every one of them renders. When its input is missing it prints its heading and a
 * sentence naming what is absent, because a reader can notice a stated gap and
 * cannot notice a section that was never written.
 */
import { absent, count, percent, points, section, table, unavailable } from "./format.mjs";
import { armName } from "./arms.mjs";

export function header(matrix, reconciliation, scoring = null) {
  const counts = `${matrix.cells.length} cells · ${reconciliation.valid.size} valid · ${reconciliation.missing.length} missing`;
  const capture = reconciliation.valid.values().next().value?.run.captureSha256;
  return [
    `# Benchmark — ${matrix.matrixId.slice(0, 12)}`,
    "",
    `${matrix.mode} matrix on \`${matrix.project}\`. ${counts}.`,
    "",
    ...table(
      ["identity", "value", "rotating it means"],
      [
        ["condition", `\`${matrix.conditionSha256.slice(0, 12)}\``, "runs on either side are not comparable"],
        ["capture", capture ? `\`${capture.slice(0, 12)}\`` : absent, "a section may be unfillable; runs stay comparable"],
        ["scoring", scoring ? `\`${scoring.slice(0, 12)}\`` : absent, "every run re-scores, free; a baseline refuses a cross-version delta"],
      ]
    ),
    "",
    `Agent: \`${matrix.condition?.sdkVersion ?? absent}\` SDK, tools ${(matrix.condition?.tools ?? []).join("+") || absent}, ` +
      `permission mode \`${matrix.condition?.permissionMode ?? absent}\`, cache TTL pinned to ` +
      `\`${matrix.condition?.environment?.CLAUDE_CODE_PROMPT_CACHE_TTL ?? absent}\`.`,
    "",
  ];
}

export function verdict(scorecard) {
  const rows = [];
  for (const [model, byArm] of Object.entries(scorecard.byModel)) {
    for (const [arm, result] of Object.entries(byArm.arms)) {
      rows.push([
        model, armName(arm),
        percent(result.control), percent(result.treatment),
        points(result.gap), result.reading,
      ]);
    }
  }
  if (!rows.length) return unavailable("Verdict", "No treatment arm ran, so there is nothing to compare against control.");
  return section("Verdict", [
    ...table(["model", "arm", "claude + repo", "arm", "gap", "reading"], rows, { numeric: [2, 3, 4] }),
    "",
    "Thresholds fixed before the first run and unchanged: a gap of at least " +
      `${points(scorecard.thresholds.helpsAt)} means the document earns its keep; an absolute gap within ` +
      `${points(scorecard.thresholds.indistinguishableAt)} means it makes no difference. Only trap tasks count.`,
  ]);
}

export function floor(scorecard) {
  const rows = [];
  for (const [model, byArm] of Object.entries(scorecard.byModel)) {
    for (const [arm, result] of Object.entries(byArm.arms)) {
      for (const task of result.floor) {
        rows.push([
          model, armName(arm), task.task,
          percent(task.controlRecall), percent(task.treatmentRecall),
          percent(task.controlPrecision), percent(task.treatmentPrecision),
          task.harmed ? "**harm**" : task.measured ? "no harm" : "not measured",
        ]);
      }
    }
  }
  if (!rows.length) {
    return unavailable(
      "Floor",
      "This matrix has no floor task, so harm to an answer ordinary search should find was not measured. A confirmatory matrix cannot reach this state."
    );
  }
  return section("Floor", [
    ...table(
      ["model", "arm", "task", "recall control", "recall arm", "precision control", "precision arm", ""],
      rows, { numeric: [3, 4, 5, 6] }
    ),
    "",
    "Any decrease counts as harm, with no noise band: the floor is the control for harm, so a threshold here would be a licence.",
  ]);
}

export function perTask(scorecard, matrix) {
  const lines = [];
  for (const task of [...matrix.tasks].sort((a, b) => a.role.localeCompare(b.role) || a.id.localeCompare(b.id))) {
    const entries = scorecard.scored.filter((entry) => entry.cell.taskId === task.id);
    lines.push(`### ${task.id} — ${task.role}`, "");
    if (!entries.length) {
      lines.push("*No run of this task survived reconciliation.*", "");
      continue;
    }
    lines.push(
      `${task.groundTruth.files.length} file${task.groundTruth.files.length === 1 ? "" : "s"} in the answer. Provenance: ${task.provenance.kind}` +
        `${task.provenance.source ? ` (${task.provenance.source})` : ""}.`,
      "",
      ...table(
        ["arm", "rep", "recall", "precision", "symbols", "named", "passes", "tools", "$"],
        entries
          .sort((a, b) => a.cell.arm.localeCompare(b.cell.arm) || a.cell.repetition - b.cell.repetition)
          .map(({ cell, run, score }) => [
            armName(cell.arm), cell.repetition,
            percent(score.recall), percent(score.precision), percent(score.symbolRecall),
            count(run.answer?.files.length ?? 0),
            count(run.passes.length), count(run.tools.length),
            `$${run.usage.estimatedUsd.toFixed(3)}`,
          ]),
        { numeric: [1, 2, 3, 4, 5, 6, 7, 8] }
      ),
      ""
    );
    const missedByAll = task.groundTruth.files.filter((file) =>
      entries.every((entry) => !entry.score.found.includes(file)));
    if (missedByAll.length) {
      lines.push(`Missed by every run: ${missedByAll.map((file) => `\`${file}\``).join(", ")}.`, "");
    }
  }
  return section("Per task", lines);
}

/**
 * Which run found which file, and whether the document had already named it.
 *
 * Neither previous reporter had this, and it is the direct instrument for the
 * question the last sweep raised: the document named fifteen of twenty-four answer
 * files and the arm named twelve, so the gap was not missing knowledge.
 */
export function perFile(scorecard, matrix, documentFiles) {
  const lines = [];
  for (const task of matrix.tasks.filter((candidate) => candidate.role === "trap")) {
    const entries = scorecard.scored
      .filter((entry) => entry.cell.taskId === task.id)
      .sort((a, b) => a.cell.arm.localeCompare(b.cell.arm) || a.cell.repetition - b.cell.repetition);
    /* A trap task with no surviving run is named, not skipped. Every other
       section states its absence; this one dropped the task without a word,
       which is the one thing the report contract forbids — a reader can notice
       a stated gap and cannot notice a heading that was never written. */
    if (!entries.length) {
      lines.push(`### ${task.id}`, "", `*No run of this task survived reconciliation, so it has no hit matrix.*`, "");
      continue;
    }
    const named = documentFiles ?? null;
    lines.push(`### ${task.id}`, "");
    lines.push(...table(
      ["file", ...entries.map(({ cell }) => `${armName(cell.arm)} ${cell.repetition}`), "in document"],
      task.groundTruth.files.map((file) => [
        `\`${file}\``,
        ...entries.map((entry) => (entry.score.found.includes(file) ? "✓" : "·")),
        named ? (named.has(file) ? "yes" : "no") : absent,
      ])
    ), "");
    const surplus = [...new Set(entries.flatMap((entry) => entry.score.surplus))];
    if (surplus.length) lines.push(`Named but not in the answer: ${surplus.map((file) => `\`${file}\``).join(", ")}.`, "");
  }
  if (!lines.length) {
    return unavailable("Per file", "No trap task survived reconciliation, so there is no hit matrix to draw.");
  }
  if (!documentFiles) {
    lines.push("*The document column is blank: no treatment arm in this matrix is handed one.*", "");
  }
  return section("Per file", lines);
}
