import { constants } from "node:os";
import { parseCall, Refused } from "./args.ts";
import { differences, fileSet, staleFiles, write } from "./out.ts";
import { plan } from "./plan.ts";
import { Scratch } from "./postgres.ts";

const scratch = new Scratch();
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
  process.on(signal, () => void scratch.close().finally(() => process.exit(128 + constants.signals[signal])));
}

/** Prints the paths written, or under --check the paths that differ, one on each line. */
async function main(): Promise<number> {
  const call = parseCall(process.argv.slice(2));
  const stale = call.check ? [] : staleFiles(call.out);
  await scratch.start();
  const files = fileSet(call.header, await plan(scratch, call.spec, call.previous));
  const paths = call.check ? differences(call.out, files) : [...files.keys()];
  if (!call.check) write(call.out, files, stale);
  for (const path of paths) console.log(path);
  return call.check && paths.length > 0 ? 3 : 0;
}

try {
  process.exitCode = await main();
} catch (error) {
  console.error(`tables: ${error instanceof Error ? error.message : error}`);
  process.exitCode = error instanceof Refused ? 2 : 1;
} finally {
  await scratch.close();
}
