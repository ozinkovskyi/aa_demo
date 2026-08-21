/**
 * Check a Feature Model against the repository it describes.
 *
 * Split from validate-model.mjs, which checks the model against itself — ids,
 * fields, edges landing on declared elements. That follows the schema. This
 * follows the source: where evidence lives, how a line range is read, what a
 * claim of completeness is worth. Two reasons to change, two modules.
 *
 * These are the checks that matter most. A model whose references have rotted
 * is worse than no model: it reads as authoritative and sends a reader to the
 * wrong place.
 */
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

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

/** Collects what went wrong, so a caller decides what to do about it. */
export function createReport() {
  const problems = [];
  return { problems, fail: (message) => problems.push(message) };
}

/** Every file, line range and symbol must exist in the checked-out repository. */
export function checkEvidence(feature, repositoryRoot, report) {
  let resolved = 0;
  let symbolsChecked = 0;

  for (const section of EVIDENCE_SECTIONS) {
    for (const item of feature[section] ?? []) {
      if (!item.file) continue;
      const absolute = join(repositoryRoot, item.file);
      if (!existsSync(absolute)) {
        report.fail(`${item.id}: file not found — ${item.file}`);
        continue;
      }
      resolved++;
      if (!item.lines) continue;

      const lines = readFileSync(absolute, "utf8").split("\n");
      const [first, last] = item.lines;
      if (last > lines.length) {
        report.fail(`${item.id}: line ${last} is past end of ${item.file} (${lines.length})`);
        continue;
      }

      // Only a name that looks like a symbol can be looked for; section entries
      // such as conditions are named in prose and only their range is checked.
      const symbol = (item.name ?? "").split(" — ")[0].split(".").pop().trim();
      if (!IDENTIFIER.test(symbol)) continue;
      symbolsChecked++;
      if (!lines.slice(first - 1, last).join("\n").includes(symbol)) {
        report.fail(`${item.id}: "${symbol}" is not in ${item.file}:${first}-${last}`);
      }
    }
  }
  return { resolved, symbolsChecked };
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
 * The command runs through a shell because git pathspecs such as `:!*.test.*`
 * do not survive being passed as bare arguments, and because `:(glob)` must
 * reach git unexpanded — `/bin/sh` would otherwise collapse `**` to `*` and
 * quietly match nothing. It comes from the model's own file, and the schema
 * constrains it to start with `git grep`.
 */
export function checkCompleteness(feature, repositoryRoot, report) {
  let checked = 0;
  for (const claim of feature.completeness ?? []) {
    let output = "";
    try {
      output = execSync(claim.command, { cwd: repositoryRoot, encoding: "utf8" });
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
