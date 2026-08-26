/**
 * Which document the treatment arm is handed, and how to tell one rendering of
 * it from another.
 *
 * Held in one place because two callers need the same answer and had started to
 * keep their own: bench-run.mjs to hand the document over and record what it
 * handed, bench-sweep.mjs to decide whether a stored run was made against the
 * document that exists now. When the sweep guessed the path itself, a rewritten
 * document left every cell looking complete — the reruns the rewrite existed to
 * measure were the ones it skipped.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { basename, join } from "node:path";
import { documentFor } from "./bench-arms.mjs";
import { existingPathInside, safeSegment } from "./safe-path.mjs";

/* One rendered document per feature, named by the task's own `feature` field,
   so the arm is handed the feature being changed and not every other one the
   application has modelled. Which rendering of it is decided by the arm. */
const MODEL_ROOT = "models";

/** `bench/trigger-dev` and `models/trigger-dev` are the same application. */
export const documentPath = (project, task, arm) => {
  const file = documentFor(arm);
  if (!file) return null;
  const application = safeSegment(basename(realpathSync(project)), "project name");
  const feature = safeSegment(task.feature, "task feature");
  const relativePath = join(application, feature, file);
  const candidate = join(MODEL_ROOT, relativePath);
  if (!existsSync(candidate)) return null;
  existingPathInside(MODEL_ROOT, relativePath, "model document");
  return candidate;
};

/**
 * The document, with enough alongside it to tell two renderings apart. The
 * model is re-rendered whenever it or the renderer changes, and two runs
 * against different renderings are not comparable — a recorded answer that does
 * not say which document produced it invites exactly that comparison.
 *
 * Null for an arm that is handed nothing, so that no caller needs to know which
 * arms those are.
 */
export function readDocument(project, task, arm) {
  const path = documentPath(project, task, arm);
  if (!path) return null;
  const text = readFileSync(path, "utf8");
  return {
    path,
    text,
    bytes: text.length,
    sha256: createHash("sha256").update(text).digest("hex").slice(0, 12),
  };
}
