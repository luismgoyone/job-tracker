import { test as base, expect } from "@playwright/test";
import { encode } from "next-auth/jwt";

import {
  APPLICATION_COLUMNS,
  emptyJob,
  TIMELINE_HEADERS,
  toRow,
  type Job,
} from "../../../src/lib/jobs/model";

import { appUrl, E2E, mockSheetsUrl } from "./env";

const COOKIE = "authjs.session-token";

/** Mint a real Auth.js session cookie, the same one a Google sign-in would produce. */
async function sessionCookie(email: string) {
  const value = await encode({
    token: { name: email, email, sub: email },
    secret: E2E.authSecret,
    salt: COOKIE,
  });
  return { name: COOKIE, value, url: appUrl, httpOnly: true, sameSite: "Lax" as const };
}

export const test = base.extend<{ signInAs: (email?: string) => Promise<void> }>({
  signInAs: async ({ context }, use) => {
    await use(async (email = E2E.ownerEmail) => {
      await context.addCookies([await sessionCookie(email)]);
    });
  },
});

export { expect };

const HEADERS = APPLICATION_COLUMNS.map((c) => c.header);

/** A Sheet row for a job; unspecified fields are blank. */
export function jobRow(over: Partial<Job>): string[] {
  return toRow({ ...emptyJob(), ...over }, HEADERS);
}

/** Replace the mock Sheet's contents. */
export async function seedSheet(rows: string[][], timeline: string[][] = []) {
  await fetch(`${mockSheetsUrl}/__reset`, {
    method: "POST",
    body: JSON.stringify({
      tabs: { Applications: [HEADERS, ...rows], Timeline: [TIMELINE_HEADERS, ...timeline] },
    }),
  });
}

/** Make the next Sheets API call fail with this HTTP status. */
export async function failNextSheetsCall(status: number) {
  await fetch(`${mockSheetsUrl}/__fail`, { method: "POST", body: JSON.stringify({ status }) });
}

/** The mock Sheet's current tabs. */
export async function sheetState(): Promise<Record<string, string[][]>> {
  return (await fetch(`${mockSheetsUrl}/__state`)).json();
}

/** Change one cell by hand, as Luis would in Google Sheets. */
export async function editCell(id: string, header: string, value: string) {
  const state = await sheetState();
  const [headers, ...rows] = state.Applications;
  const row = rows.find((r) => r[0] === id);
  if (!row) throw new Error(`no row ${id}`);
  row[headers.indexOf(header)] = value;
  await fetch(`${mockSheetsUrl}/__reset`, {
    method: "POST",
    body: JSON.stringify({ tabs: state }),
  });
}
