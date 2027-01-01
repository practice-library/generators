import { cpSync, existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { ROLES, type Source } from "./args.ts";
import type { Scratch } from "./postgres.ts";

/** The SQL that pg-delta plans from the previous version, or from an empty database, to the spec. */
export async function plan(scratch: Scratch, spec: Source, previous: Source | undefined): Promise<string> {
  const tool = pgDelta();
  const schemaApply = (dir: string, shadow: string, ...more: string[]) =>
    scratch.run(process.execPath, [
      tool, "schema", "apply", "--dir", dir, "--shadow", scratch.url(shadow), "--target", scratch.url("target"),
      // The shadow and the target are two databases of the one throwaway server.
      "--allow-same-database-identity",
      // What the tool cannot carry into its output is an error, not a warning. A function body that calls a function which is
      // not there yet stays a warning: functions are not this kind's work.
      "--strict-coverage", "--strict-data-statements",
      ...more,
    ], true);

  // Roles belong to the server and are not part of the output: they are loaded first, outside the tool.
  const roles = join(spec.folder, ROLES);
  if (existsSync(roles)) await scratch.psql("postgres", "-f", roles);
  if (previous && text(roles) !== text(join(previous.folder, ROLES))) {
    process.stderr.write(`WARNING: ${ROLES} differs between the versions; roles are not in the output, load them yourself.\n`);
  }

  for (const name of ["target", "shadow", ...(previous ? ["previous_shadow"] : [])]) {
    await scratch.psql("postgres", "-c", `create database ${name}`);
  }
  if (previous) {
    await schemaApply(withoutRoles(scratch, previous, "previous"), "previous_shadow");
  }
  return schemaApply(withoutRoles(scratch, spec, "spec"), "shadow", "--dry-run");
}

function withoutRoles(scratch: Scratch, source: Source, name: string): string {
  const copy = join(scratch.dir, name);
  const roles = join(source.folder, ROLES);
  cpSync(source.folder, copy, { recursive: true, filter: (path) => path !== roles });
  return copy;
}

function text(path: string): string {
  return existsSync(path) ? readFileSync(path, "utf8") : "";
}

/** The installed tool, which must be the version this kind's package.json pins. */
function pgDelta(): string {
  const name = "@supabase/pg-delta";
  const manifest = createRequire(import.meta.url).resolve(`${name}/package.json`);
  const installed = JSON.parse(readFileSync(manifest, "utf8"));
  const pinned = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).dependencies[name];
  if (installed.version !== pinned) throw new Error(`${name} ${installed.version} is installed, ${pinned} is pinned`);
  return join(dirname(manifest), installed.bin.pgdelta);
}
