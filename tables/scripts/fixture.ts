import { execFileSync, spawn } from "node:child_process";
import { cpSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ENTRY = fileURLToPath(new URL("../generate", import.meta.url));
export const FIXTURE = fileURLToPath(new URL("../fixtures/one-table", import.meta.url));
// No tag and no spec commit exists for the sample, so its header names made-up ones.
export const TAG = "tables-v0.0.0";
export const VERSIONS = { v1: "1".repeat(40), v2: "2".repeat(40) };
export type Version = keyof typeof VERSIONS;

/** Puts a version of the fixture at sql/ in a new git checkout under `base`, as a spec repository holds it. */
export function checkout(base: string, version: Version): string {
  const sql = join(base, version, "sql");
  mkdirSync(dirname(sql));
  execFileSync("git", ["init", "-q", dirname(sql)]);
  cpSync(join(FIXTURE, version), sql, { recursive: true });
  return sql;
}

export function callFor(base: string, version: Version, previous: Version | "none", out: string): string[] {
  const input = previous === "none" ? ["--input", "previous=none"] : ["--input", `previous=${join(base, previous, "sql")}`, "--input-version", `previous=${VERSIONS[previous]}`];
  return ["--tag", TAG, "--spec", join(base, version, "sql"), "--spec-version", VERSIONS[version], ...input, "--out", out];
}

export type Result = { code: number | null; signal: NodeJS.Signals | null; stdout: string; stderr: string };

export function generate(args: string[], tmp: string, onStderr?: (kill: (signal: NodeJS.Signals) => void) => void): Promise<Result> {
  return new Promise((resolve, reject) => {
    const child = spawn(ENTRY, args, { cwd: tmp, env: { ...process.env, TMPDIR: tmp }, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
      onStderr?.((signal) => child.kill(signal));
    });
    child.on("error", reject);
    child.on("close", (code, signal) => resolve({ code, signal, stdout, stderr }));
  });
}
