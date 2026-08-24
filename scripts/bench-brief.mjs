/**
 * What an arm is told: the task, the document if it gets one, and the contract
 * its answer must follow.
 *
 * This is the treatment. The two arms are meant to differ in exactly one thing —
 * whether a Feature Model is in the prompt — so every other word here is held
 * still, and a word that changes changes what was measured.
 *
 * Held in one module because two callers need the same answer: bench-run.mjs to
 * hand the prompt over, bench-sweep.mjs to decide whether a stored run was made
 * against the prompt that exists now. bench-document.mjs exists for the same
 * reason one level down, after a sweep skipped every cell it had been started to
 * re-measure.
 */
import { createHash } from "node:crypto";

/**
 * Identical for both arms. Without a fixed shape the answers have to be read
 * and interpreted, and an experiment scored by its author's interpretation is
 * not an experiment.
 */
const ANSWER_CONTRACT = `
Answer as an engineer handed this task who must say where the change belongs.
Do not modify any code.

End your reply with these two blocks and nothing after them:

FILES:
<one repository-relative path per line, only files that must change>
SYMBOLS:
<one path:symbolName per line, naming the function, method or class in each file>
`.trim();

/* Naming what was checked, rather than asserting the document is good. An
   earlier wording — "every reference in it was checked" — was true and did
   nothing: 25 of the 26 files this arm opened were ones the document had already
   named, so it was re-deriving what it had been given. An arm that cannot tell a
   checked claim from an unchecked one has to check everything.

   What it must not say is who wrote it. This paragraph claimed the document was
   "built by hand" until 2026-08-24, and that was both false — it was generated
   from a template and then corrected against the checkers — and, worse, load
   bearing: authorship is a reason to trust, offered to the one party whose trust
   is the quantity under measurement. Only what was mechanically verified belongs
   here, because only that is something the arm could have checked itself.

   It also has to say what the document leaves out, and why. The document omits
   whatever a plain search returns, which means an arm that reads it as a
   complete inventory would conclude the omitted files are not part of the
   feature. That is the one misreading this wording has to prevent.

   It names no heading. Both document arms are handed this identical paragraph,
   and one of them is handed a document with no headings at all — a preamble
   that pointed at a section only one arm can see would be a second difference
   between them, silently added to the one under measurement. */
const documentPreamble = (feature) =>
  `A Feature Model for this repository's ${feature} feature follows.\n\n` +
  "It is machine-checked against the commit you are working at: every file it " +
  "names was confirmed to exist, every anchor string was confirmed to occur in " +
  "the file it is given for, and each list the document states as complete was " +
  "re-derived by running the command printed beside it and comparing. The " +
  "document is not written at all when any of that fails. So a file and anchor " +
  "from it does not need opening to confirm it is right, and a list it states " +
  "as complete does not need a search to confirm nothing was missed.\n\n" +
  "It is deliberately not an inventory. Anything a plain search for the " +
  "feature's own vocabulary already returns has been left out of it, unless it " +
  "carried something that search does not give. A file missing from this " +
  "document is therefore not evidence that the file is outside the feature — it " +
  "is likely a file you are expected to find yourself. Search the repository as " +
  "you normally would, and use the document for what search cannot tell you.";

/** The whole prompt for one cell. `document` is null for an arm that gets none. */
export function buildPrompt(task, document) {
  const parts = [task.statement];
  if (document) parts.push(documentPreamble(task.feature), document.text);
  parts.push(ANSWER_CONTRACT);
  return parts.join("\n\n---\n\n");
}

/**
 * How one prompt is told from another. Stored on every run so that editing any
 * part of the brief — the contract, the preamble, the document — invalidates the
 * cells that were run against the old one, instead of leaving them looking
 * complete.
 */
export const promptSha256 = (prompt) =>
  createHash("sha256").update(prompt).digest("hex").slice(0, 12);
