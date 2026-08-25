#!/usr/bin/env node
/**
 * Report what a Feature Model is missing, by two different measures.
 *
 * Building a model loses parts of the feature systematically — whether a person
 * writes it or a generator does, since both work outward from what is already
 * named — and the losses do not surface by reading more carefully. They surface
 * by following a different path through the code. Two such paths are checked:
 *
 *   orphans   — declared but never reached by an edge, entry point or test.
 *               Usually means the tracing is unfinished.
 *   closure   — imported by a declared file but not declared itself.
 *               Usually infrastructure, occasionally a missed part of the feature.
 *
 * Neither number is a failure on its own; both are prompts to go and look.
 *
 * Usage:
 *   node scripts/check-closure.mjs models/trigger-dev [repository-root]
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { buildModel } from "./build-model.mjs";
import { checkoutFor } from "./repository.mjs";

const SECTIONS = [
  "components", "conditions", "state",
  "dependencies", "contracts", "sideEffects",
];

/**
 * A file imported from many places across the repository is shared substrate,
 * not part of any one feature. The vault's traversal rule is to include such a
 * utility by reference and never expand into it — otherwise every feature model
 * swallows the whole application.
 *
 * Measured rather than listed: a hand-maintained list of "infrastructure" names
 * silently rots, and the first thing it hides is the file you needed to see.
 */
const SUBSTRATE_IMPORTER_THRESHOLD = 8;

const IMPORT = /from\s+"([^"]+)"/g;
const SOURCE_FILE = /\.tsx?$/;

function declaredFiles(feature) {
  const files = new Set();
  for (const section of SECTIONS) {
    for (const item of feature[section] ?? []) if (item.file) files.add(item.file);
  }
  for (const test of feature.tests ?? []) files.add(test.file);
  return files;
}

/** Resolve a relative or `~/`-aliased specifier to a repository-relative path. */
function resolveImport(fromFile, specifier, repositoryRoot) {
  let base;
  if (specifier.startsWith("~/")) base = join("apps/webapp/app", specifier.slice(2));
  else if (specifier.startsWith(".")) base = normalize(join(dirname(fromFile), specifier));
  else return null; // package import — a dependency, not a file of this repository

  base = base.replace(/\.js$/, "");
  for (const suffix of [".ts", ".tsx", "/index.ts", "/index.tsx"]) {
    if (existsSync(join(repositoryRoot, base + suffix))) return base + suffix;
  }
  return null;
}

function findOrphans(feature) {
  const reached = new Set(feature.entryPoints ?? []);
  for (const flow of feature.flows ?? []) {
    for (const edge of flow.edges ?? []) {
      reached.add(edge.from);
      reached.add(edge.to);
    }
  }
  for (const test of feature.tests ?? []) {
    for (const id of test.covers ?? []) reached.add(id);
  }

  const orphans = [];
  let total = 0;
  for (const section of SECTIONS) {
    for (const item of feature[section] ?? []) {
      total++;
      if (!reached.has(item.id)) orphans.push(`${section}/${item.id}`);
    }
  }
  return { total, orphans };
}

function findUndeclaredImports(feature, repositoryRoot) {
  const declared = declaredFiles(feature);
  const referrers = new Map();

  for (const file of declared) {
    if (!SOURCE_FILE.test(file)) continue;
    const absolute = join(repositoryRoot, file);
    if (!existsSync(absolute)) continue;

    for (const [, specifier] of readFileSync(absolute, "utf8").matchAll(IMPORT)) {
      const target = resolveImport(file, specifier, repositoryRoot);
      if (!target || declared.has(target)) continue;
      if (!referrers.has(target)) referrers.set(target, []);
      referrers.get(target).push(file);
    }
  }

  const importerCount = countRepositoryImporters(repositoryRoot);
  const substrate = [];
  const candidates = [];
  for (const [file, from] of referrers) {
    const across = importerCount.get(file) ?? 0;
    const entry = { file, from, across };
    (across >= SUBSTRATE_IMPORTER_THRESHOLD ? substrate : candidates).push(entry);
  }
  // Fewest importers first: the more local a file is, the likelier it belongs
  // to this feature rather than to the application around it.
  candidates.sort((a, b) => a.across - b.across || b.from.length - a.from.length);
  return { declaredCount: declared.size, substrate, candidates };
}

/** How many files anywhere in the repository import each file. */
function countRepositoryImporters(repositoryRoot) {
  const counts = new Map();
  for (const file of sourceFiles(repositoryRoot)) {
    const absolute = join(repositoryRoot, file);
    for (const [, specifier] of readFileSync(absolute, "utf8").matchAll(IMPORT)) {
      const target = resolveImport(file, specifier, repositoryRoot);
      if (target) counts.set(target, (counts.get(target) ?? 0) + 1);
    }
  }
  return counts;
}

function sourceFiles(repositoryRoot) {
  const roots = ["apps/webapp/app", "packages", "internal-packages"];
  const found = [];
  const walk = (relative) => {
    const absolute = join(repositoryRoot, relative);
    if (!existsSync(absolute)) return;
    for (const entry of readdirSync(absolute, { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name === "dist") continue;
      const next = join(relative, entry.name);
      if (entry.isDirectory()) walk(next);
      else if (SOURCE_FILE.test(entry.name)) found.push(next);
    }
  };
  roots.forEach(walk);
  return found;
}

const [modelDir, repositoryArg] = process.argv.slice(2);
if (!modelDir) {
  console.error("usage: node scripts/check-closure.mjs <model directory> [repository root]");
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

for (const feature of model.features) {
  console.log(`${feature.name} — ${model.name} @ ${model.commit}\n`);

  const { total, orphans } = findOrphans(feature);
  console.log(`orphans: ${orphans.length} of ${total} declared elements are unconnected`);
  for (const orphan of orphans) console.log(`  ${orphan}`);

  const { declaredCount, substrate, candidates } =
    findUndeclaredImports(feature, repositoryRoot);
  console.log(`\nclosure: ${declaredCount} files declared`);
  console.log(`  ${substrate.length} are shared substrate (imported from ${SUBSTRATE_IMPORTER_THRESHOLD}+ places repository-wide)`);
  console.log(`  ${candidates.length} are local enough to be worth a look, most local first:\n`);
  for (const { file, from, across } of candidates.slice(0, 20)) {
    console.log(`    imported ${across}× repo-wide, ${from.length}× from this feature`);
    console.log(`      ${file}`);
    console.log(`      \u2190 ${from[0]}`);
  }
  console.log(
    "\nEach candidate is a judgement call: part of this feature, or part of another one."
  );
}
