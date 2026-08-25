/**
 * What arms the benchmark has: what each one is handed, and what it is called.
 *
 * The stored runs, their file names and the sweep's flags all key on `control`,
 * `model` and `prose`, and renaming those would orphan every result on disk. But
 * those words say what an arm is *to the experiment*, not what it is: a reader
 * wants to know that one side is Claude given the repository, and the others are
 * Claude given the repository and a description of the feature. Held here so
 * that four tables in three modules cannot end up calling them different things.
 *
 * `document` is the other half of the same fact, and it belongs beside the name
 * rather than in a conditional inside every caller. Two callers were already
 * asking "is this the model arm?" to decide whether to load a document; adding a
 * third arm would have made that three places to remember, and the one that got
 * forgotten would have handed an arm nothing and reported it as treated.
 *
 * `prose` carried the same facts as `model` with the structure taken out, and
 * answered whether the advantage was the structure or merely having the facts
 * written down. It is retired as of 2026-08-25: the question was put to it three
 * times and came back the same each time, and an arm that is kept runnable after
 * its question is answered is an arm whose document gets tuned against a task it
 * has already been scored on. `retired` rather than deleted, because the stored
 * runs are a record and reports are re-derived from them — see RUNNABLE_ARMS.
 *
 * `json` and `toon` carry those same facts again as data rather than as
 * sentences, and differ from each other in their encoding and in nothing else —
 * both are serialisations of one object built by render-data.mjs. They are a
 * pair and are only worth reading as one: alone, either measures a shape
 * against prose, and the question they exist for is what a token-oriented
 * encoding buys over the one everyone already reaches for.
 */
const ARMS = {
  control: { name: "claude + repo", document: null, given: "the repository alone" },
  model: {
    name: "aa_demo",
    document: "README.md",
    given: "the same repository, plus the Feature Model",
  },
  prose: {
    name: "aa_demo, flat prose",
    document: "PROSE.md",
    given: "the same repository, plus the same facts rendered as flat prose",
    retired: "2026-08-25",
  },
  json: {
    name: "aa_demo, JSON",
    document: "MODEL.json",
    given: "the same repository, plus the same facts as JSON",
  },
  toon: {
    name: "aa_demo, TOON",
    document: "MODEL.toon",
    given: "the same repository, plus the same facts as TOON",
  },
};

export const ARM_IDS = Object.keys(ARMS);

/**
 * The arms a new run may use. Retirement is one-way and it is the whole point
 * of the flag: an answered question does not get re-opened by spending on it
 * again, and a document nobody is scored on cannot be tuned to a score.
 *
 * ARM_IDS keeps every arm, retired ones included, because the reports are
 * re-derived from stored runs and a retired arm still has to name itself and
 * say what it was given. Dropping it from the registry would rename it to its
 * bare id in every report and note that already cites it.
 */
export const RUNNABLE_ARMS = ARM_IDS.filter((arm) => !ARMS[arm].retired);

/** When an arm was retired, for the error that refuses to run it. */
export const retiredOn = (arm) => ARMS[arm]?.retired ?? null;

/** Every arm but the reference one, in registry order. */
export const TREATMENT_ARMS = ARM_IDS.filter((arm) => ARMS[arm].document);

export const armName = (arm) => ARMS[arm]?.name ?? arm;

/** The file this arm is handed inside its feature's folder, or null for none. */
export const documentFor = (arm) => ARMS[arm]?.document ?? null;

/** What this arm was given, for a reader who has not been told what an arm is. */
export const armGiven = (arm) => ARMS[arm]?.given ?? "unrecorded";
