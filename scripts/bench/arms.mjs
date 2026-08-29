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
  /* v2 with one variable changed: which sentence of a note survives. v2 keeps the
     first, and the notes open by saying what a thing is and reach the condition
     under which it changes only in the second clause or the third — so v2 carried
     a change trigger on 1 file of 60, where 20% of the full document's notes state
     one. This keeps the clause that states it, and is 326 bytes cheaper for doing
     so. The question is whether the document was answering the wrong question. */
  v21: {
    name: "aa_demo v2.1",
    document: "MODEL.v21.toon",
    given: "the same repository, plus the budgeted Feature Model with the change-trigger clauses kept",
  },
  v3: {
    name: "aa_demo v3",
    document: "MODEL.v3.dsl",
    given: "the same repository, plus the Feature Model as a graph DSL under the same 15,000-byte budget",
  },
  /* The same graph as v3, encoded as TOON. v3 differed from every other arm in two
     variables at once — what it says and how it is written — so its result could
     be attributed to neither. This holds the content fixed and changes only the
     encoding, which makes v3.1 against v2.1 a clean question: at one budget and
     one format, is it worth more to connect the files or to describe them? */
  v31: {
    name: "aa_demo v3.1",
    document: "MODEL.v31.toon",
    given: "the same repository, plus the Feature Model as a graph in TOON under the same budget",
  },
  /* The strongest candidate under the product's 15 KB ceiling: v2.1's file-level,
     meaning-first shape, with its remaining allowance spent on longer clauses and
     no graph to provoke extra reasoning. */
  v4: {
    name: "aa_demo v4",
    document: "MODEL.v4.toon",
    given: "the same repository, plus the meaning-rationed Feature Model under a 15,000-byte budget",
  },
  /* Half the budget. Five documents at 15 KB and one at 58 KB land in a 6.1 pp
     band, so the ceiling has never been shown to bind downward — 8,000 bytes is
     the first point that could show it. It names the same 60 files as v2 and pays
     for that by dropping the notes that only describe a file an ordinary search
     already reaches. */
  v5: {
    name: "aa_demo v5",
    document: "MODEL.v5.toon",
    given: "the same repository, plus the Feature Model under an 8,000-byte budget",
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
