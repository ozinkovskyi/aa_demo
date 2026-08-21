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
import { sharedElements } from "./model-graph.mjs";
import { SECTIONS, indexElements, renderIndexSection, sourceOf } from "./render-elements.mjs";

function renderFeature(feature, model, checked) {
  const index = indexElements(feature);
  const out = [];

  // The commit is not decoration: every line number below is meaningless
  // without it, so the two travel together on every rendering. The counts come
  // from checks that just ran — a document that claimed to be verified without
  // verifying anything would be the one failure this whole section exists to
  // prevent, so the rendering refuses to be written when they do not pass.
  out.push(`# ${feature.name}`, "", feature.purpose, "");
  out.push(
    `\`${model.repository}\` at \`${model.commit}\` — re-checked when this was ` +
      `written: ${checked.resolved} references resolve, ${checked.symbolsChecked} ` +
      `symbols verified in range, ${checked.claims} completeness claim(s) ` +
      "re-derived. None of it holds at any other commit: run " +
      "`git rev-parse --short HEAD` first, and if it differs, trust the code " +
      "over this document.",
    ""
  );

  out.push("## Entry points", "", "Where execution begins, whether or not a person starts it.", "");
  for (const id of feature.entryPoints) {
    const item = index.get(id);
    out.push(`- **${item?.name ?? id}** — ${sourceOf(item ?? {})}`);
  }
  out.push("");

  const shared = sharedElements(feature, index);
  if (shared.length) {
    out.push("## Shared across flows", "");
    out.push(
      "The connective tissue, where a change reaches further than the process " +
        "being worked on. Every element, shared or not, is listed with its " +
        'source under "Where everything lives".',
      ""
    );
    out.push("| shared by | element | flows |", "|---:|---|---|");
    for (const { name, flowCount, flows } of shared) {
      out.push(`| ${flowCount} flows | ${name} | ${flows.join(", ")} |`);
    }
    out.push("");
  }

  if (feature.flows.length) {
    out.push("## Flows", "");
    for (const flow of feature.flows) {
      // The id is carried because the shared-elements table names flows by id;
      // without it here that column points at nothing the reader can look up.
      out.push(`**${flow.name}** \`${flow.id}\`${flow.trigger ? ` — ${flow.trigger}` : ""}`);
      if (flow.outputs?.length) out.push(`Leaves behind: ${flow.outputs.join("; ")}.`);
      out.push("");
    }
  }

  if (feature.constraints?.length) {
    out.push("## Must not be broken", "");
    for (const constraint of feature.constraints) {
      out.push(`- **${constraint.statement}**`);
      if (constraint.rationale) out.push(`  ${constraint.rationale}`);
      if (constraint.source) out.push(`  *Source: ${constraint.source}*`);
    }
    out.push("");
  }

  if (feature.tests?.length) {
    out.push("## Tests", "", "| Test | Covers |", "|---|---|");
    for (const test of feature.tests) {
      const covers = (test.covers ?? []).map((id) => index.get(id)?.name ?? id).join(", ");
      out.push(`| \`${test.file}\` | ${covers || "—"} |`);
    }
    out.push("");
  }

  if (feature.completeness?.length) {
    out.push("## Lists that are complete", "");
    out.push(
      "Each list below was re-derived from the repository when this document " +
        "was written, by running the command beside it and comparing. Searching " +
        "for anything outside one of these lists will not find it — that is what " +
        "the check establishes, and it is the reason not to go looking.",
      ""
    );
    for (const claim of feature.completeness) {
      out.push(`**All ${claim.over}** — ${claim.scope}.`, "");
      for (const file of claim.files) out.push(`- \`${file}\``);
      out.push("", `Re-derive with: \`${claim.command}\``, "");
    }
  }

  out.push("## Where everything lives", "");
  for (const section of SECTIONS) {
    const items = feature[section] ?? [];
    if (!items.length) continue;
    // No id column: with the diagrams gone nothing in the document refers to an
    // element by id, and 114 of them cost about a tenth of the whole rendering.
    out.push(`**${section}**`, "", ...renderIndexSection(items));
  }

  const notes = [...index.values()].filter((item) => item.note);
  if (notes.length) {
    out.push("## What the code does not say", "");
    for (const item of notes) out.push(`- **${item.name}** — ${item.note}`);
    out.push("");
  }

  return out.join("\n");
}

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

  const document = renderFeature(feature, model, { ...evidence, claims });
  const path = join(dir, "README.md");
  writeFileSync(path, document);
  written.push({ name: feature.name, path: relative(modelDir, path), bytes: document.length });
  console.log(`${path} — ${document.split("\n").length} lines, ${document.length.toLocaleString()} bytes`);
}

const indexPath = join(modelDir, "README.md");
writeFileSync(indexPath, renderIndex(model, written));
console.log(
  `${indexPath} — index of ${written.length} feature(s), ` +
    `${written.reduce((n, f) => n + f.bytes, 0).toLocaleString()} bytes across them`
);
