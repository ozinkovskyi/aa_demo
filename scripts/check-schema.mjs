/**
 * Check a model against the JSON Schema, without a JSON Schema library.
 *
 * The schema had been documentation. Nothing executed it, so the rules it
 * states — a required anchor, a hex commit, a repository-relative path — held
 * only for as long as whoever edited a model remembered them, and
 * validate-model.mjs enforced a handful of them in code of its own instead. The
 * two then drifted, in the direction that does not announce itself: that file
 * carried the looser id pattern the schema had already replaced.
 *
 * This implements the keywords the schema uses and nothing else, and refuses to
 * run against a schema that uses anything further. The refusal is the point. A
 * validator that skips a keyword it does not recognise reports a clean model
 * while leaving that rule unchecked, and a clean report is the thing someone
 * acts on. Refusing costs an error message; skipping costs the guarantee.
 */

/** Keywords that constrain a value. Every one of these is applied below. */
const ASSERTIONS = new Set([
  "$ref", "type", "const", "enum", "pattern", "minLength",
  "minimum", "minItems", "uniqueItems", "required", "properties",
  "additionalProperties", "items", "if", "then", "oneOf",
]);

/** Keywords that describe rather than constrain, and are skipped deliberately. */
const ANNOTATIONS = new Set(["$defs", "$id", "$schema", "title", "description", "examples"]);

/** Keywords whose value is a map of schemas, and whose value is one schema. */
const SCHEMA_MAP = new Set(["properties", "$defs"]);
const SCHEMA_VALUE = new Set(["items", "if", "then"]);
const SCHEMA_LIST = new Set(["oneOf"]);

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

const typeOf = (value) =>
  value === null ? "null" : Array.isArray(value) ? "array"
    : Number.isInteger(value) ? "integer" : typeof value;

/** Visit every subschema, so a guard sees the whole document rather than its root. */
function walkSchemas(node, visit) {
  if (!isObject(node)) return;
  visit(node);
  for (const [keyword, value] of Object.entries(node)) {
    if (SCHEMA_MAP.has(keyword)) Object.values(value).forEach((sub) => walkSchemas(sub, visit));
    else if (SCHEMA_VALUE.has(keyword)) walkSchemas(value, visit);
    else if (SCHEMA_LIST.has(keyword)) value.forEach((sub) => walkSchemas(sub, visit));
  }
}

/**
 * Why this module cannot check the given schema, or an empty list.
 *
 * Run once before any value is looked at, because the answer is a fact about
 * the schema and a caller that learns it halfway through a model has already
 * printed results it should not have.
 */
export function unsupportedBy(schema) {
  const reasons = new Set();
  walkSchemas(schema, (node) => {
    for (const [keyword, value] of Object.entries(node)) {
      if (!ASSERTIONS.has(keyword) && !ANNOTATIONS.has(keyword)) {
        reasons.add(`keyword "${keyword}" is not implemented`);
      }
      if (keyword === "$ref" && !value.startsWith("#/$defs/")) {
        reasons.add(`$ref "${value}" is not internal`);
      }
      if (keyword === "additionalProperties" && value !== false) {
        reasons.add(`additionalProperties must be false, not ${JSON.stringify(value)}`);
      }
    }
  });
  return [...reasons];
}

/** A `$ref`'s target, plus whatever the referring schema said alongside it. */
const resolve = (schema, root) =>
  schema.$ref ? { ...root.$defs[schema.$ref.slice("#/$defs/".length)], ...schema } : schema;

function validate(value, schema, root, path, report) {
  const rules = resolve(schema, root);
  const fail = (message) => report.fail(`${path || "model"} ${message}`);

  const allowedTypes = Array.isArray(rules.type) ? rules.type : rules.type ? [rules.type] : [];
  const actualType = typeOf(value);
  const typeMatches = allowedTypes.includes(actualType) ||
    (actualType === "integer" && allowedTypes.includes("number"));
  if (allowedTypes.length && !typeMatches) {
    return fail(`should be ${allowedTypes.join(" or ")}, is ${actualType}`);
  }
  if ("const" in rules && value !== rules.const) {
    return fail(`should be ${JSON.stringify(rules.const)}`);
  }
  if (typeof value === "number" && rules.minimum !== undefined && value < rules.minimum) {
    fail(`is less than ${rules.minimum}`);
  }

  if (rules.oneOf) {
    const matches = rules.oneOf.filter((choice) => {
      const asked = { problems: [], fail(message) { this.problems.push(message); } };
      validate(value, choice, root, path, asked);
      return !asked.problems.length;
    });
    if (matches.length !== 1) fail(`matches ${matches.length} of the ${rules.oneOf.length} allowed shapes`);
  }
  if (rules.enum && !rules.enum.includes(value)) {
    return fail(`is "${value}", which is not one of ${rules.enum.join(", ")}`);
  }

  if (typeof value === "string") {
    if (rules.minLength !== undefined && value.length < rules.minLength) {
      fail(rules.minLength === 1 ? "is empty" : `is shorter than ${rules.minLength}`);
    }
    if (rules.pattern && !new RegExp(rules.pattern).test(value)) {
      fail(`is "${value}", which does not match ${rules.pattern}`);
    }
  }

  if (Array.isArray(value)) {
    if (rules.minItems !== undefined && value.length < rules.minItems) {
      fail(`has ${value.length} item(s), fewer than the ${rules.minItems} required`);
    }
    if (rules.uniqueItems) {
      const seen = new Set();
      for (const item of value) {
        const key = JSON.stringify(item);
        if (seen.has(key)) fail(`repeats ${key}`);
        seen.add(key);
      }
    }
    if (rules.items) {
      value.forEach((item, i) => validate(item, rules.items, root, `${path}[${i}]`, report));
    }
  }

  if (isObject(value)) {
    for (const key of rules.required ?? []) {
      if (!(key in value)) fail(`is missing "${key}"`);
    }
    if (rules.properties) {
      for (const [key, sub] of Object.entries(rules.properties)) {
        if (key in value) validate(value[key], sub, root, path ? `${path}.${key}` : key, report);
      }
      if (rules.additionalProperties === false) {
        for (const key of Object.keys(value)) {
          if (!(key in rules.properties)) fail(`carries unexpected "${key}"`);
        }
      }
    }
    /* `if` decides whether `then` applies, and its own failures are not the
       model's — they are how the question was asked. So it is checked against a
       report nobody reads. */
    if (rules.if && rules.then) {
      const asked = { problems: [], fail(message) { this.problems.push(message); } };
      validate(value, rules.if, root, path, asked);
      if (!asked.problems.length) validate(value, rules.then, root, path, report);
    }
  }
}

/** Every way the model departs from the schema, appended to `report`. */
export function checkSchema(model, schema, report) {
  validate(model, schema, schema, "", report);
}

/** Validate one named definition from a schema document. */
export function checkDefinition(value, schema, name, report) {
  const definition = schema.$defs?.[name];
  if (!definition) throw new Error(`schema has no definition "${name}"`);
  validate(value, definition, schema, "", report);
}
