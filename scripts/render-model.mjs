#!/usr/bin/env node
/**
 * Render each feature of a Feature Model as its own Markdown document.
 *
 * The model is stored for machines to check and for people to edit; neither of
 * those makes it readable. This turns it into the thing a person — or an agent
 * about to change the feature — actually wants: what the feature does, what its
 * processes are, and exactly where in the source each element lives.
 *
 * One document per feature, written next to that feature's own JSON. A task
 * concerns one feature, so this is the unit anything downstream wants to load;
 * a single document for the whole application would make a change to Scheduled
 * Tasks pay for every other feature in the repository.
 *
 * The rendering carries no diagrams. Mermaid spent about half the document on
 * drawing syntax, and the document is read far more often by an agent, which
 * pays for every token of it, than by a person who wants a picture.
 *
 * Usage:
 *   node scripts/render-model.mjs models/trigger-dev
 */
import { writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { decode as decodeToon, encode as encodeToon } from "@toon-format/toon";
import { buildFeatures, buildModel } from "./build-model.mjs";
import { checkCompleteness, checkEvidence, createReport } from "./check-evidence.mjs";
import { indexElements } from "./render-elements.mjs";
import { compactFeatureData } from "./render-compact.mjs";
import { assertWithinBudget, encodeVersionTwo, minimalFeatureData } from "./render-minimal.mjs";
import { VERSION_FOUR_BUDGET_BYTES, versionFourFeatureData } from "./render-version-four.mjs";
import {
  VERSION_FIVE_BUDGET_BYTES,
  encodeVersionFive,
  expandVersionFive,
  versionFiveFeatureData,
} from "./render-version-five.mjs";
import { HOW_TO_READ_DSL, encodeGraphDsl, graphFeatureData } from "./render-graph.mjs";
import { featureData } from "./render-data.mjs";
import { renderFeature } from "./render-feature.mjs";
import { checkoutFor } from "./repository.mjs";
import { declaredFilesAlsoFound, earnsAPlace, filesFoundBySearch } from "./search-reach.mjs";

/** Which features exist and where each one's model is — the only thing a reader needs before choosing one. */
const renderIndex = (model, written) =>
  [
    `# ${model.name}`,
    "",
    `Feature Models for \`${model.repository}\` at commit \`${model.commit}\`. ` +
      "One document per feature; load the one you are changing.",
    "",
    "| feature | model |",
    "|---|---|",
    ...written.map(({ name, path }) => `| ${name} | [\`${path}\`](${path}) |`),
    "",
  ].join("\n");

const [modelDir, repositoryArg] = process.argv.slice(2);
if (!modelDir) {
  console.error("usage: node scripts/render-model.mjs <model directory> [repository root]");
  process.exit(2);
}
const model = buildModel(modelDir);
let repositoryRoot;
try {
  repositoryRoot = checkoutFor(model, repositoryArg);
} catch (error) {
  console.error(`${modelDir}: ${error.message}`);
  process.exit(1);
}
const written = [];

for (const { dir, feature } of buildFeatures(modelDir)) {
  /* The header tells a reader the model was checked against the source, and a
     reader who stops searching on the strength of that is exactly the point.
     So the checks run here, and nothing is written unless they pass — a stale
     document is recoverable, one that lies about having been verified is not. */
  const report = createReport();
  const evidence = checkEvidence(feature, repositoryRoot, report);
  const claims = checkCompleteness(feature, repositoryRoot, report);
  if (report.problems.length) {
    console.error(`${feature.name}: not written — the model does not match ${repositoryRoot}`);
    for (const problem of report.problems) console.error(`  FAIL  ${problem}`);
    process.exit(1);
  }

  const index = indexElements(feature);
  const found = filesFoundBySearch(feature, repositoryRoot);
  const context = {
    index,
    checked: { ...evidence, claims },
    reach: { found, kept: earnsAPlace(feature, index, found), ...declaredFilesAlsoFound(index, found) },
  };
  const document = renderFeature(feature, model, context);
  /* The same facts again in two other shapes, one per benchmark arm that asks
     what the encoding is worth: the model's own data in the encoding everyone
     reaches for, against one built to be cheap. Written from here rather than
     by two more tools, so that every rendering comes from one reading of the
     model, checked once — separate tools would eventually disagree about which
     commit they had verified against.

     The two differ in their encoding and in nothing else, so they are encodings
     of one object and parity between them is not something there is left to
     check. What is: that neither encoding lost anything on the way out. Decode
     each and refuse to write unless it comes back identical, key order and
     all. */
  const data = compactFeatureData(featureData(feature, model, context));
  const json = JSON.stringify(data, null, 2);
  const toon = encodeToon(data);
  /* A fourth and fifth rendering, and the one place in this pipeline where facts
     are dropped on purpose. The full document is paid for on every pass, and its
     notes were measured to carry no repetition at all — so there is nothing left
     to compress and the only smaller document is one that says less. What it says
     less of is decided by the model's own rule rather than by taste: a file the
     feature's own search cannot reach keeps two sentences, everything else keeps
     one. Lossy by design, so it is never round-trip checked; it is budget checked
     instead, which is the property it actually has to keep. */
  const unreachable = new Set();
  for (const section of ["components", "conditions", "state", "dependencies", "contracts", "sideEffects"]) {
    for (const row of feature[section] ?? []) if (row.file && !found.has(row.file)) unreachable.add(row.file);
  }
  const versionTwo = minimalFeatureData(data, unreachable, { commit: model.commit });
  const versionTwoJson = encodeVersionTwo(versionTwo);
  assertWithinBudget(Buffer.byteLength(versionTwoJson), `${feature.name}: MODEL.v2.json`);

  /* Version three holds the same budget and spends it differently: the files
     stay, the edges between them arrive, and each file says less to pay for
     them. Same budget on purpose — v2 against v3 is then one question at one
     price, describe the files or connect them, rather than two documents
     differing in size and shape at once. Built from the stored feature rather
     than from `data`, because the flow edges are the thing it is for and the
     compacted document does not carry them. */
  /* One graph, two encodings, so the pair measures the encoding and nothing else.
     v3 was first rendered only as the DSL, which left it differing from every
     other arm in two variables at once — what it says and how it is written — and
     its 41.7% could not be attributed to either. */
  const graph = graphFeatureData(feature, unreachable, { commit: model.commit });
  const graphDsl = encodeGraphDsl({ ...graph, howToRead: HOW_TO_READ_DSL });
  assertWithinBudget(Buffer.byteLength(graphDsl), `${feature.name}: MODEL.v3.dsl`);
  const graphToon = encodeToon(graph);
  assertWithinBudget(Buffer.byteLength(graphToon), `${feature.name}: MODEL.v31.toon`);

  /* v2.1 is v2 with one variable changed: which sentence of a note survives. v2
     keeps the first, and the notes were written to open with what a thing *is* and
     reach the condition under which it changes in the second clause or the third —
     so on this model the positional rule left 1 file of 60 saying anything about
     when it changes, against 20% of the notes in the full document that do. This
     one keeps the clause that states a trigger. It is cheaper as well as fuller,
     because a trigger clause is shorter than the definition it follows. */
  const versionTwoOne = minimalFeatureData(data, unreachable, { commit: model.commit, selectBy: "meaning" });
  const versionTwoOneJson = encodeVersionTwo(versionTwoOne);
  assertWithinBudget(Buffer.byteLength(versionTwoOneJson), `${feature.name}: MODEL.v21.json`);

  /* v4 keeps the user-facing 15 KB ceiling. It starts from v2.1's semantic
     selection, the only compact prose variant that improved over v2 without the
     graph's thinking cost, and spends the remaining bytes on longer clauses. */
  const versionFour = versionFourFeatureData(data, unreachable, { commit: model.commit });
  const versionFourJson = JSON.stringify(versionFour);
  assertWithinBudget(
    Buffer.byteLength(versionFourJson),
    `${feature.name}: MODEL.v4.json`,
    VERSION_FOUR_BUDGET_BYTES
  );

  /* v5 halves the ceiling to 8,000 bytes, which is the first budget none of the
     layouts above can be squeezed into — so it drops what the model's own rule
     says is least load-bearing rather than writing the same facts more tightly.
     Held on both encodings, because at this size the JSON and the TOON differ by
     more than a tenth of the document and "8k" has to mean one thing.

     The paths are checked rather than trusted. Everything above verifies the
     full paths against the source *before* compaction and round-trips the
     encodings *after* it; the `dN/name` rule that connects them had no executed
     implementation anywhere in this pipeline, so a wrong id or a stale table was
     undetectable. v5 chooses its own table, which is exactly when that gap would
     bite, so it expands its own document and must reproduce the file set it was
     built from. */
  const versionFive = versionFiveFeatureData(data, unreachable, { commit: model.commit });
  const versionFiveJson = encodeVersionFive(versionFive);
  const versionFiveToon = encodeToon(versionFive);
  assertWithinBudget(
    Buffer.byteLength(versionFiveJson),
    `${feature.name}: MODEL.v5.json`,
    VERSION_FIVE_BUDGET_BYTES
  );
  assertWithinBudget(
    Buffer.byteLength(versionFiveToon),
    `${feature.name}: MODEL.v5.toon`,
    VERSION_FIVE_BUDGET_BYTES
  );
  const declaredPaths = new Set();
  for (const section of ["components", "conditions", "state", "dependencies", "contracts", "sideEffects"]) {
    for (const row of feature[section] ?? []) if (row.file) declaredPaths.add(row.file);
  }
  for (const id of feature.entryPoints ?? []) {
    const entry = index.get(id);
    if (entry?.file) declaredPaths.add(entry.file);
  }
  const expanded = expandVersionFive(versionFive);
  const lost = [...declaredPaths].filter((file) => !expanded.has(file));
  const invented = [...expanded].filter((file) => !declaredPaths.has(file));
  if (lost.length || invented.length) {
    console.error(`${feature.name}: MODEL.v5 not written — its paths do not expand back to the model's`);
    for (const file of lost) console.error(`  LOST      ${file}`);
    for (const file of invented) console.error(`  INVENTED  ${file}`);
    process.exit(1);
  }

  const renderings = [
    { file: "README.md", text: document },
    { file: "MODEL.json", text: json, note: "round-trips", decoded: JSON.parse(json) },
    { file: "MODEL.toon", text: toon, note: "round-trips", decoded: decodeToon(toon) },
    { file: "MODEL.v2.json", text: versionTwoJson, note: "lossy, under a 15,000-byte budget" },
    { file: "MODEL.v2.toon", text: encodeToon(versionTwo), note: "the same, for an arm" },
    { file: "MODEL.v3.dsl", text: graphDsl, note: "graph as a line DSL" },
    { file: "MODEL.v31.toon", text: graphToon, note: "the same graph as TOON" },
    { file: "MODEL.v21.json", text: versionTwoOneJson, note: "v2 by meaning, not by position" },
    { file: "MODEL.v21.toon", text: encodeToon(versionTwoOne), note: "the same, for an arm" },
    { file: "MODEL.v4.json", text: versionFourJson, note: "lossy, under a 15,000-byte budget" },
    { file: "MODEL.v4.toon", text: encodeToon(versionFour), note: "the same budgeted model, for an arm" },
    { file: "MODEL.v5.json", text: versionFiveJson, note: "lossy, under an 8,000-byte budget" },
    { file: "MODEL.v5.toon", text: versionFiveToon, note: "the same, for an arm" },
  ];
  for (const { file, decoded } of renderings) {
    if (decoded && JSON.stringify(decoded) !== JSON.stringify(data)) {
      console.error(`${feature.name}: ${file} not written — the encoding does not round-trip`);
      process.exit(1);
    }
  }

  for (const { file, text, note } of renderings) {
    const path = join(dir, file);
    writeFileSync(path, text);
    console.log(
      `${path} — ${text.split("\n").length} lines, ${text.length.toLocaleString()} bytes` +
        (note ? `, ${note}` : "")
    );
  }
  written.push({
    name: feature.name,
    path: relative(modelDir, join(dir, "README.md")),
    bytes: document.length,
  });
}

const indexPath = join(modelDir, "README.md");
writeFileSync(indexPath, renderIndex(model, written));
console.log(
  `${indexPath} — index of ${written.length} feature(s), ` +
    `${written.reduce((n, f) => n + f.bytes, 0).toLocaleString()} bytes across them`
);
