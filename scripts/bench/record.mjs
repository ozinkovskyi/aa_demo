/**
 * Where a run is written down, and what is written beside it rather than in it.
 *
 * Two files per attempt. The record is schema-validated, a few tens of kilobytes,
 * and holds everything a report needs; the evidence sibling holds what only an
 * audit needs — the rendered prompt, the agent's own prose, and the verbatim
 * message stream. The split is not tidiness. A stream runs to a megabyte on the
 * heaviest cell and is mostly excerpts of somebody else's source, while the record
 * has to stay diff-readable and cheap to load sixteen at a time.
 *
 * Both are immutable. An attempt that has been written is evidence, and evidence
 * is not edited: a re-run takes the next attempt number and both records stand.
 * The previous generation of this file made the same promise for records, and the
 * report alongside it claimed "every answer is stored in full" while the record
 * stored only the file list. The prose is here so that claim is true again.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { assertBenchmark } from "../benchmark-schema.mjs";

const runsDirectory = (projectDir, matrixId) => join(projectDir, "runs", matrixId);

export const recordPath = (projectDir, matrixId, cellId, attempt) =>
  join(runsDirectory(projectDir, matrixId), `${cellId}--${attempt}.json`);

export const evidencePath = (projectDir, matrixId, cellId, attempt) =>
  join(runsDirectory(projectDir, matrixId), `${cellId}--${attempt}.evidence.json`);

/* wx then rename: two runners racing the same cell both fail rather than one
   silently overwriting the other's evidence. */
function writeOnce(path, body) {
  if (existsSync(path)) throw new Error(`${path} already exists; run evidence is immutable`);
  mkdirSync(dirname(path), { recursive: true });
  const temporary = `${path}.tmp-${process.pid}`;
  writeFileSync(temporary, body, { flag: "wx" });
  renameSync(temporary, path);
  return path;
}

/**
 * Validate everything, then write evidence, then write the record naming its hash.
 *
 * The hash is of the evidence body, which can be built without writing it — so a
 * record that will not validate leaves nothing behind at all, rather than an
 * orphan sibling nobody will ever look for. Evidence still goes down before the
 * record, because the record is what reconciliation reads: one that exists always
 * points at a file that exists, and a crash between the two costs a stray sibling
 * rather than a record promising evidence that was never written.
 */
export function writeRecord(projectDir, record, evidence) {
  const { matrixId, cellId, attempt } = record;
  const evidenceBody = `${JSON.stringify(evidence, null, 2)}\n`;
  const path = evidencePath(projectDir, matrixId, cellId, attempt);
  const complete = {
    ...record,
    evidence: {
      path: basename(path),
      sha256: createHash("sha256").update(evidenceBody).digest("hex"),
    },
  };
  assertBenchmark(complete, "runRecord", `run ${cellId} attempt ${attempt}`);

  writeOnce(path, evidenceBody);
  return {
    record: writeOnce(recordPath(projectDir, matrixId, cellId, attempt), `${JSON.stringify(complete, null, 2)}\n`),
    evidence: path,
  };
}

export function readRecord(path) {
  const record = JSON.parse(readFileSync(path, "utf8"));
  return assertBenchmark(record, "runRecord", path);
}

/**
 * Every record of a matrix, in a stable order.
 *
 * Evidence siblings are skipped by name rather than by parsing and discarding
 * them: the directory holds two files per attempt and only one of them is a
 * record, and reading a megabyte of message stream to find that out sixteen times
 * is the kind of cost that only shows up once the sweep is large.
 */
export function readRecords(projectDir, matrixId) {
  const directory = runsDirectory(projectDir, matrixId);
  if (!existsSync(directory)) return [];
  return readdirSync(directory)
    .filter((name) => name.endsWith(".json") && !name.endsWith(".evidence.json"))
    .sort()
    .map((name) => join(directory, name))
    /* Records of an earlier protocol generation are not this reader's business.
       They sit in the same directory layout, they are still evidence, and they are
       read by the legacy path — but validating them against a shape they predate
       would make every project on disk unreadable to a tool that has no interest
       in them. Which is the same mistake, in reverse, as the v0 reporter walking a
       directory of run records and dying on it. */
    .filter((path) => JSON.parse(readFileSync(path, "utf8")).recordVersion === 2)
    .map((path) => ({ path, record: readRecord(path) }));
}

export function readEvidence(projectDir, matrixId, cellId, attempt) {
  return JSON.parse(readFileSync(evidencePath(projectDir, matrixId, cellId, attempt), "utf8"));
}

/** The next attempt number for a cell, so a retry never collides with its predecessor. */
export function nextAttempt(projectDir, matrixId, cellId) {
  const directory = runsDirectory(projectDir, matrixId);
  if (!existsSync(directory)) return 1;
  const pattern = new RegExp(`^${cellId}--([1-9][0-9]*)\\.json$`);
  const attempts = readdirSync(directory)
    .map((name) => pattern.exec(name)?.[1])
    .filter(Boolean)
    .map(Number);
  return attempts.length ? Math.max(...attempts) + 1 : 1;
}
