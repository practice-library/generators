import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after } from "node:test";
import { checkout } from "../scripts/fixture.ts";

/** A temporary folder with both versions checked out, and an empty tmp/ in which a run must leave nothing. */
export function setUp(): { base: string; tmp: string; left: () => string[] } {
  const base = mkdtempSync(join(tmpdir(), "g-"));
  after(() => rmSync(base, { recursive: true, force: true }));
  process.on("exit", () => rmSync(base, { recursive: true, force: true }));
  checkout(base, "v1");
  checkout(base, "v2");
  const tmp = mkdtempSync(join(base, "t"));
  return { base, tmp, left: () => readdirSync(tmp) };
}
