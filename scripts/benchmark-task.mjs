import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { assertBenchmark } from "./benchmark-schema.mjs";

export function checkTaskSemantics(task) {
  const files = new Set(task.groundTruth.files);
  for (const { file, symbol } of task.groundTruth.symbols) {
    if (!files.has(file)) throw new Error(`${task.id}: symbol ${symbol} belongs to non-answer file ${file}`);
  }
  if (task.provenance.kind === "merged-diff" && task.provenance.baseCommit !== task.commit) {
    throw new Error(`${task.id}: merged diff must start at the commit under test`);
  }
  return task;
}

export function readTask(path) {
  const task = JSON.parse(readFileSync(path, "utf8"));
  return checkTaskSemantics(assertBenchmark(task, "task", path));
}

const excludedFromMergedTruth = (path) =>
  path.startsWith(".changeset/") ||
  /(^|\/)(test|tests)\//.test(path) ||
  /\.(test|spec)\.[^.]+$/.test(path);

export function verifyGroundTruth(task, repositoryRoot) {
  if (task.provenance.kind === "authored") return { kind: "manual", task: task.id };
  const output = execFileSync("git", [
    "-C", repositoryRoot, "diff", "--name-status",
    task.provenance.baseCommit, task.provenance.resultCommit,
  ], { encoding: "utf8" });
  const derived = output.trim().split("\n").filter(Boolean).map((line) => {
    const [status, ...parts] = line.split("\t");
    return { status, path: parts.at(-1) };
  }).filter(({ status, path }) => status === "M" && !excludedFromMergedTruth(path))
    .map(({ path }) => path).sort();
  const recorded = [...task.groundTruth.files].sort();
  if (derived.join("\n") !== recorded.join("\n")) {
    throw new Error(`${task.id}: merged-diff ground truth does not match its provenance`);
  }
  return { kind: "derived", task: task.id, files: derived.length };
}
