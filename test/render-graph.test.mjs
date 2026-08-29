import assert from "node:assert/strict";
import test from "node:test";
import { encode } from "@toon-format/toon";
import { HOW_TO_READ_DSL, encodeGraphDsl, graphFeatureData } from "../scripts/render-graph.mjs";

/**
 * A stored feature in the shape `buildFeature` returns — `entryPoints` as element
 * ids rather than rows, flows carrying `{from, to, type}` edges — with the cases
 * this module decides between: two elements in one file, an edge that stays inside
 * a file, and a directory used by one file but written by many edges.
 */
const feature = () => ({
  name: "Scheduled Tasks",
  entryPoints: ["api-create"],
  components: [
    { id: "api-create", name: "POST /api/v1/schedules", file: "apps/webapp/app/routes/api.v1.schedules.ts", note: "Hard-codes the environment. A second sentence." },
    { id: "api-sibling", name: "PUT", file: "apps/webapp/app/routes/api.v1.schedules.$id.ts", note: "Upsert." },
    { id: "upsert", name: "UpsertTaskScheduleService", file: "apps/webapp/app/v3/services/upsert.server.ts", note: "The only write path. It also validates. A third." },
    { id: "helper", name: "helper", file: "apps/webapp/app/v3/services/upsert.server.ts", note: null },
  ],
  state: [{ id: "model", name: "TaskSchedule", file: "internal-packages/database/prisma/schema.prisma", note: "Row per environment." }],
  flows: [
    {
      id: "create",
      edges: [
        { from: "api-create", to: "upsert", type: "CALLS" },
        { from: "api-sibling", to: "upsert", type: "CALLS" },
        { from: "upsert", to: "model", type: "WRITES" },
        { from: "upsert", to: "helper", type: "CALLS" },
      ],
    },
  ],
  completeness: [{ over: "write paths", command: "git grep -l Upsert" }],
});

const lines = (text, kind) => text.split("\n").filter((line) => line.startsWith(`${kind} `));

test("an edge that stays inside one file is not an edge a reader can act on", () => {
  /* `upsert → helper` is two symbols in one file. To someone asked which files to
     open it says nothing, and it would cost a line to say it. */
  const text = encodeGraphDsl(graphFeatureData(feature(), new Set()));
  const edges = lines(text, ">");
  assert.equal(edges.length, 3);
  assert.ok(!edges.some((edge) => edge.includes("upsert.server.ts upsert.server.ts")));
});

test("the common relation is implied, the rest are named", () => {
  const text = encodeGraphDsl(graphFeatureData(feature(), new Set()));
  const written = lines(text, ">");
  /* CALLS is 61 of 139 edges on the real model; writing it out is a word per line
     that carries nothing the absence of a word would not. */
  assert.ok(written.some((edge) => edge.endsWith("WRITES")), "WRITES is worth its bytes");
  assert.ok(written.some((edge) => !/ (CALLS|WRITES|READS)$/.test(edge)), "a call says nothing extra");
  assert.ok(!written.some((edge) => edge.endsWith("CALLS")));
});

test("an entry point is resolved from its id, not read as a row", () => {
  /* `entryPoints` on a stored feature is a list of ids. Reading it as rows put
     `undefined` into the path shortener and took the renderer down. */
  const text = encodeGraphDsl(graphFeatureData(feature(), new Set()));
  const entries = lines(text, "E");
  assert.equal(entries.length, 1);
  assert.match(entries[0], /api\.v1\.schedules\.ts POST \/api\/v1\/schedules$/);
});

test("a file search cannot reach is worth a second sentence", () => {
  const reached = encodeGraphDsl(graphFeatureData(feature(), new Set()));
  const missed = encodeGraphDsl(graphFeatureData(feature(), new Set(["apps/webapp/app/v3/services/upsert.server.ts"])));
  const why = (text) => lines(text, "N").find((line) => line.includes("upsert.server.ts"));
  assert.ok(why(reached).endsWith("The only write path."));
  assert.ok(why(missed).endsWith("The only write path. It also validates."));
});

test("a directory is tabled by how often it is written, not by how many files it holds", () => {
  /* `apps/webapp/app/v3/services` holds one file here and is written by two edges
     and a node. Counting files alone left exactly those directories untabled and
     spelled out in full on every line — 1,977 bytes on the real model. */
  const text = encodeGraphDsl(graphFeatureData(feature(), new Set()));
  const tabled = lines(text, "@").map((line) => line.split(" ")[2]);
  assert.ok(tabled.includes("apps/webapp/app/v3/services"));
  assert.ok(tabled.includes("apps/webapp/app/routes"));
  assert.ok(!text.includes("apps/webapp/app/v3/services/upsert.server.ts"), "written short everywhere");
});

test("two elements in one file are one node", () => {
  const text = encodeGraphDsl(graphFeatureData(feature(), new Set()));
  assert.equal(lines(text, "N").length, 4, "four files, not five elements");
});

test("the reader is told how to read it, because it is handed nothing else", () => {
  const text = encodeGraphDsl(graphFeatureData(feature(), new Set()));
  assert.equal(lines(text, "?").length, 1);
  assert.match(text, /expand it before/);
});

test("the two encodings carry one graph, differing only in how it is written", () => {
  /* The whole point of v3.1: v3 changed what the document says *and* how it is
     written at once, so its number could be attributed to neither. */
  const graph = graphFeatureData(feature(), new Set());
  const dsl = encodeGraphDsl({ ...graph, howToRead: HOW_TO_READ_DSL });
  const toon = encode(graph);

  for (const edge of graph.edges) {
    assert.ok(dsl.includes(`> ${edge.from} ${edge.to}`), `${edge.from} in the DSL`);
    assert.ok(toon.includes(`${edge.from},${edge.to}`), `${edge.from} in the TOON`);
  }
  assert.equal(graph.files.length, dsl.split("\n").filter((line) => line.startsWith("N ")).length);
});

test("each encoding tells its reader how to read that encoding", () => {
  /* A document that tells its reader to look at line-leading characters and then
     arrives as a table of named fields has lied to the one reader it has. */
  const graph = graphFeatureData(feature(), new Set());
  assert.match(encodeGraphDsl({ ...graph, howToRead: HOW_TO_READ_DSL }), /Line 1 char is the kind/);
  assert.doesNotMatch(encode(graph), /Line 1 char is the kind/);
  assert.match(encode(graph), /`edges` is which file reaches which/);
});

test("a directory id is not written as a bare number", () => {
  /* TOON quotes a bare numeric string, so `1` pays two characters per mention to
     say what `d1` says for one. */
  const graph = graphFeatureData(feature(), new Set());
  assert.ok(graph.directories.every((row) => /^d\d+$/.test(row.id)));
  assert.doesNotMatch(encode(graph), /^\s*"\d+",/m);
});
