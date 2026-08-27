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
 */

/** Sections whose rows carry a source location. */
const LOCATED = ["components", "conditions", "state", "dependencies", "contracts", "sideEffects"];

const HOW_TO_READ =
  "A path written `dN/name` is `name` inside the directory `dN` names in " +
  "`directories`; expand it to the full repository path before naming the file. " +
  "Paths not written that way are already complete. Values joined by `|` are lists.";

const directoryOf = (path) => path.slice(0, path.lastIndexOf("/"));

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
    counted.set(directory, (counted.get(directory) ?? 0) + 1);
  }
  const repeated = [...counted].filter(([, count]) => count > 1).map(([directory]) => directory);
  return new Map(repeated.map((directory, index) => [directory, `d${index + 1}`]));
}

const shorten = (ids) => (path) => {
  const id = ids.get(directoryOf(path));
  return id ? `${id}/${path.slice(directoryOf(path).length + 1)}` : path;
};

/** The document as data, with paths shortened and lists flattened. */
export function compactFeatureData(data) {
  const ids = directoryTable(pathsIn(data));
  const short = shorten(ids);

  const compact = {};
  for (const [key, value] of Object.entries(data)) {
    compact[key] = value;
    if (key === "purpose") compact.howToRead = HOW_TO_READ;
    if (key === "verification") {
      compact.directories = [...ids].map(([dir, id]) => ({ id, dir }));
    }
  }

  for (const section of LOCATED) {
    compact[section] = compact[section]?.map((row) => ({ ...row, file: row.file ? short(row.file) : row.file }));
  }
  compact.entryPoints = compact.entryPoints?.map((entry) => ({ ...entry, file: entry.file ? short(entry.file) : entry.file }));

  compact.sharedAcrossFlows = compact.sharedAcrossFlows?.map(({ element, flows }) => ({ element, flows: flows.join("|") }));
  compact.flows = compact.flows?.map((flow) => ({ ...flow, leavesBehind: flow.leavesBehind.join("|") }));
  compact.tests = compact.tests?.map((test) => ({ file: short(test.file), covers: test.covers.join("|") }));
  compact.completeLists = compact.completeLists?.map((claim) => ({
    ...claim,
    files: claim.files.map(short).join("|"),
  }));

  return compact;
}
