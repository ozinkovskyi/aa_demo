/**
 * Which checkout a model is read against, and whether it is the right one.
 *
 * Every check that follows — evidence, completeness, search reach, closure —
 * reads the working tree. None of them looked at the commit the model declares,
 * and four tools each decided for themselves where the repository was, writing
 * the same default path four times.
 *
 * A clone left on a different commit therefore did not produce a wrong answer.
 * It produced a right answer to the wrong question: thirty `file not found`
 * lines that read as a model whose references have rotted, when the model was
 * intact and being checked against source it never described. That is the worst
 * shape a failure can take, because the obvious response to it is to edit the
 * model.
 *
 * Refusing costs one command and names both commits. The model's own commit is
 * never guessed at, corrected, or checked out on someone's behalf — which
 * commit a model describes is a fact about the model, and moving a clone is a
 * decision about someone else's working directory.
 */
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";

const DEFAULT_CLONE = join(homedir(), "dev/bench/trigger.dev");

/** The clone to read: what the caller named, else the one the benchmark uses. */
export const repositoryRoot = (argument) =>
  argument ?? process.env.BENCH_REPO ?? DEFAULT_CLONE;

const commitAt = (root, revision) =>
  execFileSync("git", ["-C", root, "rev-parse", "--verify", `${revision}^{commit}`], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();

/** Resolve a revision without changing the checkout. */
export const fullCommitAt = (root, revision) => commitAt(root, revision);

/**
 * The checkout this model may be read against, or an error saying why not.
 *
 * Throws rather than exiting, because a caller decides what a failed check is
 * worth — the same reason createReport collects problems instead of printing
 * them.
 */
export function checkoutFor(model, argument) {
  const root = repositoryRoot(argument);

  let head;
  try {
    head = commitAt(root, "HEAD");
  } catch {
    throw new Error(`${root} is not a git checkout — pass one as the second argument`);
  }

  let declared;
  try {
    declared = commitAt(root, model.commit);
  } catch {
    throw new Error(
      `${root} has no commit ${model.commit}, which is the one this model describes — ` +
        "fetch it, or pass a checkout that has it as the second argument"
    );
  }
  if (head === declared) return root;

  /* Both cut to the same width, so that the two commits read as two commits
     rather than as a long string and a short one. */
  throw new Error(
    `this model describes ${model.commit}, but ${root} is at ` +
      `${head.slice(0, model.commit.length)} — check that commit out, or pass a ` +
      "checkout of it as the second argument"
  );
}
