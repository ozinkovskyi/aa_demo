/**
 * TypeScript view of the Golden Feature Model.
 *
 * `golden-feature-model.schema.json` remains the source of truth for what each
 * field *means*; this file deliberately does not repeat those descriptions. It
 * exists so code that reads or writes models gets completion and compile-time
 * checking, and it documents only what types express and prose would not.
 *
 * Keep in step with the schema by hand. Two declarations of one structure can
 * drift, and the first drift is silent — this file carried a `lines` tuple for
 * days after the schema had replaced line ranges with anchors. When that becomes
 * a real cost, generate this file from the schema instead of maintaining both.
 */

/** Lowercase words joined by single hyphens, unique across every section of one feature. */
export type Id = string;

/**
 * An entry in any section whose contents exist in the source.
 *
 * Components, conditions, state, dependencies, contracts and side effects all
 * share this shape — what kind of thing an entry is, is decided by the section
 * holding it, not by a field on the entry.
 */
export interface SourceItem {
  readonly id: Id;
  readonly name: string;
  /** Path from the repository root. */
  readonly file: string;
  /** A literal string occurring in `file` where this item is. Never a line number. */
  readonly anchor: string;
  readonly note?: string;
}

/** Human intent. No `file`: nothing in the source states an obligation. */
export interface Constraint {
  readonly id: Id;
  readonly statement: string;
  readonly rationale: string;
  readonly source: string;
}

/** A list claimed exhaustive, with the `git grep` that re-derives it. */
export interface Completeness {
  readonly id: Id;
  readonly over: string;
  readonly scope: string;
  /** Executed through a shell during validation, so it carries no chaining. */
  readonly command: string;
  readonly files: readonly string[];
}

export interface Test {
  readonly id: Id;
  readonly file: string;
  readonly name?: string;
  /** Ids of the items this test exercises. */
  readonly covers: readonly Id[];
}

export type EdgeType =
  | "CALLS"
  | "RENDERS"
  | "READS"
  | "WRITES"
  | "REQUESTS"
  | "RETURNS"
  | "TRIGGERS"
  | "BRANCHES_TO"
  | "EMITS"
  | "HANDLES"
  | "DEPENDS_ON";

/** Endpoints are ids of items declared in the feature's sections. */
interface EdgeEnds {
  readonly from: Id;
  readonly to: Id;
}

/**
 * One relationship, in the direction the feature flows.
 *
 * A union rather than an optional field, so that a branch without its condition
 * is a compile error rather than something validation has to catch later. This
 * is the one rule here the type system states as well as the schema does.
 */
export type FlowEdge =
  | (EdgeEnds & { readonly type: "BRANCHES_TO"; readonly when: string })
  | (EdgeEnds & { readonly type: Exclude<EdgeType, "BRANCHES_TO">; readonly when?: string });

/**
 * One named process inside a feature. A feature has several of these — creating
 * a thing, syncing it, and it firing on a timer are separate flows.
 */
export interface FeatureFlow {
  readonly id: Id;
  readonly name: string;
  readonly trigger: string;
  readonly edges: readonly FlowEdge[];
  readonly outputs: readonly string[];
}

/**
 * One feature, section by section.
 *
 * Sections list what the feature is made of; `flows` connect those items by id
 * into the separate processes it performs. There is no `evidence` section:
 * every item carries its own `file` and `anchor`, so a claim and the source
 * backing it cannot drift apart.
 */
export interface Feature {
  readonly name: string;
  readonly purpose: string;
  /** What an engineer would grep for. The rendering drops what these already find. */
  readonly searchTerms: readonly string[];
  /** Ids of components, specifically — not of items in other sections. */
  readonly entryPoints: readonly Id[];
  readonly components: readonly SourceItem[];
  readonly conditions?: readonly SourceItem[];
  readonly state?: readonly SourceItem[];
  readonly dependencies?: readonly SourceItem[];
  readonly contracts?: readonly SourceItem[];
  readonly sideEffects?: readonly SourceItem[];
  readonly constraints?: readonly Constraint[];
  readonly completeness?: readonly Completeness[];
  readonly tests?: readonly Test[];
  readonly flows: readonly FeatureFlow[];
}

export interface GoldenFeatureModel {
  /** Path to the JSON schema; what makes an editor validate a hand-written model. */
  readonly $schema?: string;
  readonly name: string;
  readonly repository: string;
  /** Abbreviated or full hex. Every check in the model is a claim about this commit. */
  readonly commit: string;
  readonly features: readonly Feature[];
}
