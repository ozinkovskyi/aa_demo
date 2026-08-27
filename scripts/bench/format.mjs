/**
 * How a report says things, in one place.
 *
 * The two reporters this replaces formatted the same quantity differently — one
 * printed `+4%` from `Math.round(value * 100)`, the other `+2.1%` from
 * `Math.round(value * 1000) / 10` — so the same sweep read as a four-point gap in
 * one file and a two-point gap in another. That is not a presentation detail; a
 * reader comparing the two would conclude the measurement had moved.
 *
 * There were also five functions named `summarise` across five modules and three
 * separate `mean` helpers. Anything a section needs in order to phrase a number
 * belongs here, so that a change of mind about phrasing happens once.
 */

/** A ratio as a percentage, to one decimal. Null is an absence, not a zero. */
export const percent = (value) => (value === null || value === undefined ? "—" : `${(value * 100).toFixed(1)}%`);

/** A gap in percentage points, always signed, so direction survives a skim. */
export const points = (value) =>
  value === null || value === undefined ? "—" : `${value >= 0 ? "+" : ""}${(value * 100).toFixed(1)} pp`;

/**
 * Dollars, always labelled as an estimate at the point of use.
 *
 * The SDK computes these from a price table bundled at build time, and its own
 * documentation says not to make financial decisions from them. A report that
 * prints them bare invites exactly that.
 */
export const usd = (value) => (value === null || value === undefined ? "—" : `$${value.toFixed(4)}`);

export const count = (value) => (value === null || value === undefined ? "—" : value.toLocaleString("en-US"));

/** An em dash is an absence; a zero is a measurement. They must not look alike. */
export const absent = "—";

export const seconds = (ms) => (ms === null || ms === undefined ? "—" : `${Math.round(ms / 1000)}s`);

/**
 * A markdown table from a header and rows, right-aligning anything numeric.
 *
 * Alignment is decided by the header rather than per cell, so one column is not
 * ragged because one of its values happened to be an em dash.
 */
export function table(headers, rows, { numeric = [] } = {}) {
  const rule = headers.map((_, index) => (numeric.includes(index) ? "---:" : "---"));
  return [
    `| ${headers.join(" | ")} |`,
    `|${rule.map((cell) => `${cell}`).join("|")}|`,
    ...rows.map((row) => `| ${row.map((cell) => (cell ?? absent)).join(" | ")} |`),
  ];
}

/**
 * A section that has nothing to show still prints, and says why.
 *
 * This is the whole mechanism behind a report being the same shape everywhere. The
 * previous v1 reporter omitted a section when its data was missing, which is how
 * four analysis sections disappeared without anyone noticing they had — a reader
 * cannot miss what was never printed.
 */
export const unavailable = (heading, reason) => [`## ${heading}`, "", `*${reason}*`, ""];

export const section = (heading, lines) => [`## ${heading}`, "", ...lines, ""];
