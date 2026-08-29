/**
 * What arms the benchmark has: what each one is handed, and what it is called.
 *
 * The stored runs, their file names and the sweep's flags all key on the ids
 * below, and renaming one would orphan every result on disk. But those words
 * say what an arm is *to the experiment*, not what it is: a reader wants to
 * know that one side is Claude given the repository, and the other is Claude
 * given the repository and a description of the feature. Held here so that four
 * tables in three modules cannot end up calling them different things.
 *
 * `document` is the other half of the same fact, and it belongs beside the name
 * rather than in a conditional inside every caller. Two callers were asking "is
 * this the model arm?" to decide whether to load a document, and a third would
 * have made it three places to remember — the one that got forgotten would have
 * handed an arm nothing and reported it as treated.
 *
 * There is one treatment arm because there is one question left to spend on.
 * Four renderings of the same facts — markdown, prose, JSON, TOON — were put to
 * the same tasks and scored 43.8–50.0%, every gap inside the noise floor. How
 * the facts are encoded does not change what the agent finds, so `toon` is no
 * longer one side of a comparison between encodings. It is the form the model
 * is sent out in: the model itself stays behind as the JSON it is stored,
 * edited and checked in, and TOON is the only rendering of it an agent is ever
 * handed. What remains worth measuring is that against the repository alone.
 */
const ARMS = {
  control: { name: "claude + repo", document: null, given: "the repository alone" },
  toon: {
    name: "aa_demo",
    document: "MODEL.toon",
    given: "the same repository, plus the Feature Model as TOON",
  },
  /* The same feature under a hard byte budget: 60 file rows instead of 122 symbol
     rows, and a `why` rationed by the model's own stated rule — a file the
     feature's own search cannot reach keeps two sentences, everything else one.
     13,231 bytes against 57,929. It is here to answer whether the four-fifths the
     big document spends on every pass buys any recall at all. */
  v2: {
    name: "aa_demo v2",
    document: "MODEL.v2.toon",
    given: "the same repository, plus the Feature Model as TOON under a 15,000-byte budget",
  },
  /* The same budget as v2, spent on structure instead of prose: the files stay,
     the edges between them arrive, and each file says less to pay for them. Held
     to one price so the pair asks one question — at this size, is it worth more
     to describe the files or to connect them? */
  v3: {
    name: "aa_demo v3",
    document: "MODEL.v3.dsl",
    given: "the same repository, plus the Feature Model as a graph DSL under the same 15,000-byte budget",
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
