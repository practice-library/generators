import assert from "node:assert/strict";
import { appendFileSync, cpSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { callFor, FIXTURE, generate } from "../scripts/fixture.ts";
import { differences, fileSet } from "../src/out.ts";
import { setUp } from "./lib.ts";

const { base, tmp, left } = setUp();

test("--check is exit 3 on a hand edit, names the file and writes nothing", async () => {
  const out = join(base, "out");
  cpSync(join(FIXTURE, "generated-v1"), out, { recursive: true });
  appendFileSync(join(out, "tables.sql"), "-- by hand\n");
  const edited = readFileSync(join(out, "tables.sql"), "utf8");
  const { code, stdout, stderr } = await generate([...callFor(base, "v1", "none", out), "--check"], tmp);
  assert.deepEqual([code, stdout], [3, "tables.sql\n"], stderr);
  assert.equal(readFileSync(join(out, "tables.sql"), "utf8"), edited);
  assert.deepEqual(left(), []);
});

// The comparison alone, without a server for each case.
const files = fileSet("a header", "select 1;\n");
const cases: [string, (out: string) => void, string[]][] = [
  ["the same files", () => {}, []],
  ["a hand edit", (out) => appendFileSync(join(out, "tables.sql"), " "), ["tables.sql"]],
  ["a missing file", (out) => rmSync(join(out, "GENERATED")), ["GENERATED"]],
  ["a file the generator would not write", (out) => (mkdirSync(join(out, "in")), writeFileSync(join(out, "in/more.sql"), "")), ["in/more.sql"]],
  ["a link in place of a file", (out) => (rmSync(join(out, "GENERATED")), symlinkSync(join(out, "tables.sql"), join(out, "GENERATED"))), ["GENERATED"]],
  ["no folder", (out) => rmSync(out, { recursive: true }), ["GENERATED", "tables.sql"]],
];
for (const [i, [name, edit, paths]] of cases.entries()) {
  test(`what differs: ${name}`, () => {
    const out = join(base, `out-${i}`);
    mkdirSync(out);
    for (const [path, text] of files) writeFileSync(join(out, path), text);
    edit(out);
    assert.deepEqual(differences(out, files), paths);
  });
}
