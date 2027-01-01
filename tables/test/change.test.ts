import assert from "node:assert/strict";
import { after, test } from "node:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { callFor, FIXTURE, generate } from "../scripts/fixture.ts";
import { Scratch } from "../src/postgres.ts";
import { setUp } from "./lib.ts";

const { base, tmp, left } = setUp();
const scratch = new Scratch();
after(() => scratch.close());

test("a second version gives only the change", async () => {
  const out = join(base, "out");
  const { code, stderr } = await generate(callFor(base, "v2", "v1", out), tmp);
  assert.equal(code, 0, stderr);
  const sql = readFileSync(join(out, "tables.sql"), "utf8");
  const statements = sql.split("\n").filter((line) => line && !/^(--|BEGIN;|COMMIT;|SET LOCAL )/.test(line));
  assert.deepEqual(statements, ['ALTER TABLE "catalogue"."nic_code" ADD COLUMN "retired_on" date;']);
  assert.match(sql, new RegExp(`^-- .* previous@${"1".repeat(40)}; do not edit\n`));
  assert.deepEqual(left(), []);
});

test("the committed output loads on an empty database, version 1 and then the change", async () => {
  await scratch.start();
  await scratch.psql("postgres", "-f", join(FIXTURE, "v2/roles.sql"), "-c", "create database target");
  for (const version of ["v1", "v2"]) await scratch.psql("target", "-f", join(FIXTURE, `generated-${version}/tables.sql`));
  const columns = "select string_agg(attname, ' ' order by attnum) from pg_attribute where attrelid = 'catalogue.nic_code'::regclass and attnum > 0";
  assert.equal(await scratch.psql("target", "-c", columns), "edition leaf wording parent_leaf retired_on\n");
  const keys = "select string_agg(conname, ' ' order by conname) from pg_constraint where conrelid = 'catalogue.nic_code'::regclass";
  assert.equal(await scratch.psql("target", "-c", keys), "ck_nic_code_b8e32c80 nic_code_edition_parent_leaf_fkey nic_code_pkey\n");
  const rights = "select has_table_privilege('app', 'catalogue.nic_code', 'select'), has_table_privilege('app', 'catalogue.nic_code', 'insert')";
  assert.equal(await scratch.psql("target", "-c", rights), "t|f\n");
});
