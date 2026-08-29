/**
 * What a path costs to write, and how to read it back.
 *
 * Separated from the documents that use it for the reason `render-compact.mjs`
 * separates itself from `render-data.mjs`: this changes when what a path costs
 * changes, and a document changes when what it says changes. Held together, the
 * composition of a document gets edited during what was meant to be a saving.
 *
 * Two halves, and the second exists because the first had no check.
 *
 * The rule `dN/name` has been stated in every small document in this repository
 * and executed nowhere. Full paths are verified against the source *before*
 * compaction, and the encodings are round-tripped *after* it; the expansion sat
 * between those two checks and inside neither, so a wrong id, a stale table or a
 * dropped row was undetectable. `expandPaths` is that sentence written as code.
 */

/** What a table row costs in compact JSON: `{"id":"dN","dir":""}` and its comma. */
const ROW_SYNTAX = 22;

/**
 * The characters a choice of tabled prefixes costs: the rows, plus every path.
 *
 * Ids are assigned longest-prefix-first so that `shorten` can take the first
 * match and still take the most specific one.
 */
function tableCost(prefixes, paths) {
  const ids = new Map(
    [...prefixes]
      .sort((a, b) => b.length - a.length || a.localeCompare(b))
      .map((dir, index) => [dir, `d${index + 1}`])
  );
  const shorten = (path) => {
    for (const [dir, id] of ids) if (path.startsWith(`${dir}/`)) return `${id}/${path.slice(dir.length + 1)}`;
    return path;
  };
  let total = 0;
  for (const [dir, id] of ids) total += dir.length + id.length + ROW_SYNTAX;
  for (const path of paths) total += shorten(path).length;
  return { total, shorten, rows: [...ids].map(([dir, id]) => ({ id, dir })) };
}

/**
 * The table that costs the fewest bytes for a given set of paths.
 *
 * Two things distinguish it from the table a compacted document carries. It is
 * built from the paths the document actually writes, so it cannot hold a row
 * nothing mentions — `MODEL.v2.json` inherits three such rows, and three more for
 * directories used once, where the row costs more than the path it abbreviates.
 * And a candidate is any directory prefix rather than each file's immediate
 * parent, which is what lets `apps/webapp/app` be tabled once for paths that
 * differ below it. On the scheduled-tasks model those two together are 687
 * characters and eight fewer ids for a reader to expand.
 *
 * The reading rule does not change: `dN/name` is still concatenation, and `name`
 * was never forbidden to contain a slash.
 *
 * Greedy rather than exhaustive — the candidate set is a few dozen prefixes and
 * the exact optimum is not worth an exponential search for a document whose size
 * is asserted anyway. Candidates are sorted, so the table is a function of the
 * paths and of nothing else.
 */
export function directoryTable(paths) {
  const uses = new Map();
  for (const path of paths) {
    const parts = path.split("/");
    for (let index = 1; index < parts.length; index++) {
      const prefix = parts.slice(0, index).join("/");
      uses.set(prefix, (uses.get(prefix) ?? 0) + 1);
    }
  }
  const candidates = [...uses]
    .filter(([, count]) => count > 1)
    .map(([prefix]) => prefix)
    .sort();

  const chosen = new Set();
  let best = tableCost(chosen, paths).total;
  for (;;) {
    let pick = null;
    for (const prefix of candidates) {
      if (chosen.has(prefix)) continue;
      const cost = tableCost(new Set([...chosen, prefix]), paths).total;
      if (cost < best) {
        best = cost;
        pick = prefix;
      }
    }
    if (!pick) break;
    chosen.add(pick);
  }
  return tableCost(chosen, paths);
}

/** `dN/name` to the path it names, given the table that document carries. */
export const expandWith = (directories) => {
  const table = new Map(directories.map(({ id, dir }) => [id, dir]));
  return (path) => {
    const cut = path.indexOf("/");
    if (cut === -1) return path;
    const dir = table.get(path.slice(0, cut));
    return dir === undefined ? path : `${dir}/${path.slice(cut + 1)}`;
  };
};

/**
 * Every real path a document names, expanded by the rule it tells its reader.
 *
 * The caller passes the abbreviated paths from wherever its own shape keeps them,
 * so this stays a fact about the table rather than about any one document's
 * sections.
 */
export const expandPaths = (directories, written) => new Set([...written].map(expandWith(directories)));
