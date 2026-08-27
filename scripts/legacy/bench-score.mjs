/**
 * Score one benchmark answer against a task's ground truth.
 *
 * Kept apart from the reporting so a scoring rule can be argued with, changed,
 * and applied to every run already recorded — without paying to run any of them
 * again. Nothing here reads or writes a file.
 *
 * Recall and precision are reported separately and never combined. A missed
 * file is a broken change; a surplus file costs a reviewer a minute. Averaging
 * them into one number asserts those are the same kind of mistake.
 */

/** Lines the agent echoed from the answer contract rather than filled in. */
const PLACEHOLDER = /^</;

/**
 * Agents cite a path in whatever form reads well — backticked, bulleted,
 * with the line number that mattered. All of those name the same file, so the
 * comparison is made on the path alone.
 */
function normalizePath(line) {
  return line
    .trim()
    .replace(/^[-*]\s+/, "")
    .replace(/`/g, "")
    .replace(/^\.\//, "")
    .replace(/:\d+(-\d+)?$/, "")
    .trim();
}

const splitSymbol = (entry) => {
  const at = entry.lastIndexOf(":");
  return at === -1
    ? { file: entry, symbol: "" }
    : { file: normalizePath(entry.slice(0, at)), symbol: entry.slice(at + 1).trim() };
};

/**
 * A block heading as the agent may have typeset it. The contract asks for the
 * block, not for an undecorated line, and an agent writing markdown reaches for
 * a heading or bold without thinking about it. Requiring the bare word scored a
 * complete answer as unreadable because of how it was punctuated, which measures
 * typography rather than what the agent found.
 */
const BLOCK_HEADING = /^\s*(?:#{1,6}\s*)?\*{0,2}(FILES|SYMBOLS):\*{0,2}\s*$/;
const opensBlock = (line, block) => BLOCK_HEADING.exec(line)?.[1] === block;

/**
 * Read the two blocks the answer contract asks for. The last FILES: heading
 * wins: an agent that explains the format before obeying it would otherwise be
 * scored on its explanation.
 */
export function parseAnswer(answer) {
  const lines = (answer ?? "").split("\n");
  const filesAt = lines.findLastIndex((l) => opensBlock(l, "FILES"));
  if (filesAt === -1) return null;

  const symbolsAt = lines.findIndex((l, n) => n > filesAt && opensBlock(l, "SYMBOLS"));
  const take = (from, to) =>
    lines
      .slice(from, to)
      .map(normalizePath)
      .filter((l) => l && !PLACEHOLDER.test(l));

  return {
    files: [...new Set(take(filesAt + 1, symbolsAt === -1 ? undefined : symbolsAt))],
    symbols: symbolsAt === -1 ? [] : [...new Set(take(symbolsAt + 1))],
  };
}

export function scoreAnswer(answer, groundTruth) {
  if (!answer || !Array.isArray(answer.files) || !Array.isArray(answer.symbols)) {
    return { parsed: false };
  }
  const named = answer;
  const truth = new Set(groundTruth.files);
  const hits = named.files.filter((f) => truth.has(f));
  const namedSymbols = new Set(named.symbols.map(({ file, symbol }) => `${file}:${symbol}`));
  const foundSymbols = groundTruth.symbols.filter(
    ({ file, symbol }) => namedSymbols.has(`${file}:${symbol}`)
  );

  return {
    parsed: true,
    recall: hits.length / truth.size,
    precision: named.files.length ? hits.length / named.files.length : 0,
    symbolRecall: groundTruth.symbols.length
      ? foundSymbols.length / groundTruth.symbols.length
      : null,
    // The two diagnostics worth reading: what the agent walked past, and what
    // it dragged in. The averages say whether the model helped; these say why.
    missed: groundTruth.files.filter((f) => !named.files.includes(f)),
    extra: named.files.filter((f) => !truth.has(f)),
  };
}

/** Score historical Markdown answers without weakening protocol v1 parsing. */
export function scoreLegacyAnswer(answer, groundTruth) {
  const parsed = parseAnswer(answer);
  if (!parsed) return { parsed: false };
  const truth = new Set(groundTruth.files);
  const hits = parsed.files.filter((file) => truth.has(file));
  const namedSymbols = parsed.symbols.map(splitSymbol);
  const foundSymbols = groundTruth.symbols.filter((expected) => namedSymbols.some((named) =>
    named.file === expected.file && named.symbol &&
    (named.symbol.includes(expected.symbol) || expected.symbol.includes(named.symbol))
  ));
  return {
    parsed: true,
    recall: hits.length / truth.size,
    precision: parsed.files.length ? hits.length / parsed.files.length : 0,
    symbolRecall: groundTruth.symbols.length ? foundSymbols.length / groundTruth.symbols.length : null,
    missed: groundTruth.files.filter((file) => !parsed.files.includes(file)),
    extra: parsed.files.filter((file) => !truth.has(file)),
  };
}
