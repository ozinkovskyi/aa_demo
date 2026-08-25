/**
 * Compose one feature as data: the same facts, in the shape the model keeps
 * them in rather than in sentences.
 *
 * Two benchmark arms are handed a serialisation of this object — one as JSON,
 * one as TOON — to answer whether a token-oriented encoding of the same
 * knowledge buys anything over the encoding everyone already reaches for. That
 * question is only about the encoding if the two arms are handed one object, so
 * they are: this module produces it once and both encoders run on it. Parity
 * between them is not checked, because there is nothing there to check.
 *
 * Parity with the two *prose* renderings is a different matter, and is what
 * fixes the content here. Every fact `render-feature.mjs` prints is carried,
 * in the same order, through the same `reach.kept` filter, with both
 * self-verification paragraphs word for word from render-claims.mjs. What is
 * dropped is the same navigation render-prose.mjs drops: headings, tables and
 * element ids. Ids go because they exist to let a reader jump between sections
 * of a document, and a caller reading data does not jump — except on flows,
 * where the shared-elements rows name flows by id and dropping it would leave
 * that column pointing at nothing.
 *
 * A field an element does not have is `null`, never absent. Every element in
 * the model has the same four fields and a missing note is an absent value, not
 * an absent field, so this is the schema being told truthfully. It also happens
 * to keep the rows uniform, which is the case TOON has a tabular form for — but
 * the shape is chosen from the schema and not from what suits an encoder, and
 * lists that are lists in the model (`outputs`, `covers`, `files`) stay lists
 * even though that costs TOON its tabular form.
 */
import { sharedElements } from "./model-graph.mjs";
import { searchReachClaim, verificationClaim } from "./render-claims.mjs";
import { SECTIONS } from "./render-elements.mjs";

/** Where an element is: a file, and a string to search for inside it. */
const located = (item) => ({ file: item?.file ?? null, anchor: item?.anchor ?? null });

export function featureData(feature, model, context) {
  const { index, checked, reach } = context;

  const data = {
    feature: feature.name,
    purpose: feature.purpose,
    verification: verificationClaim(model, checked),
    entryPoints: feature.entryPoints.map((id) => {
      const item = index.get(id);
      return { name: item?.name ?? id, ...located(item) };
    }),
  };

  const shared = sharedElements(feature, index);
  if (shared.length) {
    data.sharedAcrossFlows = shared.map(({ name, flowCount, flows }) => ({
      element: name,
      flowCount,
      flows,
    }));
  }

  if (feature.flows.length) {
    data.flows = feature.flows.map((flow) => ({
      id: flow.id,
      name: flow.name,
      trigger: flow.trigger ?? null,
      leavesBehind: flow.outputs ?? [],
    }));
  }

  if (feature.constraints?.length) {
    data.mustNotBeBroken = feature.constraints.map((constraint) => ({
      statement: constraint.statement,
      rationale: constraint.rationale ?? null,
      source: constraint.source ?? null,
    }));
  }

  if (feature.tests?.length) {
    data.tests = feature.tests.map((test) => ({
      file: test.file,
      covers: (test.covers ?? []).map((id) => index.get(id)?.name ?? id),
    }));
  }

  if (feature.completeness?.length) {
    data.completeLists = feature.completeness.map((claim) => ({
      over: claim.over,
      scope: claim.scope,
      command: claim.command,
      files: claim.files,
    }));
  }

  data.whatIsLeftOut = searchReachClaim(feature, reach);
  for (const section of SECTIONS) {
    const items = (feature[section] ?? []).filter((item) => reach.kept.has(item.id));
    if (!items.length) continue;
    data[section] = items.map((item) => ({
      name: item.name,
      ...located(item),
      note: item.note ?? null,
    }));
  }

  return data;
}
