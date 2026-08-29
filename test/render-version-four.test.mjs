import assert from "node:assert/strict";
import test from "node:test";
import { VERSION_FOUR_BUDGET_BYTES, versionFourFeatureData } from "../scripts/render-version-four.mjs";

const compact = {
  feature: "Scheduled Tasks",
  purpose: "Run a task on a cron.",
  directories: [{ id: "d1", dir: "apps/webapp" }],
  entryPoints: [],
  components: [
    { file: "d1/schedule.ts", note: `${"when reachable changes ".repeat(20)}done.` },
    { file: "d1/hidden.ts", note: `${"when hidden changes ".repeat(30)}done.` },
  ],
  completeLists: [],
};

test("v4 stays under 15 KB and gives unreachable knowledge the larger ration", () => {
  const data = versionFourFeatureData(compact, new Set(["apps/webapp/hidden.ts"]));
  const reachable = data.files.find(({ file }) => file === "d1/schedule.ts").why;
  const hidden = data.files.find(({ file }) => file === "d1/hidden.ts").why;

  assert.equal(VERSION_FOUR_BUDGET_BYTES, 15_000);
  assert.ok(reachable.length <= 141);
  assert.ok(hidden.length > reachable.length);
});
