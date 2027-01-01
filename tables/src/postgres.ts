import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { closeSync, existsSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { inputs } from "./args.ts";

const START_MS = 30_000;
// macOS has 32 shared memory segments for the whole machine and every server takes one, so a busy machine can be out of them for a while.
const SEGMENT_WAIT_MS = 180_000;
const NO_SEGMENT = "could not create shared memory segment: No space left on device";

/** A throwaway Postgres under a new temporary folder, reached by a unix socket only. */
export class Scratch {
  dir = "";
  private children = new Set<ChildProcess>();
  private server: ChildProcess | undefined;
  private bin = "";
  private closed: Promise<void> | undefined;

  /** Nothing of the caller's environment reaches the server or the tool: no PG* address, no home folder. */
  private env(): NodeJS.ProcessEnv {
    return { PATH: process.env.PATH, HOME: this.dir, TMPDIR: this.dir, LC_ALL: "C", TZ: "UTC" };
  }

  async start(): Promise<void> {
    this.dir = mkdtempSync(join(tmpdir(), "t-"));
    this.bin = findPostgres();
    const until = Date.now() + SEGMENT_WAIT_MS;
    const data = join(this.dir, "data");
    const initdb = ["-D", data, "-U", "postgres", "-A", "trust", "--locale=C", "-E", "UTF8", "--no-sync"];
    // A failed initdb removes what it made, so it can simply run again.
    await whenSegmentIsFree(until, () => this.run(join(this.bin, "initdb"), initdb));
    await whenSegmentIsFree(until, () => this.serve(data));
  }

  private async serve(data: string): Promise<void> {
    const log = join(this.dir, "log");
    const fd = openSync(log, "w");
    const settings = ["listen_addresses=", `unix_socket_directories=${this.dir}`, "fsync=off"];
    const server = spawn(join(this.bin, "postgres"), ["-D", data, ...settings.flatMap((s) => ["-c", s])], { env: this.env(), stdio: ["ignore", fd, fd] });
    closeSync(fd);
    server.on("error", () => {});
    this.server = server;
    const until = Date.now() + START_MS;
    while (server.pid !== undefined && server.exitCode === null && server.signalCode === null && Date.now() < until) {
      const ready = await this.run(join(this.bin, "pg_isready"), ["-q", "-h", this.dir, "-U", "postgres"]).then(() => true, () => false);
      if (ready) return;
      await sleep(100);
    }
    throw new Error(`Postgres did not start:\n${readFileSync(log, "utf8")}`);
  }

  url(database: string): string {
    return `postgres://postgres@localhost/${database}?host=${encodeURIComponent(this.dir)}`;
  }

  psql(database: string, ...args: string[]): Promise<string> {
    return this.run(join(this.bin, "psql"), ["-X", "-q", "-At", "-v", "ON_ERROR_STOP=1", "-h", this.dir, "-U", "postgres", "-d", database, ...args]);
  }

  /** Runs a command to its end and returns what it printed; its messages go to ours when `loud`. */
  run(command: string, args: string[], loud = false): Promise<string> {
    return new Promise((resolve, reject) => {
      const child = spawn(command, args, { env: this.env(), stdio: ["ignore", "pipe", "pipe"] });
      this.children.add(child);
      const out: Buffer[] = [];
      const err: Buffer[] = [];
      child.stdout.on("data", (chunk) => out.push(chunk));
      child.stderr.on("data", (chunk) => (loud ? process.stderr.write(chunk) : err.push(chunk)));
      child.on("error", reject);
      child.on("close", (code, signal) => {
        this.children.delete(child);
        if (code === 0) resolve(Buffer.concat(out).toString("utf8"));
        else reject(new Error(`${command} ended with ${signal ?? code}\n${Buffer.concat(err)}`));
      });
    });
  }

  /** Stops everything and removes the folder. Safe to call at any point, and more than once. */
  close(): Promise<void> {
    return (this.closed ??= this.stop());
  }

  private async stop(): Promise<void> {
    for (const child of this.children) child.kill("SIGKILL");
    const server = this.server;
    if (server?.pid !== undefined && server.exitCode === null && server.signalCode === null) {
      const ended = new Promise((resolve) => server.once("exit", resolve));
      server.kill("SIGQUIT");
      await ended;
    }
    if (this.dir) rmSync(this.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

async function whenSegmentIsFree(until: number, start: () => Promise<unknown>): Promise<void> {
  for (;;) {
    try {
      await start();
      return;
    } catch (error) {
      if (!String(error).includes(NO_SEGMENT) || Date.now() > until) throw error;
      process.stderr.write("waiting for a free shared memory segment\n");
      await sleep(2000);
    }
  }
}

/** The bin folder of the Postgres major version that inputs.json declares. */
function findPostgres(): string {
  const major = inputs.services.find((service) => service.startsWith("postgres@"))!.split("@")[1]!;
  const places = [
    ...(process.env.PATH ?? "").split(":"),
    `/usr/lib/postgresql/${major}/bin`,
  ];
  for (const place of places) {
    if (!place || !existsSync(join(place, "postgres")) || !existsSync(join(place, "initdb"))) continue;
    const version = execFileSync(join(place, "postgres"), ["--version"], { encoding: "utf8" });
    if (version.includes(`(PostgreSQL) ${major}.`)) return place;
  }
  throw new Error(`Postgres ${major} is not on this machine`);
}
