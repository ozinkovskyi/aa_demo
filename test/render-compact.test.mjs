import assert from "node:assert/strict";
import test from "node:test";
import { compactFeatureData, expandFeatureData } from "../scripts/render-compact.mjs";

/**
 * A feature in the shape `featureData` composes, small but carrying every field
 * the compaction touches: a repeated directory, a directory used once, a list
 * that is empty, and a row whose fields this module does not name.
 */
const feature = () => ({
  feature: "Scheduled Tasks",
  purpose: "Run a task on a cron.",
  verification: "Checked against c668b72c3.",
  entryPoints: [
    { name: "POST /api/v1/schedules", file: "apps/webapp/app/routes/api.v1.schedules.ts", anchor: "safeParse" },
    { name: "New schedule form", file: "apps/webapp/app/routes/resources.new.tsx", anchor: "action" },
  ],
  sharedAcrossFlows: [
    { element: "UpsertTaskScheduleService.call", flowCount: 3, flows: ["create", "edit", "delete"] },
  ],
  flows: [
    { id: "create", name: "Create", trigger: "POST", leavesBehind: ["TaskSchedule"] },
    { id: "delete", name: "Delete", trigger: "DELETE", leavesBehind: [] },
  ],
  tests: [{ file: "internal-packages/schedule-engine/test/engine.test.ts", covers: ["ScheduleEngine.register"] }],
  completeLists: [
    {
      over: "write paths",
      scope: "apps/webapp",
      command: "git grep -l UpsertTaskScheduleService",
      files: ["apps/webapp/app/routes/api.v1.schedules.ts", "apps/webapp/app/v3/services/upsert.server.ts"],
    },
  ],
  whatIsLeftOut: "Files search already finds.",
  components: [
    { name: "UpsertTaskScheduleService", file: "apps/webapp/app/v3/services/upsert.server.ts", anchor: "export class", note: null },
    { name: "DeleteTaskScheduleService", file: "apps/webapp/app/v3/services/delete.server.ts", anchor: "export class", note: "The only delete path." },
  ],
});

test("compaction is reversible, field for field and key for key", () => {
  const data = feature();
  const expanded = expandFeatureData(compactFeatureData(data));
  /* Key order too: a document whose fields reordered is one that two runs
     cannot be compared across, which is why the encoders are checked this way. */
  assert.equal(JSON.stringify(expanded), JSON.stringify(data));
});

test("a row keeps fields this module does not name", () => {
  /* The regression. `flowCount` was dropped for two weeks because the mapping
     listed the fields to keep, and the row upstream had three. */
  const compact = compactFeatureData(feature());
  assert.equal(compact.sharedAcrossFlows[0].flowCount, 3);
  assert.equal(compact.sharedAcrossFlows[0].flows, "create|edit|delete");
});

test("only a directory used more than once is tabled", () => {
  const compact = compactFeatureData(feature());
  const tabled = compact.directories.map((row) => row.dir);
  assert.ok(tabled.includes("apps/webapp/app/routes"), "used by two entry points");
  assert.ok(tabled.includes("apps/webapp/app/v3/services"), "used by two components");
  assert.ok(
    !tabled.includes("internal-packages/schedule-engine/test"),
    "used once — an id to resolve for nothing saved"
  );
  assert.equal(compact.tests[0].file, "internal-packages/schedule-engine/test/engine.test.ts");
});

test("a file at the repository root is left whole", () => {
  /* `slice(0, lastIndexOf("/"))` returns -1 for a root file and chops its last
     character, so two of them would be tabled under `package.jso` and written
     `d1/n`. Nothing in the pipeline would have noticed. */
  const data = feature();
  data.components = [
    { name: "manifest", file: "package.json", anchor: "name", note: null },
    { name: "lockfile", file: "package-lock.json", anchor: "name", note: null },
  ];
  const compact = compactFeatureData(data);
  assert.deepEqual(compact.components.map((row) => row.file), ["package.json", "package-lock.json"]);
  assert.ok(!compact.directories.some((row) => row.dir === "package.jso"));
});

test("an empty list comes back empty, not as one empty string", () => {
  const compact = compactFeatureData(feature());
  assert.equal(compact.flows[1].leavesBehind, "");
  assert.deepEqual(expandFeatureData(compact).flows[1].leavesBehind, []);
});

test("a value containing the separator is refused rather than silently split", () => {
  /* The `|` join is safe because no name in either checked-in model contains
     one. That is a fact about today's models, not a property of the encoding,
     so the check has to hold it rather than the comment. */
  const data = feature();
  data.sharedAcrossFlows[0].flows = ["create|edit"];
  assert.throws(() => compactFeatureData(data), /not reversible/);
});

test("the reader's own guidance travels with the document", () => {
  const compact = compactFeatureData(feature());
  const keys = Object.keys(compact);
  assert.equal(keys[keys.indexOf("purpose") + 1], "howToRead");
  assert.equal(keys[keys.indexOf("verification") + 1], "directories");
  assert.match(compact.howToRead, /expand it to the full repository path/);
});
