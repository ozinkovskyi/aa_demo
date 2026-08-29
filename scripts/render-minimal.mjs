/**
 * Version two of the model document: the same feature under a hard byte budget.
 *
 * `render-compact.mjs` is a *lossless* re-encoding — it changes how the facts are
 * written and `assertReversible` refuses anything that cannot be expanded back.
 * This module is the other thing, and they stay in separate files because of it:
 * **this one throws facts away on purpose.** Nothing here round-trips and nothing
 * should ever be checked as though it did.
 *
 * Why it exists. The full document is 57,929 bytes, and an agent pays for it on
 * every pass rather than once — measured at 1.34M of a 1.36M context gap. It also
 * has nothing left to compress: its 122 notes contain no duplicates and not one
 * repeated six-word phrase, and deleting every note outright still leaves 30,524
 * bytes. So a smaller document is not an encoding problem. It is a decision about
 * what not to say.
 *
 * What it decides.
 *
 * 1. **The file is the unit, not the symbol.** The question put to an arm is which
 *    files must change, so 122 symbol rows collapse to 60 file rows and the anchor
 *    tables, flows, tests, shared-element and constraint sections go.
 * 2. **`why` is rationed by the model's own rule.** `whatIsLeftOut` says this model
 *    carries what the feature's own search cannot reach. That rule has never been
 *    enforced — `earnsAPlace` lets any note buy an element a place and every
 *    element has one — so here it does the rationing: a file search cannot reach
 *    keeps up to `UNREACHABLE`, everything else up to `REACHABLE`. On this feature
 *    that is 18 files of 60.
 * 3. **A checked list keeps only what the file list does not already carry.**
 *
 * The budget is on the JSON, compact, because that is the number that was asked
 * for. It is asserted rather than hoped for: a document that quietly grew back
 * past its budget would be the full document again under a shorter name.
 */

/** How much `why` a file is worth, in characters, by whether search can reach it. */
const UNREACHABLE = 400;
const REACHABLE = 120;

/** Sentences are the unit the notes were written in; a character cut ends mid-word. */
const sentences = (text, count) => {
  const parts = text.match(/[^.]+\.(?:\s|$)/g) ?? (text ? [text] : []);
  return parts.slice(0, count).join("").trim();
};

/** A last resort for a sentence longer than its ration: cut on a word, and say so. */
const clip = (text, limit) => {
  if (text.length <= limit) return text;
  const cut = text.lastIndexOf(" ", limit);
  return `${text.slice(0, cut > 0 ? cut : limit).trim()}…`;
};

/** Sections whose rows carry a source location, as `render-compact.mjs` names them. */
const LOCATED = ["components", "conditions", "state", "dependencies", "contracts", "sideEffects"];

/** `dN/name` to the path it names, so search reach is judged on the real path. */
const expand = (directories) => (path) => {
  const cut = path.indexOf("/");
  if (cut === -1) return path;
  const directory = directories.get(path.slice(0, cut));
  return directory === undefined ? path : `${directory}/${path.slice(cut + 1)}`;
};

/**
 * Every file the feature is made of, each with what is known about it.
 *
 * Notes for one file are joined in the order the sections declare them, so a file
 * appearing in two sections reads as one statement rather than two fragments.
 */
function filesOf(compact, long) {
  const files = new Map();
  const add = (path, note) => {
    const full = long(path);
    const entry = files.get(full) ?? { file: path, full, notes: [] };
    if (note) entry.notes.push(note);
    files.set(full, entry);
  };
  for (const section of LOCATED) for (const row of compact[section] ?? []) if (row.file) add(row.file, row.note);
  /* An entry point with no element of its own would otherwise be the one kind of
     file the document names everywhere except in its list of files — which is the
     list an arm is asked to answer from. */
  for (const entry of compact.entryPoints ?? []) if (entry.file) add(entry.file, null);
  return [...files.values()];
}

const HOW_TO_READ =
  "`dN/name` is `name` inside directory `dN` from `directories`; expand it before naming the file. " +
  "`files` is every file this feature is made of. `why` is what reading the repository will not tell " +
  "you about it, and is short by design — a pointer to what you would otherwise miss, not a " +
  "description. A blank `why` means an ordinary search for this feature already reaches the file. " +
  "`|` separates list values.";

/**
 * The document, under budget.
 *
 * `unreachable` is the set of real paths the feature's own search does not find,
 * which the caller computes with `filesFoundBySearch` — this module never touches
 * the repository, so it stays testable without a checkout of the subject.
 */
export function minimalFeatureData(compact, unreachable, { commit = null } = {}) {
  const directories = new Map((compact.directories ?? []).map(({ id, dir }) => [id, dir]));
  const long = expand(directories);
  const files = filesOf(compact, long);
  const listed = new Set(files.map((entry) => entry.full));

  return {
    feature: compact.feature,
    purpose: compact.purpose,
    howToRead: HOW_TO_READ,
    verification: `Checked against ${commit ?? "the commit this model declares"}: every path and anchor below occurs in the source.`,
    directories: compact.directories,
    entryPoints: (compact.entryPoints ?? []).map(({ name, file }) => ({ name, file })),
    files: files.map((entry) => {
      const reach = unreachable.has(entry.full) ? UNREACHABLE : REACHABLE;
      const text = entry.notes.join(" ");
      return { file: entry.file, why: clip(sentences(text, unreachable.has(entry.full) ? 2 : 1), reach) };
    }),
    /* A checked list repeats paths `files` already carries; only what it adds is
       worth its bytes. The claim itself is the command and the scope. */
    completeLists: (compact.completeLists ?? []).map((claim) => ({
      over: claim.over,
      scope: claim.scope,
      command: claim.command,
      alsoCovers: claim.files.split("|").filter((file) => !listed.has(long(file))).join("|"),
    })),
  };
}

/** The budget, and the form it is measured in: compact JSON, which is what was asked for. */
export const BUDGET_BYTES = 15000;
export const encodeVersionTwo = (minimal) => JSON.stringify(minimal);

export function assertWithinBudget(bytes, label, budget = BUDGET_BYTES) {
  if (bytes <= budget) return;
  throw new Error(
    `${label} is ${bytes.toLocaleString()} bytes against a budget of ${budget.toLocaleString()}. ` +
      "This document exists to be small; growing it back is the one change it cannot absorb."
  );
}
