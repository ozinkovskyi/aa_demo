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
 * Parity with the written document is a different matter, and is what fixes
 * the content here. Every fact `render-feature.mjs` prints is carried, in the
 * same order, through the same `reach.kept` filter, with both
 * self-verification paragraphs word for word from render-claims.mjs. What is
 * dropped is navigation: headings, tables and element ids. Ids go because they
 * exist to let a reader jump between sections
 * of a document, and a caller reading data does not jump — except on flows,
 * where the shared-elements rows name flows by id and dropping it would leave
 * that column pointing at nothing.
 *
 * A field an element does not have is `null`, never absent. Every element in
 * the model has the same four fields and a missing note is an absent value, not
 * an absent field, so this is the schema being told truthfully. It also happens
 * to keep the rows uniform, which is the case TOON has a tabular form for, and
 * the measurement is worth recording: omitting the key instead costs 1,383
 * characters, because one non-uniform row drops a whole section out of that
 * form.
 *
 * This module used to add that lists which are lists in the model (`outputs`,
 * `covers`, `files`) stay lists even where that costs TOON its tabular form,
 * the shape being chosen from the schema rather than from what suits an
 * encoder. That rule was withdrawn deliberately, not forgotten: four sections
 * were paying a whole section's worth of tabular form for one nested array
 * each, and on the larger of the two checked-in models the honest total came to
 * a tenth of the document. The shape here is still the schema's; flattening it
 * for the encoder now happens afterwards, in render-compact.mjs, so that this
 * module can go on being read as what the facts are.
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
