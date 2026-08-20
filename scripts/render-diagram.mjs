/**
 * Mermaid diagrams for a Feature Model.
 *
 * Separated from document assembly: how a graph is drawn changes for its own
 * reasons — shapes, layout, what a reader can take in at once — and none of
 * those are reasons to touch the surrounding prose.
 *
 * Shapes carry meaning, so a diagram can be read without a key:
 *   rectangle  code            diamond   condition
 *   cylinder   state           slanted   contract
 *   subroutine dependency      stadium   side effect
 */

/** Section → how an element of that section is drawn. */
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

const edgeLabel = (edge) =>
  edge.when ? `${edge.type}: ${escapeLabel(edge.when)}` : edge.type;

function draw(nodeIds, edges, index) {
  const lines = ["```mermaid", "flowchart TD"];
  for (const id of nodeIds) {
    const element = index.get(id);
    if (element) lines.push(`    ${SHAPE[element.section](nodeId(id), escapeLabel(element.name))}`);
  }
  lines.push("");
  for (const edge of edges) {
    lines.push(`    ${nodeId(edge.from)} -->|"${edgeLabel(edge)}"| ${nodeId(edge.to)}`);
  }
  lines.push("```");
  return lines.join("\n");
}

export function renderFlow(flow, index) {
  const nodeIds = new Set();
  for (const edge of flow.edges) {
    nodeIds.add(edge.from);
    nodeIds.add(edge.to);
  }
  return draw(nodeIds, flow.edges, index);
}

/** For every element, which flows it takes part in. */
export function flowsPerElement(feature) {
  const membership = new Map();
  for (const flow of feature.flows ?? []) {
    for (const edge of flow.edges ?? []) {
      for (const id of [edge.from, edge.to]) {
        if (!membership.has(id)) membership.set(id, new Set());
        membership.get(id).add(flow.id);
      }
    }
  }
  return membership;
}

/**
 * The feature in one picture.
 *
 * Showing every edge at once is unreadable and showing a chosen few is a
 * judgement a script cannot make. What it can measure is which elements more
 * than one flow depends on — the connective tissue, and the places where a
 * change reaches further than the flow being worked on.
 *
 * Entry points are kept too, together with whatever they lead to directly:
 * a way into the feature that arrives nowhere tells a reader nothing, and the
 * first thing an entry point calls is often central while belonging to only
 * one flow. Anything left without an edge is then dropped, so the picture has
 * no floating boxes.
 */
export function renderOverview(feature, index) {
  const membership = flowsPerElement(feature);
  const entryPoints = feature.entryPoints ?? [];
  const allEdges = (feature.flows ?? []).flatMap((flow) => flow.edges ?? []);

  const keep = new Set(entryPoints);
  for (const [id, flows] of membership) if (flows.size >= 2) keep.add(id);
  for (const edge of allEdges) if (entryPoints.includes(edge.from)) keep.add(edge.to);

  const edges = [];
  const connected = new Set();
  const seen = new Set();
  for (const edge of allEdges) {
    if (!keep.has(edge.from) || !keep.has(edge.to)) continue;
    const signature = `${edge.from}|${edge.type}|${edge.to}`;
    if (seen.has(signature)) continue;
    seen.add(signature);
    edges.push(edge);
    connected.add(edge.from);
    connected.add(edge.to);
  }
  return draw(connected, edges, index);
}

/** Elements several flows depend on, most-shared first. */
export function sharedElements(feature, index) {
  return [...flowsPerElement(feature)]
    .filter(([, flows]) => flows.size >= 2)
    .sort((a, b) => b[1].size - a[1].size)
    .map(([id, flows]) => ({
      id,
      name: index.get(id)?.name ?? id,
      flowCount: flows.size,
      flows: [...flows],
    }));
}
