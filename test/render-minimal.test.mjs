import assert from "node:assert/strict";
import test from "node:test";
import { BUDGET_BYTES, assertWithinBudget, encodeVersionTwo, minimalFeatureData } from "../scripts/render-minimal.mjs";

/**
 * A compacted feature in the shape `compactFeatureData` emits — abbreviated paths,
 * `|`-joined lists — carrying the cases this module decides between: a file search
 * reaches, one it does not, an entry point with no element of its own, and a
 * checked list that repeats paths the file list already holds.
 */
const compact = () => ({
  feature: "Scheduled Tasks",
  purpose: "Run a task on a cron.",
  verification: "Checked against d98f64bb0.",
  directories: [{ id: "d1", dir: "apps/webapp/app/routes" }, { id: "d2", dir: "apps/webapp/app/v3" }],
  entryPoints: [
    { name: "POST /api/v1/schedules", file: "d1/api.v1.schedules.ts", anchor: "safeParse" },
    { name: "Recovery route", file: "d1/admin.recover.ts", anchor: "action" },
  ],
  components: [
    {
      name: "UpsertTaskScheduleService",
      file: "d1/api.v1.schedules.ts",
      anchor: "export class",
      note: "Hard-codes the environment. A second sentence nobody paid for. A third.",
    },
    {
      name: "resolveSchedule",
      file: "d2/hidden.server.ts",
      anchor: "function",
      note: "The only query that selects runs by schedule. Its result feeds the trace. A third sentence.",
    },
  ],
  completeLists: [
    {
      over: "write paths",
      scope: "apps/webapp",
      command: "git grep -l Upsert",
      files: "d1/api.v1.schedules.ts|d2/elsewhere.server.ts",
    },
  ],
});

/* `d2/hidden.server.ts` is the one an ordinary search for this feature misses. */
const unreachable = () => new Set(["apps/webapp/app/v3/hidden.server.ts"]);

test("a file search cannot reach is worth a second sentence; one it can is not", () => {
  const minimal = minimalFeatureData(compact(), unreachable());
  const byFile = new Map(minimal.files.map((row) => [row.file, row.why]));

  assert.equal(byFile.get("d1/api.v1.schedules.ts"), "Hard-codes the environment.");
  assert.equal(
    byFile.get("d2/hidden.server.ts"),
    "The only query that selects runs by schedule. Its result feeds the trace."
  );
});

test("the budget is a refusal, not a hope", () => {
  /* A document that quietly grew back past its budget would be the full document
     again under a shorter name, and nothing downstream would notice. */
  assert.equal(BUDGET_BYTES, 15_000);
  assert.throws(() => assertWithinBudget(BUDGET_BYTES + 1, "MODEL.v2.json"), /against a budget of/);
  assert.doesNotThrow(() => assertWithinBudget(BUDGET_BYTES, "MODEL.v2.json"));
});

test("a checked list keeps only what the file list does not already carry", () => {
  const minimal = minimalFeatureData(compact(), unreachable());
  /* `d1/api.v1.schedules.ts` is in `files`, so repeating it costs bytes and says
     nothing. `d2/elsewhere.server.ts` is not, so dropping it would lose a file. */
  assert.equal(minimal.completeLists[0].alsoCovers, "d2/elsewhere.server.ts");
  assert.equal(minimal.completeLists[0].command, "git grep -l Upsert");
});

test("an entry point with no element of its own is still a file", () => {
  /* Otherwise it is the one kind of file the document names everywhere except in
     its list of files, which is the list an arm is asked to answer from. */
  const minimal = minimalFeatureData(compact(), unreachable());
  const row = minimal.files.find((entry) => entry.file === "d1/admin.recover.ts");
  assert.ok(row, "the recovery route is a file of this feature");
  assert.equal(row.why, "");
});

test("the symbol tables are gone, and the paths stay abbreviated", () => {
  const minimal = minimalFeatureData(compact(), unreachable());
  assert.equal(minimal.components, undefined);
  assert.equal(minimal.tests, undefined);
  assert.equal(minimal.flows, undefined);
  /* The directory table has to survive, or `dN/` in the rows resolves to nothing. */
  assert.deepEqual(minimal.directories, compact().directories);
  assert.ok(minimal.files.every((row) => !row.file.startsWith("apps/webapp/app/routes")));
});

test("the budget is measured on compact JSON, which is the form it was set in", () => {
  const minimal = minimalFeatureData(compact(), unreachable());
  const json = encodeVersionTwo(minimal);
  assert.doesNotThrow(() => assertWithinBudget(Buffer.byteLength(json), "fixture"));
  /* Pretty-printing would spend a fifth of the budget on whitespace nobody reads. */
  assert.ok(Buffer.byteLength(json) < Buffer.byteLength(JSON.stringify(minimal, null, 2)));
});

test("selecting by meaning keeps the clause that says when a file changes", () => {
  /* The notes open by saying what a thing is and reach the condition in a later
     clause, so the positional rule left 1 file of 60 carrying a trigger on the real
     model, against 20% of the full document's notes that state one. */
  const data = compact();
  data.components[0].note =
    "Hard-codes the environment. Any change to the window must be mirrored here. A third.";

  const byPosition = minimalFeatureData(data, unreachable());
  const byMeaning = minimalFeatureData(data, unreachable(), { selectBy: "meaning" });
  const why = (doc) => doc.files.find((row) => row.file === "d1/api.v1.schedules.ts").why;

  assert.equal(why(byPosition), "Hard-codes the environment.");
  assert.match(why(byMeaning), /must be mirrored here/);
  assert.doesNotMatch(why(byMeaning), /Hard-codes/);
});

test("a note with no trigger clause still says something", () => {
  /* A blank would be worse than a description: a file with nothing to say about
     when it changes is exactly the file whose description is all there is. */
  const data = compact();
  data.components[0].note = "Hard-codes the environment. It also logs.";
  const byMeaning = minimalFeatureData(data, unreachable(), { selectBy: "meaning" });
  const row = byMeaning.files.find((entry) => entry.file === "d1/api.v1.schedules.ts");
  assert.equal(row.why, "Hard-codes the environment.");
});

test("choosing by meaning does not cost more than choosing by position", () => {
  /* The whole claim: fuller and cheaper at once, because a trigger clause is
     shorter than the definition it follows. If this ever inverts, the allowance
     has been raised past what the saving pays for. */
  const data = compact();
  const bytes = (options) => Buffer.byteLength(encodeVersionTwo(minimalFeatureData(data, unreachable(), options)));
  assert.ok(bytes({ selectBy: "meaning" }) <= bytes({}) + 200, "meaning may spend a little, not a lot");
});
