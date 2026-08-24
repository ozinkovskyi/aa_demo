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
import { homedir } from "node:os";
import { join, relative } from "node:path";
import { buildFeatures, buildModel } from "./build-model.mjs";
import { checkCompleteness, checkEvidence, createReport } from "./check-evidence.mjs";
import { indexElements } from "./render-elements.mjs";
import { renderFeature } from "./render-feature.mjs";
import { missingFacts, renderProse } from "./render-prose.mjs";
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
const repositoryRoot = repositoryArg ?? join(homedir(), "dev/bench/trigger.dev");

const model = buildModel(modelDir);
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
  /* The same facts again with the structure taken out, for the benchmark arm
     that tests whether the structure is what helps. Written from here rather
     than by a second tool so that both renderings always come from one reading
     of the model, checked once — two tools would eventually disagree about
     which commit they had verified against. */
  const prose = renderProse(feature, model, context);
  const missing = missingFacts(feature, context, prose);
  if (missing.length) {
    console.error(`${feature.name}: prose not written — it would drop ${missing.length} fact(s)`);
    for (const fact of missing) console.error(`  MISSING  ${fact}`);
    process.exit(1);
  }

  const path = join(dir, "README.md");
  writeFileSync(path, document);
  writeFileSync(join(dir, "PROSE.md"), prose);
  written.push({ name: feature.name, path: relative(modelDir, path), bytes: document.length });
  console.log(
    `${path} — ${document.split("\n").length} lines, ${document.length.toLocaleString()} bytes\n` +
      `${join(dir, "PROSE.md")} — ${prose.split("\n").length} lines, ` +
      `${prose.length.toLocaleString()} bytes, every fact checked present`
  );
}

const indexPath = join(modelDir, "README.md");
writeFileSync(indexPath, renderIndex(model, written));
console.log(
  `${indexPath} — index of ${written.length} feature(s), ` +
    `${written.reduce((n, f) => n + f.bytes, 0).toLocaleString()} bytes across them`
);
