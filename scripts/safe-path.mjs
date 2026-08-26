import { realpathSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";

const outside = (path) => path === ".." || path.startsWith(`..${sep}`) || isAbsolute(path);

/** Resolve an existing path and refuse both lexical and symlink escapes. */
export function existingPathInside(root, path, label = "path") {
  if (typeof path !== "string" || !path || path.includes("\0") || isAbsolute(path)) {
    throw new Error(`${label} must be a non-empty relative path`);
  }

  const absoluteRoot = realpathSync(root);
  const lexical = resolve(absoluteRoot, path);
  if (outside(relative(absoluteRoot, lexical))) throw new Error(`${label} escapes ${root}`);

  const actual = realpathSync(lexical);
  if (outside(relative(absoluteRoot, actual))) {
    throw new Error(`${label} escapes ${root} through a symlink`);
  }
  return actual;
}

/** Values used as one filename or directory segment. */
export function safeSegment(value, label) {
  if (typeof value !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) {
    throw new Error(`${label} must contain lowercase words joined by single hyphens`);
  }
  return value;
}
