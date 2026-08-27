/**
 * The throwaway checkout a cell runs in, and the rules about disturbing it.
 *
 * A worktree of the benchmark clone rather than the clone itself, so a cell can be
 * put on the commit its task names without moving a checkout somebody else may be
 * using. Which commit that is comes from the task; nothing here guesses.
 *
 * The arena is never forcibly cleaned. A dirty arena means either the previous
 * cell left something behind — which is a finding about the run, since the arms
 * are read-only and should leave nothing — or a person is working in it. Both are
 * reasons to stop and let its owner look, not to run `git clean` over somebody's
 * afternoon. A benchmark that tidies away its own anomalies stops being evidence.
 */
import { execFileSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const clonePath = () => process.env.BENCH_REPO ?? join(homedir(), "dev/bench/trigger.dev");
export const arenaPath = () => process.env.BENCH_ARENA ?? join(homedir(), "dev/bench/trigger.dev-arena");

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();

/** Paths git considers changed, parsed rather than passed around as one blob. */
export function dirtyPaths(arena = arenaPath()) {
  const status = git("-C", arena, "status", "--porcelain");
  return status ? status.split("\n").map((line) => line.slice(3).trim()) : [];
}

export const isClean = (arena = arenaPath()) => dirtyPaths(arena).length === 0;

/**
 * Put the arena on a commit, or explain why it cannot be.
 *
 * The worktree registration check exists because `BENCH_ARENA` can point anywhere:
 * without it a mistyped path would have this function running `git checkout` over
 * a directory that has nothing to do with the benchmark.
 */
export function prepare(commit, { arena = arenaPath(), clone = clonePath() } = {}) {
  if (!existsSync(arena)) {
    git("-C", clone, "worktree", "add", "--detach", arena, commit);
    return { arena, commit, created: true };
  }

  const resolved = realpathSync(arena);
  const registered = git("-C", clone, "worktree", "list", "--porcelain")
    .split("\n")
    .filter((line) => line.startsWith("worktree "))
    .map((line) => realpathSync(line.slice("worktree ".length)));
  if (!registered.includes(resolved)) throw new Error(`${arena} is not a worktree of ${clone}`);

  const dirty = dirtyPaths(arena);
  if (dirty.length) {
    throw new Error(
      `${arena} has uncommitted changes and will not be discarded: ${dirty.slice(0, 5).join(", ")}` +
        `${dirty.length > 5 ? ` and ${dirty.length - 5} more` : ""}`
    );
  }

  git("-C", arena, "checkout", "--detach", commit);
  const head = git("-C", arena, "rev-parse", "HEAD");
  if (head !== commit) throw new Error(`arena is at ${head}, not the cell's ${commit}`);
  return { arena, commit, created: false };
}

/** Resolve a revision in the clone without moving any checkout. */
export const fullCommit = (revision, clone = clonePath()) =>
  git("-C", clone, "rev-parse", "--verify", `${revision}^{commit}`);
