/**
 * Where a run is written down, and what is written beside it rather than in it.
 *
 * Three files per attempt, split by who needs them and what they weigh.
 *
 * | file | holds | in git |
 * |---|---|---|
 * | `<cell>--<n>.json` | everything a report reads | yes |
 * | `<cell>--<n>.evidence.json` | prompt, prose, telemetry requests | yes |
 * | `<cell>--<n>.stream.json` | the verbatim message stream | **no** |
 *
 * The stream was in the evidence file until it was measured: 10.45 MB of the
 * 13.26 MB committed across eighteen attempts, against 0.44 MB for everything
 * else in those same files. It is mostly excerpts of somebody else's source, it
 * is read only by an audit, and it was making the repository heavier every
 * sweep. Its sha stays in the record, so a stream recovered from a backup can
 * still be proven to be the one this run produced — the integrity claim does not
 * depend on the bytes being in version control.
 *
 * All three are immutable. An attempt that has been written is evidence, and
 * evidence is not edited: a re-run takes the next attempt number and both stand.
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

export const streamPath = (projectDir, matrixId, cellId, attempt) =>
  join(runsDirectory(projectDir, matrixId), `${cellId}--${attempt}.stream.json`);

/** Every sibling suffix, so a reader of records never has to enumerate them itself. */
const SIBLING_SUFFIXES = [".evidence.json", ".stream.json"];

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

const pointer = (path, body) => ({
  path: basename(path),
  sha256: createHash("sha256").update(body).digest("hex"),
});

/**
 * Validate everything, then write the siblings, then write the record naming them.
 *
 * The hashes are of bodies that can be built without writing them — so a record
 * that will not validate leaves nothing behind at all, rather than orphan
 * siblings nobody will ever look for. The siblings still go down before the
 * record, because the record is what reconciliation reads: one that exists always
 * points at files that exist, and a crash between the two costs a stray sibling
 * rather than a record promising evidence that was never written.
 */
export function writeRecord(projectDir, record, evidence) {
  const { matrixId, cellId, attempt } = record;
  /* The stream is separated here rather than by the caller, so no caller can
     forget and put a megabyte back into the file that goes into git. */
  const { messages = [], ...rest } = evidence;
  const evidenceBody = `${JSON.stringify(rest, null, 2)}\n`;
  const streamBody = `${JSON.stringify(messages, null, 2)}\n`;
  const evidenceFile = evidencePath(projectDir, matrixId, cellId, attempt);
  const streamFile = streamPath(projectDir, matrixId, cellId, attempt);
  const complete = {
    ...record,
    evidence: pointer(evidenceFile, evidenceBody),
    stream: pointer(streamFile, streamBody),
  };
  assertBenchmark(complete, "runRecord", `run ${cellId} attempt ${attempt}`);

  writeOnce(evidenceFile, evidenceBody);
  writeOnce(streamFile, streamBody);
  return {
    record: writeOnce(recordPath(projectDir, matrixId, cellId, attempt), `${JSON.stringify(complete, null, 2)}\n`),
    evidence: evidenceFile,
    stream: streamFile,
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
    .filter((name) => name.endsWith(".json") && !SIBLING_SUFFIXES.some((suffix) => name.endsWith(suffix)))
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

/**
 * The message stream, or null where it was not kept.
 *
 * Null rather than a throw: the stream is deliberately outside version control,
 * so a fresh clone has records whose streams are simply not there. That is an
 * expected state and a caller should be able to say so, not crash. A caller that
 * needs the stream and finds null has learned something true.
 *
 * When it is present it is checked against the sha the record carries, because a
 * file kept outside version control is a file nothing else is guarding.
 */
export function readStream(projectDir, matrixId, cellId, attempt, expectedSha256) {
  const path = streamPath(projectDir, matrixId, cellId, attempt);
  if (!existsSync(path)) return null;
  const body = readFileSync(path, "utf8");
  if (expectedSha256) {
    const found = createHash("sha256").update(body).digest("hex");
    if (found !== expectedSha256) {
      throw new Error(`${path}: stream does not match the sha the record names`);
    }
  }
  return JSON.parse(body);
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
