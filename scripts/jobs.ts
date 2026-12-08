/**
 * CLI for the /track-jobs and /apply-job skills. Prints JSON; see src/lib/jobs/cli.ts.
 *
 *   pnpm -s jobs list        (reads .env.local)
 */
import { loadEnvConfig } from "@next/env";

async function main() {
  loadEnvConfig(process.cwd(), false, { info: () => {}, error: console.error });
  const { runJobs } = await import("../src/lib/jobs/cli");
  const { code, out } = await runJobs(process.argv.slice(2));
  const text = JSON.stringify(out, null, 2);
  if (code === 0) console.log(text);
  else console.error(text);
  process.exit(code);
}

main().catch((error) => {
  console.error(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }));
  process.exit(1);
});
