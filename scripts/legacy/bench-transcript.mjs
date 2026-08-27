/**
 * Where Claude Code files a run's transcripts, and every event in them.
 *
 * A run is not one transcript. When the agent delegates, the sub-agent's entire
 * session — its requests, its searching, its tokens — is written to a separate
 * file under `<session id>/subagents/`, and the main transcript repeats none of
 * it. Reading only the main file therefore under-reports precisely the runs that
 * did the most work: on the three stored runs that delegated, roughly half the
 * token spend and most of the file reading lived in a file no reader here
 * opened. Every one of those three is a control run, so the shortfall was not
 * even spread evenly between the arms.
 *
 * It is one module rather than a helper in each reader because the mistake it
 * fixes was possible only while "where the transcripts are" was known in two
 * places and stated fully in neither.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { safeSegment } from "../safe-path.mjs";

const ARENA = join(homedir(), "dev/bench/trigger.dev-arena");

/** Claude Code files a session under the working directory it ran in, punctuation flattened. */
const sessionDir = () => join(homedir(), ".claude/projects", ARENA.replace(/[/.]/g, "-"));

export const transcriptFor = (sessionId) =>
  join(sessionDir(), `${safeSegment(sessionId, "session id")}.jsonl`);

const parse = (path) => readFileSync(path, "utf8").trim().split("\n").map((line) => JSON.parse(line));

/**
 * The agent's own session, in the order it was written, or null when the
 * transcript is gone — sessions belong to Claude Code, not to us, and a report
 * that crashed over a cleaned-up one would be worse than one that says so.
 */
export function mainEvents(sessionId) {
  if (!sessionId) return null;
  const path = transcriptFor(sessionId);
  if (!existsSync(path)) return null;
  return parse(path);
}

/**
 * Every sub-agent the run spawned, keyed by the id its transcript is filed
 * under. Claude Code writes a small meta file beside each one naming what kind
 * of agent it was and what it was asked to do, which is the only place that
 * survives: the parent's tool call says the same thing, but the parent's
 * transcript is not where the agent's spend is recorded.
 */
export function delegatedAgents(sessionId) {
  if (!sessionId) return {};
  const delegated = join(sessionDir(), safeSegment(sessionId, "session id"), "subagents");
  if (!existsSync(delegated)) return {};

  const agents = {};
  for (const file of readdirSync(delegated).filter((f) => f.endsWith(".meta.json"))) {
    agents[file.replace(/^agent-|\.meta\.json$/g, "")] = JSON.parse(
      readFileSync(join(delegated, file), "utf8")
    );
  }
  return agents;
}

/** The whole run: the session and every sub-agent it delegated to, in time order. */
export function allEvents(sessionId) {
  const main = mainEvents(sessionId);
  if (!main) return null;

  const delegated = join(sessionDir(), safeSegment(sessionId, "session id"), "subagents");
  if (!existsSync(delegated)) return main;

  const events = [...main];
  for (const file of readdirSync(delegated).filter((f) => f.endsWith(".jsonl"))) {
    events.push(...parse(join(delegated, file)));
  }
  return events.sort((a, b) => (Date.parse(a.timestamp) || 0) - (Date.parse(b.timestamp) || 0));
}
