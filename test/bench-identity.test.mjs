import assert from "node:assert/strict";
import test from "node:test";
import {
  CAPTURE_FILES, CONDITION_FILES, SCORING_FILES,
  assertDisjoint, captureIdentity, conditionIdentity, recordShape, scoringIdentity,
} from "../scripts/bench/identity.mjs";
import { BENCHMARK_SCHEMA } from "../scripts/benchmark-schema.mjs";

const declared = { tools: ["Read", "Grep", "Glob"], permissionMode: "dontAsk" };
const answerSchema = { type: "object", properties: { files: { type: "array" } } };
const condition = (over = {}) =>
  conditionIdentity({ sdkVersion: "0.3.247", answerSchema, declared, ...over }).conditionSha256;

test("the three identities cover disjoint source", () => {
  assert.equal(assertDisjoint(), true);
  /* The defect this guards is silent, so it is worth proving the guard fires. */
  assert.throws(
    () => assertDisjoint([["condition", ["a.mjs"]], ["capture", ["a.mjs"]]]),
    /a\.mjs is in both condition and capture/
  );
});

test("no source file belongs to two identities", () => {
  const all = [...CONDITION_FILES, ...CAPTURE_FILES, ...SCORING_FILES];
  assert.equal(new Set(all).size, all.length);
});

test("the condition moves when the agent moves", () => {
  const base = condition();
  assert.equal(condition(), base, "same inputs, same identity");
  assert.notEqual(condition({ sdkVersion: "0.3.248" }), base, "the SDK carries its own runtime");
  assert.notEqual(condition({ declared: { ...declared, tools: ["Read"] } }), base, "a narrower toolset is a different agent");
  assert.notEqual(condition({ answerSchema: { type: "string" } }), base, "the answer schema is sent to the model");
});

test("recording more about a run does not rotate the condition", () => {
  const before = condition();
  const capture = captureIdentity({ runDefinition: { properties: { sessionId: {} } } });
  const wider = captureIdentity({ runDefinition: { properties: { sessionId: {}, passes: {} } } });
  assert.notEqual(capture, wider, "a wider record is a different capture");
  assert.equal(condition(), before, "and the condition is untouched by it");
});

test("re-reading a record does not rotate the condition", () => {
  const before = condition();
  const scoring = scoringIdentity({ thresholds: { helpsAt: 0.25, indistinguishableAt: 0.1 }, scoringVersion: "1" });
  const moved = scoringIdentity({ thresholds: { helpsAt: 0.2, indistinguishableAt: 0.1 }, scoringVersion: "1" });
  assert.notEqual(scoring, moved, "moving a threshold is a different scoring identity");
  assert.equal(condition(), before, "and cannot silently change what a finished matrix means");
});

test("the condition is reported alongside its hash, not only as a hash", () => {
  const { condition: reported, conditionSha256 } = conditionIdentity({
    sdkVersion: "0.3.247", answerSchema, declared,
  });
  assert.equal(reported.sdkVersion, "0.3.247");
  assert.deepEqual(reported.tools, ["Read", "Grep", "Glob"]);
  assert.match(conditionSha256, /^[0-9a-f]{64}$/);
});

test("the record shape resolves what it references, so capture is not blind to it", () => {
  const shape = recordShape(BENCHMARK_SCHEMA);
  /* A definition full of $refs describes almost nothing on its own. Hashing
     `$defs.runRecord` directly meant a field added to `observedCondition` — a real
     change to what every run records — left the capture identity untouched. */
  assert.ok(shape.observedCondition, "a referenced definition is resolved into the shape");
  assert.ok(shape.pass && shape.toolCall && shape.agentUsage && shape.runUsage);

  const narrowed = structuredClone(shape);
  delete narrowed.observedCondition.properties.agentsAvailable;
  assert.notEqual(
    captureIdentity({ runDefinition: shape }),
    captureIdentity({ runDefinition: narrowed }),
    "changing a referenced definition must rotate the capture identity"
  );
  /* And still costs the condition nothing. */
  assert.equal(condition(), condition());
});
