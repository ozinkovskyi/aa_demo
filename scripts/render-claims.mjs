/**
 * What a rendered document says about its own verification.
 *
 * Two paragraphs, shared by every rendering of a feature. They live here rather
 * than inside the renderer that first needed them because they are the
 * load-bearing text of the whole experiment: an arm that believes them stops
 * searching, and an arm that does not re-derives everything it was handed. A
 * second rendering carrying its own copy of this wording would be a second
 * treatment introduced without anyone saying so.
 *
 * Both are therefore worded to hold whatever shape the document takes. Neither
 * may name a heading — the flat rendering has none.
 */

/** What was re-checked when the document was written, and what a later commit invalidates. */
export const verificationClaim = (model, checked) =>
  `\`${model.repository}\` at \`${model.commit}\` — re-checked when this was ` +
  `written: ${checked.resolved} references resolve, ${checked.anchorsChecked} ` +
  `anchors occur in the file named, ${checked.claims} completeness claim(s) ` +
  "re-derived. Each element is located by a string to search for rather than " +
  "a line number, so it stays findable as the code moves. Two things do not: " +
  "the file lists stated as complete, and the fact that every file named still " +
  "exists. If `git rev-parse --short HEAD` differs from above, treat those two " +
  "as unchecked and the rest as still worth using.";

/** What a plain search already returns, and therefore what the document leaves out. */
export const searchReachClaim = (feature, reach) =>
  `\`git grep -il -E '${feature.searchTerms.join("|")}'\` returns ` +
  `${reach.found.size} files in this repository, and ${reach.alsoFound} of ` +
  `the ${reach.declared} this model declares were among them. So a file that ` +
  "search already finds, and that carries nothing beyond being found, is left " +
  "out here rather than repeated. What remains is what the search misses, what " +
  "the code does not say, and what a checked list contains.";
