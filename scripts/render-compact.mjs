/**
 * The same facts, written to cost fewer tokens.
 *
 * Separated from render-data.mjs because the two change for different reasons:
 * that module changes when the model gains or loses a fact, this one when what
 * a token costs changes. Keeping them together would have meant editing the
 * composition of the document every time the encoding was tuned, which is how a
 * fact quietly goes missing during what was meant to be a saving.
 *
 * Two reductions, both reversible by reading the document alone.
 *
 * The first is that a directory used more than once is written once, in a table,
 * and its rows carry `dN/name`. Nearly every path in this model shares a prefix
 * with another — 37 of them sit under `apps/webapp/app/v3/services` in the
 * larger feature — and render-elements.mjs already made this trade for the
 * Markdown rendering on the same reasoning: a full path is recovered by
 * concatenation rather than guesswork.
 *
 * The second is that a list is written as its values joined by `|`. This is the
 * one that matters, and not for the characters it saves directly: TOON prints a
 * uniform array of objects as one header and one line per row, and a single
 * nested array anywhere in that array costs the whole section that form. Four
 * sections were paying it. `|` is safe rather than merely convenient — flow ids
 * are constrained by the schema to `^[a-z0-9]+(-[a-z0-9]+)*$`, paths cannot
 * contain it, and no element name in either checked-in model does.
 *
 * The cost is that the document now needs a sentence explaining how to read it,
 * and that sentence is written into the document rather than assumed, because
 * an agent is handed the document and nothing else.
 *
 * Both reductions are checked by undoing them. `expandFeatureData` is the rule
 * `howToRead` states, written as code, and nothing is returned unless it
 * reproduces the input exactly. That check is here rather than in the caller
 * because the caller cannot do it: render-model.mjs round-trips the *encoders*
 * against the already-compacted object, so everything this module does sat
 * between two checks and inside neither. What that gap let through is on the
 * record — the first version of this module dropped `flowCount` from every
 * shared-element row while its own commit message said nothing was dropped.
 */

/** Sections whose rows carry a source location. */
const LOCATED = ["components", "conditions", "state", "dependencies", "contracts", "sideEffects"];

const HOW_TO_READ =
  "A path written `dN/name` is `name` inside the directory `dN` names in " +
  "`directories`; expand it to the full repository path before naming the file. " +
  "Paths not written that way are already complete. Values joined by `|` are lists.";

/* The same sentence with the half that no longer applies removed, rather than
   the same sentence describing a table the document does not carry. */
const HOW_TO_READ_WITHOUT_PATHS = "Every path is written in full. Values joined by `|` are lists.";

/**
 * The directory a path sits in, or null for a file at the repository root.
 *
 * Null rather than `""`: a bare `slice(0, lastIndexOf("/"))` returns `-1` for a
 * root file and silently chops its last character, so `package.json` would be
 * tabled under the directory `package.jso` and rendered as `d1/n`. No model
 * declares a root-level file today, which is the only reason that never shipped.
 */
const directoryOf = (path) => {
  const cut = path.lastIndexOf("/");
  return cut === -1 ? null : path.slice(0, cut);
};

/** Every path the document states, wherever it states it. */
function pathsIn(data) {
  const paths = [];
  for (const section of LOCATED) for (const row of data[section] ?? []) if (row.file) paths.push(row.file);
  for (const test of data.tests ?? []) if (test.file) paths.push(test.file);
  for (const entry of data.entryPoints ?? []) if (entry.file) paths.push(entry.file);
  for (const claim of data.completeLists ?? []) paths.push(...claim.files);
  return paths;
}

/**
 * Directory ids for the directories that repeat, in order of first appearance.
 *
 * A directory used once is left alone: tabling it spends a row and an id to save
 * nothing, and every id an agent has to resolve is a chance to resolve it wrong.
 */
function directoryTable(paths) {
  const counted = new Map();
  for (const path of paths) {
    const directory = directoryOf(path);
    if (directory === null) continue;
    counted.set(directory, (counted.get(directory) ?? 0) + 1);
  }
  const repeated = [...counted].filter(([, count]) => count > 1).map(([directory]) => directory);
  return new Map(repeated.map((directory, index) => [directory, `d${index + 1}`]));
}

const shorten = (ids) => (path) => {
  const directory = directoryOf(path);
  const id = directory === null ? undefined : ids.get(directory);
  return id ? `${id}/${path.slice(directory.length + 1)}` : path;
};

/** A list as the document writes it, and back. An empty list is `""`, not `[""]`. */
const join = (values) => values.join("|");
const split = (text) => (text === "" ? [] : text.split("|"));

/** `dN/name` back to the path it names, by the rule `howToRead` states. */
const lengthen = (directories) => (path) => {
  const cut = path.indexOf("/");
  if (cut === -1) return path;
  const directory = directories.get(path.slice(0, cut));
  return directory === undefined ? path : `${directory}/${path.slice(cut + 1)}`;
};

/**
 * The document as data, with lists flattened and — unless asked otherwise —
 * paths shortened.
 *
 * The two reductions are separable because they answer different questions.
 * Flattening is about TOON's tabular form and is worth roughly a tenth of the
 * document. Abbreviating paths saves rather more, but it hands the agent a
 * indirection to resolve on a task whose whole question is *name the files that
 * must change* — and no measurement says what that costs. `abbreviatePaths:
 * false` renders the same facts with every path written out, so the two can be
 * compared instead of argued about.
 *
 * Rows are rebuilt by spreading the original and replacing the fields that
 * change, never by naming the fields to keep. Naming them is what dropped
 * `flowCount`: a row gained a field upstream and this module, listing two of its
 * three, silently stopped carrying it.
 */
export function compactFeatureData(data, { abbreviatePaths = true } = {}) {
  const ids = abbreviatePaths ? directoryTable(pathsIn(data)) : new Map();
  const short = shorten(ids);

  const compact = {};
  for (const [key, value] of Object.entries(data)) {
    compact[key] = value;
    if (key === "purpose") compact.howToRead = ids.size ? HOW_TO_READ : HOW_TO_READ_WITHOUT_PATHS;
    if (key === "verification" && ids.size) {
      compact.directories = [...ids].map(([dir, id]) => ({ id, dir }));
    }
  }

  for (const section of LOCATED) {
    compact[section] = compact[section]?.map((row) => ({ ...row, file: row.file ? short(row.file) : row.file }));
  }
  compact.entryPoints = compact.entryPoints?.map((entry) => ({ ...entry, file: entry.file ? short(entry.file) : entry.file }));

  compact.sharedAcrossFlows = compact.sharedAcrossFlows?.map((row) => ({ ...row, flows: join(row.flows) }));
  compact.flows = compact.flows?.map((flow) => ({ ...flow, leavesBehind: join(flow.leavesBehind) }));
  compact.tests = compact.tests?.map((test) => ({ ...test, file: short(test.file), covers: join(test.covers) }));
  compact.completeLists = compact.completeLists?.map((claim) => ({
    ...claim,
    files: join(claim.files.map(short)),
  }));

  assertReversible(data, compact);
  return compact;
}

/**
 * The compacted document back as the data it was made from.
 *
 * This is `howToRead` as code. Until it existed the expansion rule had no
 * executed implementation anywhere: the benchmark reads file lists from the
 * model rather than from the rendered document, precisely so it would not have
 * to write this a second time. A rule nothing runs is a rule nothing checks.
 */
export function expandFeatureData(compact) {
  const directories = new Map((compact.directories ?? []).map(({ id, dir }) => [id, dir]));
  const long = lengthen(directories);

  const data = {};
  for (const [key, value] of Object.entries(compact)) {
    if (key === "howToRead" || key === "directories") continue;
    data[key] = value;
  }

  for (const section of LOCATED) {
    data[section] = data[section]?.map((row) => ({ ...row, file: row.file ? long(row.file) : row.file }));
  }
  data.entryPoints = data.entryPoints?.map((entry) => ({ ...entry, file: entry.file ? long(entry.file) : entry.file }));

  data.sharedAcrossFlows = data.sharedAcrossFlows?.map((row) => ({ ...row, flows: split(row.flows) }));
  data.flows = data.flows?.map((flow) => ({ ...flow, leavesBehind: split(flow.leavesBehind) }));
  data.tests = data.tests?.map((test) => ({ ...test, file: long(test.file), covers: split(test.covers) }));
  data.completeLists = data.completeLists?.map((claim) => ({
    ...claim,
    files: split(claim.files).map(long),
  }));

  return data;
}

/**
 * Refuse to compact anything that cannot be expanded back.
 *
 * Key order is compared too, for the same reason render-model.mjs compares it on
 * the encodings: a document whose fields have quietly reordered is a document
 * two runs cannot be compared across.
 */
function assertReversible(data, compact) {
  const expanded = expandFeatureData(compact);
  if (JSON.stringify(expanded) === JSON.stringify(data)) return;
  const lost = Object.keys(data).filter((key) => JSON.stringify(expanded[key]) !== JSON.stringify(data[key]));
  throw new Error(
    `compaction is not reversible; ${lost.length ? `these do not survive it: ${lost.join(", ")}` : "the shape changed"}`
  );
}
