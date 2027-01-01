// Writes the committed output of the fixture, or with --check compares it: version 1 from nothing, and the change to version 2.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { callFor, checkout, FIXTURE, generate } from "./fixture.ts";

const check = process.argv.includes("--check") ? ["--check"] : [];
let base = "";
process.on("exit", () => base && rmSync(base, { recursive: true, force: true }));
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(signal, () => process.exit(1));
base = mkdtempSync(join(tmpdir(), "s-"));
checkout(base, "v1");
checkout(base, "v2");

const samples = [
  ["v1", "none"],
  ["v2", "v1"],
] as const;
const results = await Promise.all(
  samples.map(([version, previous]) => generate([...callFor(base, version, previous, join(FIXTURE, `generated-${version}`)), ...check], base)),
);
results.forEach(({ code, signal, stdout, stderr }, i) => {
  console.log(`generated-${samples[i]![0]}: exit ${code ?? signal}${stdout ? `, ${check.length ? "differs" : "written"}: ${stdout.trim().split("\n").join(" ")}` : ""}`);
  if (code !== 0) console.error(stderr);
});
process.exitCode = results.find(({ code }) => code !== 0) ? 1 : 0;
