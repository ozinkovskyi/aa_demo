/**
 * Compose one feature's Markdown document.
 *
 * Split from render-model.mjs, which drives the tool: which model directory to
 * read, which repository to check against, where files land. What a document
 * says and in what order changes when the reader's needs change; how the tool
 * is invoked changes when the pipeline around it does. Two reasons, two files.
 */
import { sharedElements } from "./model-graph.mjs";
import { SECTIONS, renderIndexSection, sourceOf } from "./render-elements.mjs";

export function renderFeature(feature, model, context) {
  const { index, checked, reach } = context;
  const out = [];

  // The counts come from checks that just ran — a document that claimed to be
  // verified without verifying anything would be the one failure this whole
  // section exists to prevent, so the rendering refuses to be written when they
  // do not pass. What the commit is worth changed with anchors: it used to
  // invalidate the whole document, because a line range means nothing anywhere
  // else. An anchor holds wherever its symbol does, so only the two things
  // genuinely tied to a commit are now disclaimed.
  out.push(`# ${feature.name}`, "", feature.purpose, "");
  out.push(
    `\`${model.repository}\` at \`${model.commit}\` — re-checked when this was ` +
      `written: ${checked.resolved} references resolve, ${checked.anchorsChecked} ` +
      `anchors occur in the file named, ${checked.claims} completeness claim(s) ` +
      "re-derived. Each element is located by a string to search for rather than " +
      "a line number, so it stays findable as the code moves. Two things do not: " +
      "the file lists under \"Lists that are complete\", and the fact that every " +
      "file named still exists. If `git rev-parse --short HEAD` differs from " +
      "above, treat those two as unchecked and the rest as still worth using.",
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
        "being worked on. Each one is located below, under " +
        '"What a search will not give you".',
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

  /* One section, not two. The index of every element and the list of notes were
     separate, which meant an element with something to say was printed twice —
     once for where it was, once for what it was — and the reader had to join
     them by name. They are the same rows. */
  out.push("## What a search will not give you", "");
  out.push(
    `\`git grep -il -E '${feature.searchTerms.join("|")}'\` returns ` +
      `${reach.found.size} files in this repository, and ${reach.alsoFound} of ` +
      `the ${reach.declared} this model declares were among them. So a file that ` +
      "search already finds, and that " +
      "carries nothing beyond being found, is left out here rather than repeated. " +
      "What remains is what the search misses, what the code does not say, and " +
      "what a checked list contains.",
    ""
  );
  for (const section of SECTIONS) {
    const items = (feature[section] ?? []).filter((item) => reach.kept.has(item.id));
    if (!items.length) continue;
    out.push(`**${section}**`, "", ...renderIndexSection(items));
  }

  return out.join("\n");
}
