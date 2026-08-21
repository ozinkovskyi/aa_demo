/**
 * Questions answered by reading a Feature Model's flow graph.
 *
 * Kept apart from the rendering: what the graph says about a feature does not
 * change when the way it is written down does.
 *
 * This replaced render-diagram.mjs, which drew the same graph as Mermaid. The
 * drawing was about half of every rendered document, and the document is read
 * mostly by agents that pay per token rather than by people looking at a
 * picture. The drawing code is in git history if a picture is wanted again.
 */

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
 * Elements several flows depend on, most-shared first.
 *
 * This is the part of the graph worth stating outright: an element only one
 * flow touches is local, and a change to it stays there. One that several
 * flows touch is where a change reaches past the process being worked on.
 */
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
