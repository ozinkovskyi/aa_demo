/**
 * What a plain search already gives, and therefore what a model need not say.
 *
 * This exists because of a measurement. Nineteen pull requests that trigger.dev's
 * own engineers titled as schedule work were taken as the boundary of the
 * feature — 51 source files. Against that boundary, one `git grep -il` on the
 * feature's own vocabulary returned 276 files at 12% precision and 68% recall;
 * the hand-built model returned 56 files at 30% precision and 33% recall. The
 * model was more precise and less complete, which is worth knowing. But the
 * number that decided this module is smaller and harder: **51 of the model's 56
 * files were in the search's output already.**
 *
 * So most of the index was a slower copy of a command the reader can run. An
 * element earns a place in the rendered document only by carrying something
 * that command does not return: a note, a file the search never surfaces, or
 * membership in a list checked to be exhaustive. Entry points are kept whatever
 * they carry, because the document names them in a section of their own and a
 * name with nowhere to go is worse than no section.
 *
 * Taking part in a flow was tried as a fourth reason and dropped: 127 edges
 * reach nearly all 114 elements, so it kept everything and filtered nothing.
 * The order and the cause a flow carries are already printed under "Flows";
 * being an endpoint of an edge says nothing about whether a search can find
 * the file.
 *
 * The rule is deliberately about the document, not about the model. The model
 * keeps every element, because the checks need them and because what a search
 * happens to reach today is not a fact about the feature.
 */
import { execFileSync } from "node:child_process";

/**
 * The files one search on the feature's own vocabulary returns.
 *
 * Tests are excluded because they are listed in the model by file anyway, and
 * `-l` gives paths rather than matches, which is all that is compared here.
 */
export function filesFoundBySearch(feature, repositoryRoot) {
  const pattern = feature.searchTerms.join("|");
  try {
    const output = execFileSync(
      "git",
      ["grep", "-il", "-E", pattern, "--", ":(glob)**/*.ts", ":(glob)**/*.tsx", ":!*.test.*", ":!*/test/*"],
      { cwd: repositoryRoot, encoding: "utf8" }
    );
    return new Set(output.split("\n").filter(Boolean));
  } catch (error) {
    // Exit 1 means the search matched nothing, which is an answer: no file in
    // the repository mentions the feature, so nothing can be left out for
    // being findable. Anything else is a broken search and must not be read as
    // "everything earns its place".
    if (error.status === 1) return new Set();
    throw error;
  }
}

/**
 * How much of what the model declares a search would have handed over anyway.
 *
 * Printed in the document because it is the document's own justification, and
 * because a reader can check it in one command. Computed rather than written
 * down: it was 51 of 56 when the rule was decided, and a number frozen into
 * prose is a claim that stops being true without anyone noticing.
 */
export function declaredFilesAlsoFound(index, found) {
  const declared = new Set();
  for (const item of index.values()) if (item.file) declared.add(item.file);
  let alsoFound = 0;
  for (const file of declared) if (found.has(file)) alsoFound++;
  return { declared: declared.size, alsoFound };
}

/**
 * The ids worth printing, and why each one is.
 *
 * The reason is returned rather than discarded so the document can say it. A
 * reader who is told a file is one a search never surfaces knows why it is in
 * front of them, and can check the claim with the search itself.
 */
export function earnsAPlace(feature, index, found) {
  const claimed = new Set((feature.completeness ?? []).flatMap((claim) => claim.files));
  const entryPoints = new Set(feature.entryPoints ?? []);

  const kept = new Map();
  for (const [id, item] of index) {
    const reasons = [];
    if (item.file && !found.has(item.file)) reasons.push("no search finds it");
    if (item.note) reasons.push("note");
    if (item.file && claimed.has(item.file)) reasons.push("in a checked list");
    if (entryPoints.has(id)) reasons.push("entry point");
    if (reasons.length) kept.set(id, reasons);
  }
  return kept;
}
