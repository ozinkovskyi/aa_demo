/**
 * TypeScript view of the Golden Feature Model.
 *
 * The JSON schemas remain the source of truth for what each field *means*;
 * this file deliberately does not repeat those descriptions. It exists so code
 * that reads or writes models gets completion and compile-time checking, and it
 * only documents what types express and JSON Schema cannot.
 *
 * Keep in step with the schemas by hand. Two declarations of one structure can
 * drift, and the first drift will be silent — when that becomes a real cost,
 * generate this file from the schemas instead of maintaining both.
 */

/** Lowercase-and-hyphens handle, unique across every section of one feature. */
export type Id = string;

/** Inclusive, 1-based `[first, last]`. A tuple, so a stray third element is an error. */
export type LineRange = readonly [first: number, last: number];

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
  readonly file: string;
  readonly lines?: LineRange;
  readonly note?: string;
}

/** Human intent. No `file`: nothing in the source states an obligation. */
export interface Constraint {
  readonly id: Id;
  readonly statement: string;
  readonly rationale?: string;
  readonly source?: string;
}

export interface Test {
  readonly id: Id;
  readonly file: string;
  readonly name?: string;
  /** Ids of the items this test exercises. */
  readonly covers?: readonly Id[];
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

/** One relationship, in the direction the feature flows. Endpoints are item ids. */
export interface FlowEdge {
  readonly from: Id;
  readonly to: Id;
  readonly type: EdgeType;
  /** The condition under which the edge is taken. Belongs on `BRANCHES_TO`. */
  readonly when?: string;
}

/**
 * One named process inside a feature. A feature has several of these — creating
 * a thing, syncing it, and it firing on a timer are separate flows.
 */
export interface FeatureFlow {
  readonly id: Id;
  readonly name: string;
  readonly trigger?: string;
  readonly edges: readonly FlowEdge[];
  readonly outputs?: readonly string[];
}

/**
 * One feature, section by section.
 *
 * Sections list what the feature is made of; `flows` connect those items by id
 * into the separate processes it performs. There is no `evidence` section:
 * every item carries its own `file` and `lines`, so a claim and the source
 * backing it cannot drift apart.
 */
export interface Feature {
  readonly name: string;
  readonly purpose: string;
  readonly entryPoints: readonly Id[];
  readonly components: readonly SourceItem[];
  readonly conditions?: readonly SourceItem[];
  readonly state?: readonly SourceItem[];
  readonly dependencies?: readonly SourceItem[];
  readonly contracts?: readonly SourceItem[];
  readonly sideEffects?: readonly SourceItem[];
  readonly constraints?: readonly Constraint[];
  readonly tests?: readonly Test[];
  readonly flows: readonly FeatureFlow[];
}

export interface GoldenFeatureModel {
  /** Path to the JSON schema; what makes an editor validate a hand-written model. */
  readonly $schema?: string;
  readonly name: string;
  readonly repository: string;
  readonly commit: string;
  readonly features: readonly Feature[];
}
