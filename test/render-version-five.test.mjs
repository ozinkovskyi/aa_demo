import assert from "node:assert/strict";
import test from "node:test";
import { encode as encodeToon } from "@toon-format/toon";
import {
  VERSION_FIVE_BUDGET_BYTES,
  encodeVersionFive,
  expandVersionFive,
  versionFiveFeatureData,
} from "../scripts/render-version-five.mjs";

/**
 * A compacted feature in the shape `compactFeatureData` emits, carrying the cases
 * this module decides between: a file whose note only says what it is, one whose
 * note says when it changes, one no search reaches, an entry point with no
 * element of its own, and a checked list repeating a path the file list holds.
 */
const compact = () => ({
  feature: "Scheduled Tasks",
  purpose: "Run a task on a cron. A second sentence nobody paid for.",
  directories: [{ id: "d1", dir: "apps/webapp/app/routes" }, { id: "d2", dir: "apps/webapp/app/v3" }],
  entryPoints: [{ name: "POST /api/v1/schedules", file: "d1/api.ts", anchor: "safeParse" }],
  components: [
    { name: "Upsert", file: "d1/upsert.ts", note: "The single write path for imperative schedules." },
    { name: "Window", file: "d1/window.ts", note: "Holds the window. Any change to it must be mirrored here." },
    { name: "Hidden", file: "d2/hidden.server.ts", note: "It is a resolver. The only query that selects runs by schedule." },
  ],
  completeLists: [
    {
      over: "write paths",
      scope: "apps/webapp, excluding tests",
      command: "git grep -l Upsert",
      files: "d1/upsert.ts|d2/elsewhere.server.ts",
    },
  ],
});

/* `d2/hidden.server.ts` is the one an ordinary search for this feature misses. */
const unreachable = () => new Set(["apps/webapp/app/v3/hidden.server.ts"]);

const five = (data = compact(), missed = unreachable()) => versionFiveFeatureData(data, missed, { commit: "abc1234" });

test("the budget is a refusal, and it binds both encodings", () => {
  /* v2 asserts the JSON and v3 the form its arm is handed. At 8,000 those two
     readings differ by more than a tenth of the document, so "8k" has to be true
     of both or it is a claim about whichever file happened to be measured. */
  assert.equal(VERSION_FIVE_BUDGET_BYTES, 8_000);
  const document = five();
  assert.ok(Buffer.byteLength(encodeVersionFive(document)) <= VERSION_FIVE_BUDGET_BYTES);
  assert.ok(Buffer.byteLength(encodeToon(document)) <= VERSION_FIVE_BUDGET_BYTES);
});

test("a note that only describes its file costs the file its prose, never its path", () => {
  /* The whole reduction. `d1/upsert.ts` says what it is, which is what opening it
     says; `d1/window.ts` says when it changes, which nothing else does. Dropping
     a path instead would cost recall, and recall is the metric. */
  const document = five();
  assert.match(document.files, /d1\/upsert\.ts/);
  assert.ok(!document.notes.some(({ file }) => file.endsWith("upsert.ts")));

  const window = document.notes.find(({ file }) => file.endsWith("window.ts"));
  assert.match(window.why, /must be mirrored here/);
  assert.doesNotMatch(window.why, /Holds the window/);
});

test("a file no search reaches keeps its note whatever the note says", () => {
  /* `d2/hidden.server.ts` opens by saying what it is and never states a trigger,
     so the reachable rule would drop it — and it is the one file a reader has no
     other route to. Search reach outranks the trigger test, not the other way. */
  const hidden = five().notes.find(({ file }) => file.endsWith("hidden.server.ts"));
  assert.match(hidden.why, /It is a resolver/);
});

test("`files` and `notes` partition the feature; no path is written twice", () => {
  const document = five();
  const listed = document.files.split("|").filter(Boolean);
  const noted = document.notes.map(({ file }) => file);
  assert.equal(new Set([...listed, ...noted]).size, listed.length + noted.length);
  /* An entry point with no element of its own is still a file, and there is no
     entry-point section left to name it in. */
  assert.ok([...listed, ...noted].some((file) => file.endsWith("api.ts")));
});

test("the document's own paths expand back to the model's", () => {
  /* The rule existed in this family only as a sentence addressed to the agent:
     full paths are checked before compaction, encodings are round-tripped after
     it, and the expansion sat between the two checks and inside neither. */
  assert.deepEqual(
    [...expandVersionFive(five())].sort(),
    [
      "apps/webapp/app/routes/api.ts",
      "apps/webapp/app/routes/upsert.ts",
      "apps/webapp/app/routes/window.ts",
      "apps/webapp/app/v3/hidden.server.ts",
    ]
  );
});

test("a corrupted directory table is caught by expanding the document", () => {
  /* Which is the point of executing the rule: a wrong id or a stale table changes
     which files the document names, and nothing else in the pipeline looks. */
  const document = five();
  document.directories[0].dir = "apps/webapp/app/wrong";
  assert.ok(![...expandVersionFive(document)].includes("apps/webapp/app/routes/upsert.ts"));
});

test("the table holds no directory the document never writes", () => {
  /* v2 inherits its table from the full compacted document and carries three ids
     that no row of v2 mentions. A table is chosen for the paths it abbreviates. */
  const document = five();
  const written = new Set([...document.files.split("|"), ...document.notes.map(({ file }) => file)]);
  for (const { id } of document.directories) {
    assert.ok([...written].some((file) => file.startsWith(`${id}/`)), `${id} abbreviates nothing`);
  }
});

test("a checked list keeps the command and drops the English restating it", () => {
  const [claim] = five().completeLists;
  assert.equal(claim.command, "git grep -l Upsert");
  assert.equal(claim.scope, undefined);
  /* `d1/upsert.ts` is already a file of the feature, so repeating it says nothing;
     `d2/elsewhere.server.ts` is not, so dropping it would lose a file. */
  assert.equal(claim.alsoCovers, "apps/webapp/app/v3/elsewhere.server.ts");
});

test("the sections v2 spends bytes on and v5 cannot afford are gone", () => {
  const document = five();
  assert.equal(document.entryPoints, undefined);
  assert.equal(document.components, undefined);
  /* One sentence of purpose: the second is orientation the task statement already
     gives, and at this budget orientation loses to a change trigger. */
  assert.equal(document.purpose, "Run a task on a cron.");
});
