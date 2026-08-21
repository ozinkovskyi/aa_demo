#!/usr/bin/env node
/**
 * Assemble a split model directory into one document matching the schema.
 *
 * A model is stored as a directory so that each section stays small enough to
 * read and edit by hand, and so that adding a feature means adding a folder
 * rather than growing one file. Consumers — validation, rendering, anything
 * that reads a whole feature — want the assembled document instead.
 *
 *   models/<application>/
 *     application.json          name, repository, commit
 *     <feature-slug>/
 *       feature.json            name, purpose, entryPoints
 *       components.json         …and one file per remaining section
 *
 * Usage:
 *   node scripts/build-model.mjs models/trigger-dev            # print JSON
 *   node scripts/build-model.mjs models/trigger-dev > out.json
 */
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";

/** Section name in the assembled document → file holding it. */
const SECTION_FILES = {
  components: "components.json",
  conditions: "conditions.json",
  state: "state.json",
  dependencies: "dependencies.json",
  contracts: "contracts.json",
  sideEffects: "side-effects.json",
  constraints: "constraints.json",
  completeness: "completeness.json",
  tests: "tests.json",
  flows: "flows.json",
};

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new Error(`${file}: ${error.message}`);
  }
}

/** Feature directories are every subdirectory of the application directory. */
function featureDirectories(applicationDir) {
  return readdirSync(applicationDir)
    .map((entry) => join(applicationDir, entry))
    .filter((entry) => statSync(entry).isDirectory())
    .sort();
}

function buildFeature(featureDir) {
  const featureFile = join(featureDir, "feature.json");
  if (!existsSync(featureFile)) {
    throw new Error(`${featureDir}: missing feature.json`);
  }
  const feature = readJson(featureFile);

  // A missing section file means the section is empty, not that the model is
  // broken — sections are filled in over several passes.
  for (const [section, file] of Object.entries(SECTION_FILES)) {
    const path = join(featureDir, file);
    feature[section] = existsSync(path) ? readJson(path) : [];
  }
  return feature;
}

/**
 * Features paired with the directory each was read from.
 *
 * The schema forbids extra properties on a feature, and a path to the model's
 * own files would not belong in a description of someone else's code anyway.
 * So anything that writes next to a feature — the renderer — asks for the pair
 * rather than reading a directory back off the feature.
 */
export function buildFeatures(applicationDir) {
  return featureDirectories(applicationDir).map((dir) => ({ dir, feature: buildFeature(dir) }));
}

export function buildModel(applicationDir) {
  const applicationFile = join(applicationDir, "application.json");
  if (!existsSync(applicationFile)) {
    throw new Error(`${applicationDir}: missing application.json`);
  }
  return {
    ...readJson(applicationFile),
    features: buildFeatures(applicationDir).map(({ feature }) => feature),
  };
}

const invokedDirectly = process.argv[1]?.endsWith("build-model.mjs");
if (invokedDirectly) {
  const applicationDir = process.argv[2];
  if (!applicationDir) {
    console.error("usage: node scripts/build-model.mjs <model directory>");
    process.exit(2);
  }
  process.stdout.write(JSON.stringify(buildModel(applicationDir), null, 2) + "\n");
}
