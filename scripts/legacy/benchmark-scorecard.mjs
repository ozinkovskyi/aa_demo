import { scoreAnswer } from "./bench-score.mjs";

export const SCORING_VERSION = "1";
export const HELPS_AT = 0.25;
export const INDISTINGUISHABLE_AT = 0.1;

const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

function taskArmMean(scored, taskId, model, arm, field) {
  const values = scored
    .filter((entry) => entry.cell.taskId === taskId && entry.cell.model === model && entry.cell.arm === arm)
    .map((entry) => entry.score[field]);
  return mean(values);
}

function usageFor(scored, model, arm) {
  const runs = scored.filter((entry) => entry.cell.model === model && entry.cell.arm === arm);
  const total = (field) => runs.reduce((sum, entry) => sum + entry.run.usage[field], 0);
  return {
    runs: runs.length,
    tokens: total("totalTokens"),
    usd: total("usd"),
    toolCalls: total("toolCalls"),
    milliseconds: total("milliseconds"),
  };
}

export function buildScorecard(matrix, reconciliation) {
  if (!reconciliation.complete) throw new Error("cannot score an incomplete matrix");
  const tasks = new Map(matrix.tasks.map((task) => [task.id, task]));
  const scored = matrix.cells.map((cell) => {
    const run = reconciliation.valid.get(cell.cellId).run;
    return { cell, run, score: scoreAnswer(run.answer, tasks.get(cell.taskId).groundTruth) };
  });
  if (scored.some((entry) => !entry.score.parsed)) throw new Error("matrix contains an unscorable answer");

  const actualModels = {};
  for (const requested of matrix.models) {
    actualModels[requested] = [...new Set(
      scored.filter((entry) => entry.cell.model === requested).map((entry) => entry.run.actualModel)
    )];
    if (actualModels[requested].length !== 1) {
      throw new Error(`${requested} resolved to multiple actual models: ${actualModels[requested].join(", ")}`);
    }
  }

  const byModel = {};
  for (const model of matrix.models) {
    const trapTasks = matrix.tasks.filter((task) => task.role === "trap");
    const floorTasks = matrix.tasks.filter((task) => task.role === "floor");
    const control = mean(trapTasks.map((task) => taskArmMean(scored, task.id, model, "control", "recall")));
    const arms = {};
    for (const arm of matrix.arms.filter((candidate) => candidate !== "control")) {
      const treatment = mean(trapTasks.map((task) => taskArmMean(scored, task.id, model, arm, "recall")));
      const gap = treatment - control;
      let reading = gap >= HELPS_AT ? "earns-its-keep"
        : Math.abs(gap) <= INDISTINGUISHABLE_AT ? "no-difference" : "inconclusive";
      const floor = floorTasks.map((task) => {
        const controlRecall = taskArmMean(scored, task.id, model, "control", "recall");
        const treatmentRecall = taskArmMean(scored, task.id, model, arm, "recall");
        const controlPrecision = taskArmMean(scored, task.id, model, "control", "precision");
        const treatmentPrecision = taskArmMean(scored, task.id, model, arm, "precision");
        return {
          task: task.id,
          controlRecall,
          treatmentRecall,
          controlPrecision,
          treatmentPrecision,
          harmed: treatmentRecall < controlRecall || treatmentPrecision < controlPrecision,
        };
      });
      if (floor.some((task) => task.harmed)) reading = "floor-harm";
      arms[arm] = {
        control, treatment, gap, reading, floor,
        usage: { control: usageFor(scored, model, "control"), treatment: usageFor(scored, model, arm) },
      };
    }
    byModel[model] = { actualModel: actualModels[model][0], arms };
  }
  return { scoringVersion: SCORING_VERSION, scored, byModel };
}
