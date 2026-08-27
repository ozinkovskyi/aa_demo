/**
 * Three questions a stored run has to answer, and the three hashes that answer
 * them.
 *
 * The harness this replaces had one hash, `instrumentSha256`, doing all three
 * jobs, and it was wired backwards. It covered `bench-run.mjs`, so improving a
 * failure diagnostic — a change that alters no request field and could not
 * possibly change what the agent did — rotated the identity and orphaned every
 * paid cell. Meanwhile the verdict thresholds sat in `benchmark-scorecard.mjs`,
 * which no hash covered at all, so the reading of a finished matrix could change
 * between two reports with nothing on disk recording that it had.
 *
 * Behaviour-neutral edits were punished; the frozen decision was unguarded.
 *
 * Split by the question each answers:
 *
 *   condition — would a different agent have behaved differently?
 *   capture   — would the same run have been recorded differently?
 *   scoring   — would the same record have been read differently?
 *
 * Only `condition` is expensive. Rotating it means runs on either side are not
 * comparable, a registered matrix refuses its own cells, and every baseline
 * invalidates. Rotating `capture` costs nothing: older records simply lack newer
 * fields, and the report says which sections that leaves it unable to fill.
 * Rotating `scoring` costs nothing either — every stored run re-scores for free —
 * but it is loud, because a baseline captured under a different scoring identity
 * must refuse a delta rather than quietly compare two different rules.
 *
 * The answer schema is the reason these are hashed as values and not as whole
 * files. It lives in `schema/benchmark.schema.json` beside the run-record shape,
 * so a file-level hash would put the record shape inside the condition — which is
 * exactly the coupling that made adding one field to a run record cost a re-buy.
 * Each identity takes only its own part of that file.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sha256 } from "../stable-json.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");

/** Source that decides what the agent is handed and what it may do. */
export const CONDITION_FILES = [
  "scripts/bench/agent.mjs",
  "scripts/bench/brief.mjs",
  "scripts/bench/document.mjs",
  "scripts/bench/arms.mjs",
];

/** Source that decides what is written down about a run. */
export const CAPTURE_FILES = [
  "scripts/bench/capture.mjs",
  "scripts/bench/record.mjs",
  "scripts/bench/telemetry.mjs",
];

/** Source that decides how a stored run is read. */
export const SCORING_FILES = [
  "scripts/bench/score.mjs",
];

/* A file listed but not yet written hashes as absent rather than throwing, so an
   identity can be computed while the set is still being built. Absent and empty
   are distinguished, so adding the file later rotates the hash as it should. */
const contents = (paths) =>
  paths.map((path) => {
    try {
      return [path, readFileSync(join(ROOT, path), "utf8")];
    } catch {
      return [path, null];
    }
  });

/**
 * What the agent is. Rotating this makes runs incomparable.
 *
 * `sdkVersion` is in here because the Agent SDK carries its own Claude Code
 * runtime: the installed 0.3.247 bundles 2.1.247, while the Homebrew binary on
 * this machine is 2.1.231. Moving the SDK moves the agent, and it also moves the
 * price table that every dollar figure is estimated from, so a cost comparison
 * across two SDK versions is a comparison across two conditions.
 */
export const conditionIdentity = ({ sdkVersion, answerSchema, declared }) => ({
  condition: { ...declared, sdkVersion },
  conditionSha256: sha256({
    source: contents(CONDITION_FILES),
    sdkVersion,
    answerSchema,
    declared,
  }),
});

/**
 * The record's shape, resolved.
 *
 * A definition full of `$ref`s describes almost nothing on its own: the first
 * version of this hashed `$defs.runRecord` directly, so adding a field to
 * `observedCondition` — a genuine change to what every run records — left the
 * capture identity untouched, because only a referenced name had moved. An
 * identity blind to its own subject is worse than none, since it invites trust.
 */
export function recordShape(schema, root = "runRecord") {
  const seen = new Set();
  const walk = (node) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(walk);
    if (typeof node.$ref === "string") {
      const name = node.$ref.split("/").at(-1);
      if (!seen.has(name)) {
        seen.add(name);
        walk(schema.$defs[name]);
      }
    }
    for (const [key, value] of Object.entries(node)) if (key !== "$ref") walk(value);
  };
  walk(schema.$defs[root]);
  return {
    [root]: schema.$defs[root],
    ...Object.fromEntries([...seen].sort().map((name) => [name, schema.$defs[name]])),
  };
}

/** What gets written down. Rotating this costs nothing; it degrades a report. */
export const captureIdentity = ({ runDefinition }) =>
  sha256({ source: contents(CAPTURE_FILES), runDefinition });

/** How a record is read. Rotating this re-scores everything for free, and loudly. */
export const scoringIdentity = ({ thresholds, scoringVersion }) =>
  sha256({ source: contents(SCORING_FILES), thresholds, scoringVersion });

/**
 * The three sets must not overlap.
 *
 * Stated as a function rather than left to review, because the failure it guards
 * against is silent: a file in two sets makes a behaviour-neutral edit rotate the
 * expensive identity, which is the exact defect this module exists to end.
 */
export function assertDisjoint(sets = [
  ["condition", CONDITION_FILES],
  ["capture", CAPTURE_FILES],
  ["scoring", SCORING_FILES],
]) {
  const seen = new Map();
  for (const [name, paths] of sets) {
    for (const path of paths) {
      if (seen.has(path)) throw new Error(`${path} is in both ${seen.get(path)} and ${name} identities`);
      seen.set(path, name);
    }
  }
  return true;
}
