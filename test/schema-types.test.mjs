import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";

test("generated schema types are current", () => {
  assert.doesNotThrow(() => execFileSync(
    "node", ["scripts/generate-schema-types.mjs", "--check"], { stdio: "pipe" }
  ));
});
