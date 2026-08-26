/**
 * What a sweep is about to cost, and how much of that figure is known.
 *
 * Split from bench-sweep.mjs, which decides what to run: this changes when the
 * evidence changes or when the rule for guessing without evidence does, and the
 * sweep changes when the matrix or the flags do. Two reasons, two files.
 *
 * The figure and how sure it is are produced together here, and deliberately
 * cannot be handled apart. They were apart, and the label read "from measured
 * runs" whenever any run at all existed on disk — so a wholly assumed $0.80
 * announced itself as measured, for two cells that cost $5.60. A newly added
 * arm is exactly the case where a reader most needs to be told the number is a
 * guess, and it was exactly the case the old label got wrong.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, sep } from "node:path";
import { documentFor } from "./bench-arms.mjs";

/**
 * Measured on 2026-08-20, Sonnet, on tasks whose answer was one to five files.
 * Only reached when nothing comparable has run: any measurement of the task in
 * hand beats it, because cost scales with the width of the answer rather than
 * with the arm — the same repository-only arm cost $0.74 on a four-file
 * question and $5.40 on a twenty-four-file one.
 *
 * Two entries, not one per arm. A per-arm table was a second copy of the arm
 * list, and the copy fell behind: an arm missing from it produced an estimate
 * of `$NaN`, which is a worse answer than a rough one because nobody can act on
 * it. What an untried arm costs depends on whether it carries a document, and
 * that is something bench-arms.mjs already knows.
 */
const ASSUMED = {
  withDocument: { usd: 0.4, seconds: 40 },
  withoutDocument: { usd: 0.25, seconds: 40 },
};
const OPUS_MULTIPLIER = 5;

const kindOf = (arm) => (documentFor(arm) ? "withDocument" : "withoutDocument");

/**
 * What each kind of cell has cost and taken, from the runs on disk.
 *
 * Keyed by task as well as by arm, because the task is the larger term: two
 * arms on one question cost far more like each other than one arm does across
 * two questions.
 *
 * Superseded runs are read too. What a cell of this arm costs is still true of
 * a run whose wording has since been corrected, and archiving the evidence had
 * been throwing that knowledge away: moving sixteen runs aside dropped the
 * estimate from a measured $12.52 to an assumed $8.40 for the same sweep, which
 * is the one moment the figure most needs to be right.
 *
 * Whether a run was handed a document is read off the run rather than looked up
 * by its arm id, because an arm can be retired and its id stop resolving. When
 * `model` and `json` were dropped, twelve document runs began answering
 * `documentFor` with null and counted as siblings of the control arm — the same
 * knowledge thrown away as before, this time by mis-sorting it rather than by
 * archiving it. A stored run says what it was given; the registry says what can
 * still be run, and only one of those is a fact about the past.
 */
function costHistory(resultsDir) {
  const seen = new Map();
  if (!existsSync(resultsDir)) return seen;
  /* Recursive, but not into `traces/`: those .json files are raw API request and
     response bodies, not stored runs, and there are thousands of them. */
  const stored = readdirSync(resultsDir, { recursive: true }).filter(
    (file) => file.endsWith(".json") && !file.startsWith(`traces${sep}`)
  );
  for (const file of stored) {
    const run = JSON.parse(readFileSync(join(resultsDir, file), "utf8"));
    const key = `${run.task} ${run.arm} ${run.model}`;
    const total = seen.get(key) ?? {
      task: run.task,
      arm: run.arm,
      model: run.model,
      kind: run.modelDocument ? "withDocument" : "withoutDocument",
      usd: 0,
      seconds: 0,
      n: 0,
    };
    total.usd += run.cost?.usd ?? 0;
    total.seconds += (run.cost?.ms ?? 0) / 1000;
    total.n += 1;
    seen.set(key, total);
  }
  return seen;
}

const meanOf = (totals, source) => {
  const runs = totals.reduce((sum, total) => sum + total.n, 0);
  return {
    usd: totals.reduce((sum, total) => sum + total.usd, 0) / runs,
    seconds: totals.reduce((sum, total) => sum + total.seconds, 0) / runs,
    source,
  };
};

/**
 * Where a figure came from, weakest first, and how to say so.
 *
 * Three states rather than measured-or-not, because "measured" would overclaim
 * for the middle one: an arm that has never run has no measurement of its own,
 * and borrowing one from the arm beside it is a good guess and still a guess.
 */
const SOURCES = ["assumed", "sibling", "same"];
const SAYS = {
  same: "from runs of these same cells",
  sibling: "borrowed from other arms on this task, which have run; these have not",
  assumed: "assumed — nothing comparable has run, so read it as a lower bound",
};

/**
 * What one cell is expected to cost, from the closest thing that has run.
 *
 * Three sources, best first. Runs of this arm on this task are the only ones
 * actually measured. Failing those, any arm of the same kind — handed a
 * document, or not — on the same task and model: every document arm does the
 * same work on the same question, which is a far better prior for a new arm
 * than a constant borrowed from another task. Only when nothing comparable has
 * run does a constant answer, and then the estimate says it is a guess.
 */
function estimateCell(cell, history) {
  const onThisTask = [...history.values()].filter(
    (total) => total.task === cell.task.id && total.model === cell.model
  );
  const sameArm = onThisTask.filter((total) => total.arm === cell.arm);
  if (sameArm.length) return meanOf(sameArm, "same");

  const sameKind = onThisTask.filter((total) => total.kind === kindOf(cell.arm));
  if (sameKind.length) return meanOf(sameKind, "sibling");

  const assumed = ASSUMED[kindOf(cell.arm)];
  return {
    usd: assumed.usd * (cell.model === "opus" ? OPUS_MULTIPLIER : 1),
    seconds: assumed.seconds,
    source: "assumed",
  };
}

/**
 * The estimate as the plan prints it: a figure carrying its own provenance.
 *
 * A sweep is described by its weakest cell, not by its average one. Mixing a
 * measured majority with one guessed cell and calling the whole line measured is
 * how the old wording misled; so the sentence names the least-supported source
 * present, and counts the cells resting on it whenever that is not all of them.
 */
export function estimateLine(pending, resultsDir) {
  const history = costHistory(resultsDir);
  const cells = pending.map((cell) => estimateCell(cell, history));
  const usd = cells.reduce((sum, cell) => sum + cell.usd, 0);
  const minutes = Math.ceil(cells.reduce((sum, cell) => sum + cell.seconds, 0) / 60);
  if (!cells.length) return "estimate: $0.00, nothing to run";

  const weakest = SOURCES.find((source) => cells.some((cell) => cell.source === source));
  const resting = cells.filter((cell) => cell.source === weakest).length;
  const provenance =
    resting === cells.length ? SAYS[weakest] : `${resting} of ${cells.length} cells ${SAYS[weakest]}`;

  return `estimate: $${usd.toFixed(2)}, ${provenance}, roughly ${minutes} minutes`;
}
