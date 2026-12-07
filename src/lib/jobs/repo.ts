import { range, sheetsFetch, columnLetter } from "@/lib/sheets/client";

import {
  APPLICATION_COLUMNS,
  clampCell,
  newJobId,
  parseApplications,
  parseTimeline,
  TIMELINE_HEADERS,
  timelineRow,
  toRow,
  type Job,
  type TimelineEvent,
} from "./model";
import { canonicalUrl } from "./url";

const APPLICATIONS = "Applications";
const TIMELINE = "Timeline";

/** Today as YYYY-MM-DD in Manila, where Luis lives. */
export function today(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
}

async function readTab(tab: string): Promise<string[][]> {
  const data = await sheetsFetch<{ values?: string[][] }>(`/values/${range(tab)}`);
  return data.values ?? [];
}

/** Creates the two tabs and their header rows when missing. Never touches existing rows. */
export async function ensureTabs(): Promise<void> {
  const meta = await sheetsFetch<{ sheets: { properties: { title: string } }[] }>(
    "?fields=sheets.properties.title",
  );
  const titles = new Set(meta.sheets.map((s) => s.properties.title));
  const missing = [APPLICATIONS, TIMELINE].filter((t) => !titles.has(t));
  if (missing.length) {
    await sheetsFetch(":batchUpdate", {
      method: "POST",
      body: JSON.stringify({
        requests: missing.map((title) => ({ addSheet: { properties: { title } } })),
      }),
    });
  }
  const headers: [string, string[]][] = [
    [APPLICATIONS, APPLICATION_COLUMNS.map((c) => c.header)],
    [TIMELINE, TIMELINE_HEADERS],
  ];
  for (const [tab, row] of headers) {
    const first = await sheetsFetch<{ values?: string[][] }>(`/values/${range(tab, "A1:1")}`);
    if (!first.values?.[0]?.some((cell) => String(cell).trim())) {
      await sheetsFetch(`/values/${range(tab, "A1")}?valueInputOption=RAW`, {
        method: "PUT",
        body: JSON.stringify({ values: [row] }),
      });
    }
  }
}

async function appendTimeline(event: TimelineEvent): Promise<void> {
  await sheetsFetch(
    `/values/${range(TIMELINE, "A:D")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    {
      method: "POST",
      body: JSON.stringify({ values: [timelineRow(event)] }),
    },
  );
}

export async function listJobs(): Promise<Job[]> {
  return parseApplications(await readTab(APPLICATIONS));
}

export async function getJob(id: string): Promise<{ job: Job; timeline: TimelineEvent[] } | null> {
  const [applications, timeline] = await Promise.all([readTab(APPLICATIONS), readTab(TIMELINE)]);
  const job = parseApplications(applications).find((j) => j.id === id);
  if (!job) return null;
  const events = parseTimeline(timeline)
    .map((e, i) => ({ e, i }))
    .filter(({ e }) => e.jobId === id)
    // Newest first; rows added later win ties on the same date.
    .sort((a, b) => b.e.date.localeCompare(a.e.date) || b.i - a.i)
    .map(({ e }) => e);
  return { job, timeline: events };
}

export type CreateResult =
  { ok: true; job: Job } | { ok: false; reason: "duplicate"; existingId: string };

export async function createJob(input: Omit<Job, "id" | "lastUpdate">): Promise<CreateResult> {
  const values = await readTab(APPLICATIONS);
  const url = canonicalUrl(input.url);
  if (url) {
    const existing = parseApplications(values).find((j) => j.url && canonicalUrl(j.url) === url);
    if (existing) return { ok: false, reason: "duplicate", existingId: existing.id };
  }
  const job: Job = {
    ...input,
    id: newJobId(),
    url,
    lastUpdate: today(),
    description: clampCell(input.description),
    answersGiven: clampCell(input.answersGiven),
    notes: clampCell(input.notes),
  };
  const headers = values[0]?.length ? values[0] : APPLICATION_COLUMNS.map((c) => c.header);
  await sheetsFetch(
    `/values/${range(APPLICATIONS, "A:A")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    { method: "POST", body: JSON.stringify({ values: [toRow(job, headers)] }) },
  );
  await appendTimeline({ jobId: job.id, date: today(), event: "Added", source: "Dashboard" });
  return { ok: true, job };
}

export type UpdateResult = { ok: true; job: Job } | { ok: false; reason: "not-found" };

/** Re-reads the tab and finds the row by ID at write time, so hand edits and re-sorts are safe. */
export async function updateJob(
  id: string,
  patch: Partial<Omit<Job, "id">>,
): Promise<UpdateResult> {
  const values = await readTab(APPLICATIONS);
  const headers = values[0] ?? [];
  const idCol = headers.findIndex((h) => String(h).trim() === "ID");
  const rowIndex =
    idCol < 0 ? -1 : values.findIndex((r, i) => i > 0 && String(r[idCol] ?? "").trim() === id);
  if (rowIndex < 0) return { ok: false, reason: "not-found" };

  const [current] = parseApplications([headers, values[rowIndex]]);
  const job: Job = { ...current, ...patch, id, lastUpdate: today() };
  for (const key of ["description", "answersGiven", "notes"] as const)
    job[key] = clampCell(job[key]);
  if (patch.url !== undefined) job.url = canonicalUrl(patch.url);

  // Keep cells under columns we don't know about (e.g. a hand-added "Recruiter" column).
  const known = toRow(job, headers);
  const cells = headers.map((h, i) =>
    APPLICATION_COLUMNS.some((c) => c.header === String(h).trim())
      ? known[i]
      : String(values[rowIndex][i] ?? ""),
  );
  const sheetRow = rowIndex + 1;
  await sheetsFetch(
    `/values/${range(APPLICATIONS, `A${sheetRow}:${columnLetter(headers.length - 1)}${sheetRow}`)}?valueInputOption=RAW`,
    { method: "PUT", body: JSON.stringify({ values: [cells] }) },
  );
  if (patch.status !== undefined && patch.status !== current.status) {
    await appendTimeline({
      jobId: id,
      date: today(),
      event: `Status → ${patch.status}`,
      source: "Dashboard",
    });
  }
  return { ok: true, job };
}
