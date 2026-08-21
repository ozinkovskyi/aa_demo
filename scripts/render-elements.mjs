/**
 * How a model's elements are written down.
 *
 * Separated from document assembly: where a reference is pointed at and how
 * densely it is printed change for their own reasons — what a reader can scan,
 * what an agent pays per token — and neither is a reason to touch the order the
 * document puts its sections in.
 */

/** Sections holding elements that carry a source location. */
export const SECTIONS = [
  "components", "conditions", "state",
  "dependencies", "contracts", "sideEffects",
];

export function indexElements(feature) {
  const index = new Map();
  for (const section of SECTIONS) {
    for (const item of feature[section] ?? []) index.set(item.id, { ...item, section });
  }
  return index;
}

const lineRange = (item) => (item.lines ? `:${item.lines[0]}-${item.lines[1]}` : "");
const directoryOf = (item) => (item.file ? item.file.slice(0, item.file.lastIndexOf("/") + 1) : "");

export const sourceOf = (item) => (item.file ? `\`${item.file}${lineRange(item)}\`` : "—");

/**
 * One section of the index, grouped by the directory its elements live in.
 *
 * Nearly half of every path in a flat index is a prefix it shares with another
 * element — 25 of them sit under `apps/webapp/app/v3/services/` alone. Printing
 * the directory once costs about a quarter less than repeating it on every row,
 * and a full path is still recovered by concatenation rather than guesswork.
 */
export function renderIndexSection(items) {
  const byDirectory = new Map();
  for (const item of items) {
    const directory = directoryOf(item);
    if (!byDirectory.has(directory)) byDirectory.set(directory, []);
    byDirectory.get(directory).push(item);
  }

  const out = [];
  for (const [directory, group] of byDirectory) {
    out.push(directory ? `\`${directory}\`` : "*no source file*", "");
    for (const item of group) {
      const where = item.file ? `\`${item.file.slice(directory.length)}${lineRange(item)}\`` : "—";
      out.push(`- ${item.name} — ${where}`);
    }
    out.push("");
  }
  return out;
}
