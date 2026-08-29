/**
 * Version five: the same feature at half the budget.
 *
 * v2 and its siblings hold 15,000 bytes; this one holds 8,000, and the halving is
 * the whole experiment. At that price a document cannot merely be written more
 * tightly, because there is nothing left to write more tightly — v2's text repeats
 * no six-word phrase at all, and every four-word phrase repeated anywhere in it
 * accounts for 73 bytes of 6,831. Compression cannot pay for this. Only a
 * different decision about what to say can.
 *
 * Two reductions live here; the other two are `render-paths.mjs`, which chooses a
 * cheaper table, and the caller, which stops writing `entryPoints`.
 *
 * 1. **A note that only describes its file is dropped.** v2 gives all 60 files a
 *    `why`. Of the 51 an ordinary search for this feature already returns, 15 say
 *    *when* the file changes and the rest say what it is — 3,549 bytes restating
 *    what opening the file would say. Those files keep their path and lose their
 *    prose. `files` is that list, `notes` is every file with something a search
 *    will not hand over; together they name all 60 and neither writes a path the
 *    other already wrote.
 *
 * 2. **`scope` is dropped from a checked list.** It restates in English the path
 *    arguments of the command printed beside it, and the command is the half a
 *    reader can run.
 *
 * What is deliberately not cut: no file. The answer an arm gives is a list of
 * paths, so a path removed can only cost recall — every reduction takes prose.
 *
 * v5 is a budget point, not a controlled sibling of v2: it changes four things at
 * once and a difference against v2 cannot be attributed to any one of them. At
 * 8,000 bytes no configuration changes one variable and still fits.
 *
 * Nothing under `bench/` was read to write this module — not a report, not a
 * ground truth. Every threshold comes from the byte accounting of the document
 * itself, set out in full in `.ai/DECISIONS.md`, 2026-08-29.
 */

/**
 * The budget, held on both encodings.
 *
 * v2 and v4 budget the compact JSON; v3 budgets the form its arm is handed. At
 * 15,000 the two readings differ by more than a tenth of the document, and v5 is
 * the version where that gap stops being ignorable — so it is asserted on the
 * JSON *and* on the TOON, and "8k" is then true of every file on disk rather
 * than of whichever one was measured.
 */
import { directoryTable, expandPaths, expandWith } from "./render-paths.mjs";

export const VERSION_FIVE_BUDGET_BYTES = 8_000;

/** How much `why` a file is worth, in characters, by whether search reaches it. */
const UNREACHABLE = 165;
const REACHABLE = 76;

/** How many sentences a file no search reaches may keep. */
const UNREACHABLE_SENTENCES = 2;

/** Sections whose rows carry a source location, as `render-compact.mjs` names them. */
const LOCATED = ["components", "conditions", "state", "dependencies", "contracts", "sideEffects"];

/**
 * A clause that says *when* a file changes, or what breaks if it does not.
 *
 * The rule v2.1 uses to choose a sentence, used here for a second decision:
 * whether a note is worth any bytes at all. A note that never states a condition
 * is a description, and a file is its own description.
 */
const STATES_A_TRIGGER =
  /\b(when|whenever|if |must |any change|changing|adding|every new|kept in sync|in sync|mirror|forget|breaks|stale|so that)/i;

/**
 * A note, cut into sentences, losing nothing.
 *
 * The obvious form — `text.match(/[^.]+\.(?:\s|$)/g)` — is what v2, v2.1, v3 and
 * v4 use, and it silently drops the opening of any note containing a period that
 * is not a sentence end. `[^.]+` cannot cross the dot in `TaskSchedule.active`,
 * `Date.now()` or `Intl.supportedValuesOf`, so the match starts at the *next*
 * candidate and everything before it is discarded with no error. On this model
 * that is 9 notes of 122: the reader is handed "active must be true." where the
 * model says "Both TaskSchedule.active and TaskScheduleInstance.active must be
 * true."
 *
 * Splitting on the boundary instead, and keeping every character between
 * boundaries, cannot drop text — the parts concatenate back to the input.
 */
const split = (text) => {
  const parts = [];
  let start = 0;
  for (const boundary of text.matchAll(/\.(?=\s|$)/g)) {
    parts.push(text.slice(start, boundary.index + 1));
    start = boundary.index + 1;
  }
  if (start < text.length) parts.push(text.slice(start));
  return parts.filter((part) => part.trim());
};

/** A last resort for a clause longer than its ration: cut on a word, and say so. */
const clip = (text, limit) => {
  if (text.length <= limit) return text;
  const cut = text.lastIndexOf(" ", limit);
  return `${text.slice(0, cut > 0 ? cut : limit).trim()}…`;
};

/**
 * Every file the feature is made of, each with whatever the sections say about it.
 *
 * Read from the compacted document rather than the stored feature, so v5 is shown
 * exactly what v2 was shown and the two differ in what they keep.
 */
function filesOf(compact, long) {
  const files = new Map();
  const add = (path, note) => {
    const full = long(path);
    const entry = files.get(full) ?? { full, notes: [] };
    if (note) entry.notes.push(note);
    files.set(full, entry);
  };
  for (const section of LOCATED) for (const row of compact[section] ?? []) if (row.file) add(row.file, row.note);
  /* An entry point with no element of its own would otherwise be the one kind of
     file the document names nowhere, now that there is no entry-point section. */
  for (const entry of compact.entryPoints ?? []) if (entry.file) add(entry.file, null);
  return [...files.values()];
}

const HOW_TO_READ =
  "`dN/name` is `name` appended to `dN` in `directories`; expand it before naming a file. `files` and " +
  "`notes` together are every file of this feature; no path is in both. A file is in `notes` because a " +
  "search for this feature misses it, or because it changes for a reason it does not state. `|` separates " +
  "a list.";

/**
 * The document, under budget.
 *
 * `unreachable` is the set of real paths the feature's own search does not find,
 * which the caller computes with `filesFoundBySearch` — this module never touches
 * the repository, so it stays testable without a checkout of the subject.
 */
export function versionFiveFeatureData(compact, unreachable, { commit = null } = {}) {
  const long = expandWith(compact.directories ?? []);
  const entries = filesOf(compact, long);
  const { rows, shorten } = directoryTable(entries.map((entry) => entry.full));
  const listed = new Set(entries.map((entry) => entry.full));

  const noted = [];
  const plain = [];
  for (const entry of entries) {
    const missed = unreachable.has(entry.full);
    const text = entry.notes.join(" ");
    /* A file no search reaches earns a note whatever the note says: the reader
       has no other route to the file. A file a search reaches earns one only for
       saying when it changes. */
    const kept = missed
      ? split(text).slice(0, UNREACHABLE_SENTENCES)
      : split(text).filter((part) => STATES_A_TRIGGER.test(part)).slice(0, 1);
    const why = clip(kept.join("").trim(), missed ? UNREACHABLE : REACHABLE);
    (why ? noted : plain).push({ file: shorten(entry.full), why });
  }

  return {
    feature: compact.feature,
    purpose: split(compact.purpose ?? "").slice(0, 1).join("").trim(),
    howToRead: HOW_TO_READ,
    verification: `Checked against ${commit ?? "the commit this model declares"}: every path below occurs in the source.`,
    directories: rows,
    files: plain.map((entry) => entry.file).join("|"),
    notes: noted.map(({ file, why }) => ({ file, why })),
    /* A checked list repeats paths the file list already carries; only what it
       adds is worth its bytes. The claim itself is the command. */
    completeLists: (compact.completeLists ?? []).map((claim) => ({
      over: claim.over,
      command: claim.command,
      alsoCovers: claim.files
        .split("|")
        .filter((file) => !listed.has(long(file)))
        .map((file) => shorten(long(file)))
        .join("|"),
    })),
  };
}

/**
 * The paths this document names, expanded by the rule `howToRead` states — so the
 * caller can assert the document still names the files the model does.
 */
export const expandVersionFive = (five) =>
  expandPaths(five.directories, [
    ...five.files.split("|").filter(Boolean),
    ...five.notes.map((note) => note.file),
  ]);

export const encodeVersionFive = (five) => JSON.stringify(five);
