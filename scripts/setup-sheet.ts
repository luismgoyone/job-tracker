/**
 * Creates the "Applications" and "Timeline" tabs with their headers in the Sheet named by
 * GOOGLE_SHEET_ID. Safe to re-run: existing rows are never touched.
 *
 *   pnpm setup-sheet        (reads .env.local)
 */
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

const { ensureTabs } = await import("../src/lib/jobs/repo");
await ensureTabs();
console.log("✓ Applications and Timeline tabs are ready");
