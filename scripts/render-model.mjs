#!/usr/bin/env node
/**
 * Render a Feature Model as Markdown with one diagram per flow.
 *
 * The model is stored for machines to check and for people to edit; neither of
 * those makes it readable. This turns it into the thing a person — or an agent
 * about to change the feature — actually wants: what the feature does, how each
 * of its processes runs, and exactly where in the source each step lives.
 *
 * Shapes carry meaning, so a diagram can be read without a key:
 *   rectangle  code            diamond   condition
 *   cylinder   state           slanted   contract
 *   subroutine dependency      stadium   side effect
 *
 * The rendering is written into the model's own directory, so each application
 * keeps its readable view next to the data it came from and a second
 * application is just another folder.
 *
 * Usage:
 *   node scripts/render-model.mjs models/trigger-dev   # writes models/trigger-dev/README.md
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildModel } from "./build-model.mjs";

const SECTIONS = [
  "components", "conditions", "state",
  "dependencies", "contracts", "sideEffects",
];

/** How each section is drawn, and what its rows are called in the listing. */
const SHAPE = {
  components: (id, label) => `${id}["${label}"]`,
  conditions: (id, label) => `${id}{"${label}"}`,
  state: (id, label) => `${id}[("${label}")]`,
  dependencies: (id, label) => `${id}[["${label}"]]`,
  contracts: (id, label) => `${id}[/"${label}"/]`,
  sideEffects: (id, label) => `${id}(["${label}"])`,
};

const escapeLabel = (text) => text.replace(/"/g, "'").replace(/\s+/g, " ");

/**
 * Mermaid builds arrows out of hyphens, so a hyphenated node id is a parsing
 * hazard. Model ids stay readable; only the drawing uses underscores.
 */
const nodeId = (id) => id.replace(/-/g, "_");

function indexElements(feature) {
  const index = new Map();
  for (const section of SECTIONS) {
    for (const item of feature[section] ?? []) index.set(item.id, { ...item, section });
  }
  return index;
}

const sourceOf = (item) =>
  item.file ? `\`${item.file}${item.lines ? `:${item.lines[0]}-${item.lines[1]}` : ""}\`` : "—";

function renderFlow(flow, index) {
  const used = new Set();
  for (const edge of flow.edges) {
    used.add(edge.from);
    used.add(edge.to);
  }

  const lines = ["```mermaid", "flowchart TD"];
  for (const id of used) {
    const item = index.get(id);
    if (!item) continue;
    lines.push(`    ${SHAPE[item.section](nodeId(id), escapeLabel(item.name))}`);
  }
  lines.push("");
  for (const edge of flow.edges) {
    // A branch is only worth drawing if it says when it is taken.
    const label = edge.when ? `${edge.type}: ${escapeLabel(edge.when)}` : edge.type;
    lines.push(`    ${nodeId(edge.from)} -->|"${label}"| ${nodeId(edge.to)}`);
  }
  lines.push("```");
  return lines.join("\n");
}

function renderFeature(feature, model) {
  const index = indexElements(feature);
  const out = [];

  out.push(`## ${feature.name}`, "", feature.purpose, "");
  out.push(
    `\`${model.repository}\` at \`${model.commit}\` · ` +
      SECTIONS.map((s) => `${(feature[s] ?? []).length} ${s}`).join(" · ") +
      ` · ${feature.flows.length} flows`,
    ""
  );

  out.push("**Entry points** — where execution begins, whether or not a person starts it:", "");
  for (const id of feature.entryPoints) {
    const item = index.get(id);
    out.push(`- **${item?.name ?? id}** — ${sourceOf(item ?? {})}`);
  }
  out.push("");

  for (const flow of feature.flows) {
    out.push(`### ${flow.name}`, "");
    if (flow.trigger) out.push(`**Started by:** ${flow.trigger}`, "");
    out.push(renderFlow(flow, index), "");
    if (flow.outputs?.length) {
      out.push("**Leaves behind:**", "", ...flow.outputs.map((o) => `- ${o}`), "");
    }
  }

  if (feature.constraints?.length) {
    out.push("### Must not be broken", "");
    for (const constraint of feature.constraints) {
      out.push(`- **${constraint.statement}**`);
      if (constraint.rationale) out.push(`  ${constraint.rationale}`);
      if (constraint.source) out.push(`  *Source: ${constraint.source}*`);
    }
    out.push("");
  }

  if (feature.tests?.length) {
    out.push("### Tests", "", "| Test | Covers |", "|---|---|");
    for (const test of feature.tests) {
      const covers = (test.covers ?? [])
        .map((id) => index.get(id)?.name ?? id)
        .join(", ");
      out.push(`| \`${test.file}\` | ${covers || "—"} |`);
    }
    out.push("");
  }

  out.push("### Where everything lives", "");
  for (const section of SECTIONS) {
    const items = feature[section] ?? [];
    if (!items.length) continue;
    out.push(`**${section}**`, "", "| id | name | source |", "|---|---|---|");
    for (const item of items) {
      out.push(`| \`${item.id}\` | ${item.name} | ${sourceOf(item)} |`);
    }
    out.push("");
  }

  const notes = [...index.values()].filter((item) => item.note);
  if (notes.length) {
    out.push("### What the code does not say", "");
    for (const item of notes) out.push(`- **${item.name}** — ${item.note}`);
    out.push("");
  }

  return out.join("\n");
}

const modelDir = process.argv[2];
if (!modelDir) {
  console.error("usage: node scripts/render-model.mjs <model directory>");
  process.exit(2);
}
const model = buildModel(modelDir);

const document = [
  `# ${model.name}`,
  "",
  `Feature Models for \`${model.repository}\` at commit \`${model.commit}\`.`,
  "Every reference below was checked against that commit.",
  "",
  "*Generated by `scripts/render-model.mjs` from the JSON alongside this file.*",
  "",
  ...model.features.map((feature) => renderFeature(feature, model)),
].join("\n");

const outputPath = join(modelDir, "README.md");
writeFileSync(outputPath, document);
console.log(
  `${outputPath} — ${document.split("\n").length} lines, ` +
    `${model.features.length} feature(s), ` +
    `${model.features.reduce((n, f) => n + f.flows.length, 0)} diagrams`
);
