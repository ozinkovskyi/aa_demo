/**
 * How a stored run is read: the measures, the frozen thresholds, and the rule for
 * averaging them.
 *
 * All three live in one file because they answer one question and change for one
 * reason. Splitting them is how the previous generation ended up with
 * `HELPS_AT = 0.25` written in two modules with identical values and different
 * wording, and — worse — two different averaging rules that produced different
 * numbers from the same sweep. The v0 reporter took a flat mean over runs and read
 * 44% → 48%; the v1 scorecard averaged repetitions within a task and weighted
 * tasks equally, and read 43.8% → 45.8%. `bench/PROTOCOL.md` mandates the second,
 * so every figure the first ever published was produced by a rule the project's
 * own protocol forbids.
 *
 * The thresholds were fixed before the first run and do not move. A number chosen
 * after seeing how a comparison went is not a threshold.
 */

export const SCORING_VERSION = "2";
export const HELPS_AT = 0.25;
export const INDISTINGUISHABLE_AT = 0.1;
export const THRESHOLDS = { helpsAt: HELPS_AT, indistinguishableAt: INDISTINGUISHABLE_AT };

const mean = (values) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null);

/**
 * One answer against one ground truth.
 *
 * Paths and symbols match exactly. No normalization, no substring symbol match:
 * the answer arrives as a structured object the model was given a schema for, so
 * there is nothing to forgive. The v0 scorer accepted a bidirectional substring
 * match on symbols, which `PROTOCOL.md` explicitly refuses, and which would score
 * `call` as a hit for `DeleteTaskScheduleService`.
 */
export function scoreAnswer(answer, groundTruth) {
  if (!answer || !Array.isArray(answer.files) || !Array.isArray(answer.symbols)) {
    return { parsed: false, recall: 0, precision: 0, symbolRecall: null, found: [], missed: [], surplus: [] };
  }
  const truth = new Set(groundTruth.files);
  const named = new Set(answer.files);
  const found = [...truth].filter((file) => named.has(file));
  const surplus = [...named].filter((file) => !truth.has(file));

  const namedSymbols = new Set(answer.symbols.map(({ file, symbol }) => `${file}:${symbol}`));
  const foundSymbols = groundTruth.symbols.filter(({ file, symbol }) => namedSymbols.has(`${file}:${symbol}`));

  return {
    parsed: true,
    recall: truth.size ? found.length / truth.size : 0,
    precision: named.size ? found.length / named.size : 0,
    symbolRecall: groundTruth.symbols.length ? foundSymbols.length / groundTruth.symbols.length : null,
    found,
    missed: [...truth].filter((file) => !named.has(file)),
    surplus,
  };
}

const scoredFor = (scored, { taskId, model, arm }) =>
  scored.filter((entry) =>
    entry.cell.taskId === taskId && entry.cell.model === model && entry.cell.arm === arm);

/**
 * Repetitions average within a task; tasks then weigh equally.
 *
 * Not a flat mean over runs. A task with more surviving repetitions, or a wider
 * ground truth, must not acquire extra weight — otherwise the arm that happened to
 * be measured more often on the easiest task looks better for it.
 */
const taskArmMean = (scored, key, field) =>
  mean(scoredFor(scored, key).map((entry) => entry.score[field]));

/** The spread behind a mean, because on a 3-file ground truth one file is 33 points. */
function spreadOf(scored, key, field) {
  const values = scoredFor(scored, key).map((entry) => entry.score[field]);
  return values.length ? { min: Math.min(...values), max: Math.max(...values), n: values.length } : null;
}

export function readingOf(gap) {
  if (gap >= HELPS_AT) return "earns-its-keep";
  if (Math.abs(gap) <= INDISTINGUISHABLE_AT) return "no-difference";
  return "inconclusive";
}

/**
 * The whole scorecard, derived from records and the matrix that describes them.
 *
 * `scored` carries every cell, including floor and failed ones, so a report can
 * show what it excluded rather than quietly averaging a subset.
 */
export function buildScorecard({ matrix, scored }) {
  const trapTasks = matrix.tasks.filter((task) => task.role === "trap");
  const floorTasks = matrix.tasks.filter((task) => task.role === "floor");
  const treatments = matrix.arms.filter((arm) => arm !== "control");

  const byModel = {};
  for (const model of matrix.models) {
    const armed = (arm, tasks, field) =>
      mean(tasks.map((task) => taskArmMean(scored, { taskId: task.id, model, arm }, field)).filter((value) => value !== null));

    const control = armed("control", trapTasks, "recall");
    const arms = {};
    for (const arm of treatments) {
      const treatment = armed(arm, trapTasks, "recall");
      const gap = control === null || treatment === null ? null : treatment - control;

      /* Any decrease on the floor is reported as harm, with no noise band — the
         floor is the control for harm, so a threshold there would be a licence. */
      const floor = floorTasks.map((task) => {
        const at = (which, field) => taskArmMean(scored, { taskId: task.id, model, arm: which }, field);
        const [controlRecall, treatmentRecall] = [at("control", "recall"), at(arm, "recall")];
        const [controlPrecision, treatmentPrecision] = [at("control", "precision"), at(arm, "precision")];
        /* Both figures must exist before either can be worse. An arm that did not
           run has a null recall, and `null < 1` is true in JavaScript — so a
           missing cell would otherwise be reported as the document doing harm,
           which is the most damaging thing this report could get wrong. */
        const measured = [controlRecall, treatmentRecall, controlPrecision, treatmentPrecision]
          .every((value) => typeof value === "number");
        return {
          task: task.id, controlRecall, treatmentRecall, controlPrecision, treatmentPrecision,
          measured,
          harmed: measured && (treatmentRecall < controlRecall || treatmentPrecision < controlPrecision),
        };
      });

      /* Coverage first: a gap computed from one arm of two trap tasks is not a
         reading, and calling it inconclusive would dignify it. */
      const covered = trapTasks.filter((task) =>
        scoredFor(scored, { taskId: task.id, model, arm: "control" }).length &&
        scoredFor(scored, { taskId: task.id, model, arm }).length);

      let reading;
      if (covered.length < trapTasks.length) {
        reading = `no reading — ${covered.length} of ${trapTasks.length} trap tasks have runs in both arms`;
      } else if (matrix.mode !== "confirmatory") {
        reading = "exploratory — no protocol verdict";
      } else if (floor.some((task) => task.harmed)) {
        reading = "floor-harm";
      } else {
        reading = readingOf(gap);
      }

      arms[arm] = {
        control, treatment, gap, reading, floor,
        spread: trapTasks.map((task) => ({
          task: task.id,
          control: spreadOf(scored, { taskId: task.id, model, arm: "control" }, "recall"),
          treatment: spreadOf(scored, { taskId: task.id, model, arm }, "recall"),
        })),
        precision: { control: armed("control", trapTasks, "precision"), treatment: armed(arm, trapTasks, "precision") },
        symbolRecall: { control: armed("control", trapTasks, "symbolRecall"), treatment: armed(arm, trapTasks, "symbolRecall") },
      };
    }
    byModel[model] = { arms };
  }
  return { scoringVersion: SCORING_VERSION, thresholds: THRESHOLDS, byModel, scored };
}
