/**
 * Compose one feature as flat prose: the same facts, none of the structure.
 *
 * This exists to answer one question the benchmark has never asked — whether
 * the treatment arm's advantage comes from the model being *structured*, or
 * merely from someone having written the facts down. A third arm is handed this
 * rendering instead of the structured one, and the difference between the two
 * arms is the answer.
 *
 * That only works if the two documents differ in shape and in nothing else, so
 * the line is drawn deliberately:
 *
 *   removed — headings, tables, bullet lists, element ids, and the shared
 *             directory prefixes the structured rendering factors out. All of
 *             it is navigation: it helps a reader jump, and none of it is a
 *             claim about the repository.
 *   kept    — every file, anchor, note, constraint, test, completeness claim
 *             and flow, in the same order, and both self-verification
 *             paragraphs word for word from render-claims.mjs.
 *
 * Section membership is kept, because "this is a condition, not a component" is
 * something true of the element rather than a way of finding it. It is carried
 * by a lead-in sentence instead of a heading.
 */
import { sharedElements } from "./model-graph.mjs";
import { searchReachClaim, verificationClaim } from "./render-claims.mjs";
import { SECTIONS } from "./render-elements.mjs";

/* The structured rendering prints the raw section key as a heading, where it
   reads as a label. In running text it has to read as English. */
const SECTION_LEAD = {
  components: "The components are these.",
  conditions: "The feature turns on these conditions.",
  state: "It keeps this state.",
  dependencies: "It depends on these.",
  contracts: "It honours these contracts.",
  sideEffects: "It has these side effects.",
};

const located = (item) =>
  item?.file ? `\`${item.file}\`${item.anchor ? `, search \`${item.anchor}\`` : ""}` : "no source file";

/** Model text is written as sentences but is inconsistent about the full stop. */
const stopped = (sentence) => (/[.!?]$/.test(sentence) ? sentence : `${sentence}.`);

/** A list as English, so that no rendering here needs a bullet. */
const series = (parts) =>
  parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;

export function renderProse(feature, model, context) {
  const { index, checked, reach } = context;
  const out = [`# ${feature.name}`, "", feature.purpose, "", verificationClaim(model, checked), ""];

  const entries = feature.entryPoints.map((id) => {
    const item = index.get(id);
    return `${item?.name ?? id} (${located(item)})`;
  });
  out.push(`Execution begins, whether or not a person starts it, at ${series(entries)}.`, "");

  const flowName = new Map(feature.flows.map((flow) => [flow.id, flow.name]));
  const shared = sharedElements(feature, index);
  if (shared.length) {
    out.push(
      "Some of it is connective tissue, where a change reaches further than the " +
        "process being worked on. " +
        shared
          .map(({ name, flowCount, flows }) => {
            const named = flows.map((id) => flowName.get(id) ?? id);
            return `${name} is used by ${flowCount} flows: ${series(named)}.`;
          })
          .join(" "),
      ""
    );
  }

  if (feature.flows.length) {
    out.push(
      feature.flows
        .map((flow) => {
          const trigger = flow.trigger ? ` ${stopped(flow.trigger)}` : "";
          const leaves = flow.outputs?.length ? ` It leaves behind: ${flow.outputs.join("; ")}.` : "";
          return `${flow.name}:${trigger}${leaves}`;
        })
        .join(" "),
      ""
    );
  }

  if (feature.constraints?.length) {
    out.push(
      "None of the following may be broken. " +
        feature.constraints
          .map((c) => {
            /* Statements are written as sentences and already carry their stop. */
            const why = c.rationale ? ` ${stopped(c.rationale)}` : "";
            const source = c.source ? ` (source: ${c.source})` : "";
            return `${stopped(c.statement)}${why}${source}`;
          })
          .join(" "),
      ""
    );
  }

  if (feature.tests?.length) {
    out.push(
      feature.tests
        .map((test) => {
          const covers = (test.covers ?? []).map((id) => index.get(id)?.name ?? id);
          return `\`${test.file}\` covers ${covers.length ? series(covers) : "nothing recorded"}.`;
        })
        .join(" "),
      ""
    );
  }

  if (feature.completeness?.length) {
    out.push(
      "The lists that follow were each re-derived from the repository when this " +
        "was written, by running the command given with it and comparing. " +
        "Searching for anything outside one of them will not find it — that is " +
        "what the check establishes, and it is the reason not to go looking. " +
        feature.completeness
          .map(
            (claim) =>
              `All ${claim.over}, within ${claim.scope}, are ` +
              `${series(claim.files.map((f) => `\`${f}\``))}; re-derive with \`${claim.command}\`.`
          )
          .join(" "),
      ""
    );
  }

  out.push(searchReachClaim(feature, reach), "");
  for (const section of SECTIONS) {
    const items = (feature[section] ?? []).filter((item) => reach.kept.has(item.id));
    if (!items.length) continue;
    out.push(
      `${SECTION_LEAD[section]} ` +
        items
        .map((item) => `${item.name} is at ${located(item)}.${item.note ? ` ${stopped(item.note)}` : ""}`)
        .join(" "),
      ""
    );
  }

  return out.join("\n");
}

/**
 * Every string the flat rendering must still contain, and whether it does.
 *
 * Without this the comparison silently stops being about shape: a flat document
 * that quietly dropped a note or a path would lose on content, and the result
 * would read as structure winning. Checked against the flat rendering only —
 * the structured one factors shared directory prefixes out, so a full path
 * deliberately does not occur in it verbatim. Nothing can be *added* here,
 * because both renderings are written from the same feature data.
 *
 * A location is required as one string binding the file to its anchor, and that
 * string is composed here rather than by calling `located`. Asking the renderer
 * what it should have produced is a check that cannot fail. It is also why an
 * anchor is never asked for on its own: 97 of this model's 114 anchors are
 * substrings of their own element's name, so "the anchor occurs somewhere" was
 * satisfied by printing the name, and caught nothing.
 */
export function missingFacts(feature, context, prose) {
  const facts = new Set();
  const locator = (item) =>
    item.anchor ? `\`${item.file}\`, search \`${item.anchor}\`` : `\`${item.file}\``;

  for (const section of SECTIONS) {
    for (const item of feature[section] ?? []) {
      /* An entry point is located wherever it lives, but only an element that
         earned a place carries its note into either document — so requiring a
         note from an entry point that did not would fail the flat rendering for
         something the structured one leaves out too. */
      if (context.reach.kept.has(item.id)) {
        if (item.file) facts.add(locator(item));
        if (item.note) facts.add(item.note);
      } else if (feature.entryPoints.includes(item.id) && item.file) {
        facts.add(locator(item));
      }
    }
  }
  for (const claim of feature.completeness ?? []) {
    for (const file of claim.files) facts.add(file);
    facts.add(claim.command);
  }
  for (const test of feature.tests ?? []) facts.add(test.file);
  for (const constraint of feature.constraints ?? []) facts.add(constraint.statement);

  return [...facts].filter((fact) => !prose.includes(fact));
}
