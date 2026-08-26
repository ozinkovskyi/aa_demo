#!/usr/bin/env node
/**
 * Check a Feature Model against its schema, its own references, and the source.
 *
 * Three passes. check-schema.mjs applies the schema itself — shape, required
 * fields, patterns, enums — which this file used to restate in code of its own
 * until the two drifted. What the schema cannot express is checked here: that an
 * id is unique across sections, and that every id referenced names something
 * declared. Everything that has to look at the repository — evidence and
 * completeness — lives in check-evidence.mjs and is run from here.
 *
 * Usage:
 *   node scripts/validate-model.mjs models/trigger-dev [repository-root]
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildModel } from "./build-model.mjs";
import { checkCompleteness, checkEvidence, createReport } from "./check-evidence.mjs";
import { checkSchema, unsupportedBy } from "./check-schema.mjs";
import { checkoutFor } from "./repository.mjs";

const SCHEMA_FILE = join(
  dirname(fileURLToPath(import.meta.url)),
  "../schema/golden-feature-model.schema.json"
);
const SCHEMA = JSON.parse(readFileSync(SCHEMA_FILE, "utf8"));
const DEFS_REF = "#/$defs/";

/* A schema the checker cannot fully apply is a broken tool, not a broken model,
   and the two must not produce the same output. Asked once, before anything is
   read, because a caller told halfway through has already printed results that
   rested on rules nobody applied. */
const unsupported = unsupportedBy(SCHEMA);
if (unsupported.length) {
  console.error(`${SCHEMA_FILE}: check-schema.mjs cannot apply this schema`);
  for (const reason of unsupported) console.error(`  ${reason}`);
  process.exit(2);
}

/**
 * Flows look exactly like an element section from here — a section of the
 * feature whose entries carry ids — and are not one. An element is something
 * the feature is made of; a flow is the graph over those things, and it is
 * walked separately below. This is the only part of the mapping that cannot be
 * derived, so it is the only part written down.
 */
const NOT_AN_ELEMENT_SECTION = new Set(["flows"]);

/**
 * The sections whose entries share the feature's id namespace, read from the
 * schema instead of listed here.
 *
 * Only the names are wanted. What each section may carry was derived here too,
 * until the schema began being executed — `additionalProperties: false` states
 * it, and a second statement of the same fact in this file is exactly what
 * drifted the last two times.
 */
function elementSections() {
  const sections = [];
  for (const [section, shape] of Object.entries(SCHEMA.$defs.feature.properties)) {
    if (NOT_AN_ELEMENT_SECTION.has(section)) continue;
    const ref = shape.items?.$ref ?? "";
    if (!ref.startsWith(DEFS_REF)) continue;
    if (SCHEMA.$defs[ref.slice(DEFS_REF.length)]?.properties) sections.push(section);
  }
  return sections;
}

const SECTIONS = elementSections();

/**
 * Every id that must name something declared, and every id declared twice.
 *
 * This is the whole of what JSON Schema cannot say. A schema sees one value at
 * a time and can tell that `upsert-service` is a well-formed id; only something
 * holding the whole feature can tell whether anything is called that.
 */
function checkReferences(feature, report) {
  const owner = new Map();
  for (const section of SECTIONS) {
    for (const item of feature[section] ?? []) {
      if (owner.has(item.id)) {
        report.fail(`duplicate id "${item.id}" in ${owner.get(item.id)} and ${section}`);
      }
      owner.set(item.id, section);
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
    for (const edge of flow.edges ?? []) {
      for (const end of [edge.from, edge.to]) {
        if (!owner.has(end)) report.fail(`edge in "${flow.id}" points at undeclared "${end}"`);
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

console.log(`${model.name} @ ${model.commit} — against the schema, itself, and the source`);
checkSchema(model, SCHEMA, report);
for (const feature of model.features) {
  checkReferences(feature, report);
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
