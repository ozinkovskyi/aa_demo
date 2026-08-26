/**
 * Check a Feature Model against the repository it describes.
 *
 * Split from validate-model.mjs, which checks the model against itself — ids,
 * fields, edges landing on declared elements. That follows the schema. This
 * follows the source: where evidence lives, whether an anchor still occurs in
 * the file, what a claim of completeness is worth. Two reasons to change, two
 * modules.
 *
 * These are the checks that matter most. A model whose references have rotted
 * is worse than no model: it reads as authoritative and sends a reader to the
 * wrong place.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { existingPathInside } from "./safe-path.mjs";

/** Collects what went wrong, so a caller decides what to do about it. */
export function createReport() {
  const problems = [];
  return { problems, fail: (message) => problems.push(message) };
}

/**
 * Every section whose entries can carry a `file`.
 *
 * Held here rather than passed in: which sections have evidence is a fact
 * about evidence, and when two callers each supplied their own list they
 * disagreed — the rendered document claimed 114 references checked while the
 * validator reported 130, because one of them had left out the tests.
 */
const EVIDENCE_SECTIONS = [
  "components", "conditions", "state",
  "dependencies", "contracts", "sideEffects", "tests",
];

/**
 * Every file must exist, and every anchor must occur in the file it names.
 *
 * This used to check line ranges, and the change is the single largest
 * maintenance saving the model has had. Moving one model nine days back
 * through its own history broke 36 of 82 ranges — while the code they pointed
 * at had not moved at all, only its line numbers had. The same move broke 5
 * anchors. A range also has to be re-derived on every commit, which is what
 * made the model commit-locked; an anchor holds wherever the symbol holds.
 */
export function checkEvidence(feature, repositoryRoot, report) {
  let resolved = 0;
  let anchorsChecked = 0;

  for (const section of EVIDENCE_SECTIONS) {
    for (const item of feature[section] ?? []) {
      if (!item.file) continue;
      let absolute;
      try {
        absolute = existingPathInside(repositoryRoot, item.file, `${item.id} file`);
      } catch (error) {
        report.fail(`${item.id}: ${error.message}`);
        continue;
      }
      resolved++;
      if (!item.anchor) continue;

      anchorsChecked++;
      if (!readFileSync(absolute, "utf8").includes(item.anchor)) {
        report.fail(`${item.id}: "${item.anchor}" does not occur in ${item.file}`);
      }
    }
  }
  return { resolved, anchorsChecked };
}

/**
 * Re-derive every list the model claims is exhaustive.
 *
 * This is the check that lets a reader stop searching. A claim of completeness
 * is worth more than any other line in the model when it holds, and worse than
 * silence when it does not — so it is never taken on trust: the command that
 * produced the list is run again and the answer compared, in both directions.
 * A file the command finds but the model does not claim means the model has
 * fallen behind the code, which is the failure that matters more.
 *
 * Only the small `git grep` grammar used by the models is accepted. Arguments
 * are parsed here and passed directly to Git: pathspecs reach it unchanged,
 * while shell operators and Git options that launch another program never do.
 */
function gitGrepArguments(command) {
  const words = [];
  let word = "";
  let quote = null;
  let started = false;
  for (const character of command) {
    if (quote) {
      if (character === quote) quote = null;
      else word += character;
    } else if (character === "'" || character === '"') {
      quote = character;
      started = true;
    } else if (/\s/.test(character)) {
      if (started) words.push(word);
      word = "";
      started = false;
    } else if ("\\;&|`$<>()".includes(character)) {
      throw new Error(`unsupported shell character "${character}"`);
    } else {
      word += character;
      started = true;
    }
  }
  if (quote) throw new Error("unterminated quote");
  if (started) words.push(word);

  if (words[0] !== "git" || words[1] !== "grep") throw new Error("only git grep is allowed");
  const separator = words.indexOf("--", 2);
  if (separator < 3) throw new Error("git grep must contain a pattern followed by --");
  const beforePattern = words.slice(2, separator - 1);
  if (beforePattern.some((option) => !["-l", "-i", "-E"].includes(option))) {
    throw new Error("only -l, -i and -E options are allowed");
  }
  if (!beforePattern.includes("-l")) throw new Error("git grep must use -l");
  if (!words[separator - 1] || words.length === separator + 1) {
    throw new Error("git grep needs a pattern and at least one pathspec");
  }
  const pattern = words[separator - 1];
  const pathspecs = words.slice(separator + 1);
  return ["grep", ...beforePattern, "-e", pattern, "--", ...pathspecs];
}

export function checkCompleteness(feature, repositoryRoot, report) {
  let checked = 0;
  for (const claim of feature.completeness ?? []) {
    let output = "";
    try {
      const arguments_ = gitGrepArguments(claim.command);
      output = execFileSync("git", arguments_, { cwd: repositoryRoot, encoding: "utf8" });
    } catch (error) {
      // git grep exits 1 when nothing matched, which is a real answer: the
      // claim named files and the repository now has none.
      if (error.status !== 1) {
        report.fail(`${claim.id}: command failed — ${error.message.split("\n")[0]}`);
        continue;
      }
    }
    checked++;

    const found = output.split("\n").filter(Boolean).sort();
    const claimed = [...claim.files].sort();
    for (const file of claimed.filter((f) => !found.includes(f))) {
      report.fail(`${claim.id}: claimed but no longer found — ${file}`);
    }
    for (const file of found.filter((f) => !claimed.includes(f))) {
      report.fail(`${claim.id}: found but not claimed — ${file}`);
    }
  }
  return checked;
}
