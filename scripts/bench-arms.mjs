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
 * `prose` carries the same facts as `model` with the structure taken out, and
 * exists to answer whether the advantage is the structure or merely having the
 * facts written down. See render-prose.mjs.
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

/** Every arm but the reference one, in registry order. */
export const TREATMENT_ARMS = ARM_IDS.filter((arm) => ARMS[arm].document);

export const armName = (arm) => ARMS[arm]?.name ?? arm;

/** The file this arm is handed inside its feature's folder, or null for none. */
export const documentFor = (arm) => ARMS[arm]?.document ?? null;

/** What this arm was given, for a reader who has not been told what an arm is. */
export const armGiven = (arm) => ARMS[arm]?.given ?? "unrecorded";
