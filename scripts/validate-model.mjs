#!/usr/bin/env node
/**
 * Check a Feature Model for internal consistency and for evidence that resolves.
 *
 * JSON Schema alone cannot express most of what matters here: that an id is
 * unique across sections, or that a flow edge lands on something declared.
 * Those are checked below.
 *
 * Everything that has to look at the repository — evidence and completeness —
 * lives in check-evidence.mjs and is run from here.
 *
 * Usage:
 *   node scripts/validate-model.mjs models/trigger-dev [repository-root]
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildModel } from "./build-model.mjs";
import { checkCompleteness, checkEvidence, createReport } from "./check-evidence.mjs";
import { checkoutFor } from "./repository.mjs";

const SCHEMA_FILE = join(
  dirname(fileURLToPath(import.meta.url)),
  "../schema/golden-feature-model.schema.json"
);
const SCHEMA = JSON.parse(readFileSync(SCHEMA_FILE, "utf8"));
const DEFS_REF = "#/$defs/";

/**
 * Flows look exactly like an element section from here — a section of the
 * feature whose entries carry ids — and are not one. An element is something
 * the feature is made of; a flow is the graph over those things, and it is
 * walked separately below. This is the only part of the mapping that cannot be
 * derived, so it is the only part written down.
 */
const NOT_AN_ELEMENT_SECTION = new Set(["flows"]);

/**
 * Which sections exist and what each may carry, read from the schema instead of
 * restated here.
 *
 * It was restated here once, and the two drifted the moment the schema replaced
 * line ranges with anchors: every element in a correct model came back as
 * carrying an unexpected field, because this file was still the authority on a
 * question the schema had already answered.
 */
function allowedFields() {
  const allowed = {};
  for (const [section, shape] of Object.entries(SCHEMA.$defs.feature.properties)) {
    if (NOT_AN_ELEMENT_SECTION.has(section)) continue;
    const ref = shape.items?.$ref ?? "";
    if (!ref.startsWith(DEFS_REF)) continue;
    const definition = SCHEMA.$defs[ref.slice(DEFS_REF.length)];
    if (definition?.properties) allowed[section] = Object.keys(definition.properties);
  }
  return allowed;
}

const ALLOWED_FIELDS = allowedFields();
const SECTIONS = Object.keys(ALLOWED_FIELDS);

/* Both of these are stated by the schema, and nothing here runs the schema — so
   they are read out of it rather than copied. Copied, they drift silently and in
   the safe-looking direction: this file carried the looser id pattern the schema
   had already replaced, so an id the schema rejects would have passed validation
   and been written into a model. */
const EDGE_TYPES = new Set(SCHEMA.$defs.edge.properties.type.enum);
const ID_PATTERN = new RegExp(SCHEMA.$defs.id.pattern);

/** Ids, field names, and every internal reference. */
function checkStructure(feature, report) {
  const owner = new Map();
  for (const section of SECTIONS) {
    for (const item of feature[section] ?? []) {
      if (owner.has(item.id)) {
        report.fail(`duplicate id "${item.id}" in ${owner.get(item.id)} and ${section}`);
      }
      owner.set(item.id, section);

      if (!ID_PATTERN.test(item.id)) report.fail(`id "${item.id}" is not lowercase-and-hyphens`);
      for (const field of Object.keys(item)) {
        if (!ALLOWED_FIELDS[section].includes(field)) {
          report.fail(`unexpected field "${field}" on ${section}/${item.id}`);
        }
      }
    }
  }

  const componentIds = new Set((feature.components ?? []).map((c) => c.id));
  for (const id of feature.entryPoints ?? []) {
    if (!componentIds.has(id)) report.fail(`entryPoint "${id}" is not a declared component`);
  }

  for (const test of feature.tests ?? []) {
    for (const id of test.covers ?? []) {
      if (!owner.has(id)) report.fail(`test "${test.id}" covers undeclared "${id}"`);
    }
  }

  const flowIds = new Set();
  for (const flow of feature.flows ?? []) {
    if (flowIds.has(flow.id)) report.fail(`duplicate flow id "${flow.id}"`);
    flowIds.add(flow.id);
    if (!flow.name) report.fail(`flow "${flow.id}" has no name`);

    for (const edge of flow.edges ?? []) {
      for (const end of [edge.from, edge.to]) {
        if (!owner.has(end)) report.fail(`edge in "${flow.id}" points at undeclared "${end}"`);
      }
      if (!EDGE_TYPES.has(edge.type)) {
        report.fail(`edge in "${flow.id}" has unknown type "${edge.type}"`);
      }
      if (edge.type === "BRANCHES_TO" && !edge.when) {
        report.fail(`BRANCHES_TO edge in "${flow.id}" does not state its condition`);
      }
    }
  }
}

const [modelDir, repositoryArg] = process.argv.slice(2);
if (!modelDir) {
  console.error("usage: node scripts/validate-model.mjs <model directory> [repository root]");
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
const report = createReport();

console.log(`${model.name} @ ${model.commit}`);
for (const feature of model.features) {
  checkStructure(feature, report);
  const { resolved, anchorsChecked } = checkEvidence(feature, repositoryRoot, report);
  const claimsChecked = checkCompleteness(feature, repositoryRoot, report);
  const counts = SECTIONS.map((s) => `${s} ${(feature[s] ?? []).length}`).join(" · ");
  const edges = (feature.flows ?? []).reduce((n, f) => n + (f.edges?.length ?? 0), 0);
  console.log(`  ${feature.name}`);
  console.log(`    ${counts}`);
  console.log(`    flows ${(feature.flows ?? []).length} holding ${edges} edges`);
  console.log(`    ${resolved} references resolve, ${anchorsChecked} anchors occur where the model says`);
  console.log(`    ${claimsChecked} completeness claim(s) re-derived`);
}

if (report.problems.length) {
  console.log("");
  for (const problem of report.problems) console.log(`  FAIL  ${problem}`);
  console.log(`\n${report.problems.length} problem(s)`);
  process.exit(1);
}
console.log("\nno problems");
