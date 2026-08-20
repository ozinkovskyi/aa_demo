#!/usr/bin/env node
/**
 * Check a Feature Model for internal consistency and for evidence that resolves.
 *
 * JSON Schema alone cannot express most of what matters here: that an id is
 * unique across sections, that a flow edge lands on something declared, or that
 * a line range really contains the symbol it claims. Those are checked below.
 *
 * The evidence check is the one that matters most. A model whose references
 * have rotted is worse than no model: it reads as authoritative and sends a
 * reader to the wrong place.
 *
 * Usage:
 *   node scripts/validate-model.mjs models/trigger-dev [repository-root]
 */
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { buildModel } from "./build-model.mjs";

const SOURCE_FIELDS = ["id", "name", "file", "lines", "note"];
const ALLOWED_FIELDS = {
  components: SOURCE_FIELDS,
  conditions: SOURCE_FIELDS,
  state: SOURCE_FIELDS,
  dependencies: SOURCE_FIELDS,
  contracts: SOURCE_FIELDS,
  sideEffects: SOURCE_FIELDS,
  constraints: ["id", "statement", "rationale", "source"],
  tests: ["id", "file", "name", "covers"],
};
const SECTIONS = Object.keys(ALLOWED_FIELDS);

const EDGE_TYPES = new Set([
  "CALLS", "RENDERS", "READS", "WRITES", "REQUESTS", "RETURNS",
  "TRIGGERS", "BRANCHES_TO", "EMITS", "HANDLES", "DEPENDS_ON",
]);

const ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

function createReport() {
  const problems = [];
  return {
    problems,
    fail: (message) => problems.push(message),
  };
}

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

/** Every file, line range and symbol must exist in the checked-out repository. */
function checkEvidence(feature, repositoryRoot, report) {
  let resolved = 0;
  let symbolsChecked = 0;

  for (const section of SECTIONS) {
    for (const item of feature[section] ?? []) {
      if (!item.file) continue;
      const absolute = join(repositoryRoot, item.file);
      if (!existsSync(absolute)) {
        report.fail(`${item.id}: file not found — ${item.file}`);
        continue;
      }
      resolved++;
      if (!item.lines) continue;

      const lines = readFileSync(absolute, "utf8").split("\n");
      const [first, last] = item.lines;
      if (last > lines.length) {
        report.fail(`${item.id}: line ${last} is past end of ${item.file} (${lines.length})`);
        continue;
      }

      // Only a name that looks like a symbol can be looked for; section entries
      // such as conditions are named in prose and only their range is checked.
      const symbol = (item.name ?? "").split(" — ")[0].split(".").pop().trim();
      if (!IDENTIFIER.test(symbol)) continue;
      symbolsChecked++;
      if (!lines.slice(first - 1, last).join("\n").includes(symbol)) {
        report.fail(`${item.id}: "${symbol}" is not in ${item.file}:${first}-${last}`);
      }
    }
  }
  return { resolved, symbolsChecked };
}

const [modelDir, repositoryArg] = process.argv.slice(2);
if (!modelDir) {
  console.error("usage: node scripts/validate-model.mjs <model directory> [repository root]");
  process.exit(2);
}
const repositoryRoot = repositoryArg ?? join(homedir(), "dev/bench/trigger.dev");

const model = buildModel(modelDir);
const report = createReport();

console.log(`${model.name} @ ${model.commit}`);
for (const feature of model.features) {
  checkStructure(feature, report);
  const { resolved, symbolsChecked } = checkEvidence(feature, repositoryRoot, report);
  const counts = SECTIONS.map((s) => `${s} ${(feature[s] ?? []).length}`).join(" · ");
  const edges = (feature.flows ?? []).reduce((n, f) => n + (f.edges?.length ?? 0), 0);
  console.log(`  ${feature.name}`);
  console.log(`    ${counts}`);
  console.log(`    flows ${(feature.flows ?? []).length} holding ${edges} edges`);
  console.log(`    ${resolved} references resolve, ${symbolsChecked} symbols verified in range`);
}

if (report.problems.length) {
  console.log("");
  for (const problem of report.problems) console.log(`  FAIL  ${problem}`);
  console.log(`\n${report.problems.length} problem(s)`);
  process.exit(1);
}
console.log("\nno problems");
