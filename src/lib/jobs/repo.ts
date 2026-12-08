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

/** One RAW write per cell, so nothing else in the row (formulas, numbers, dates) is touched. */
async function writeCells(cells: { range: string; value: string }[]): Promise<void> {
  if (!cells.length) return;
  await sheetsFetch("/values:batchUpdate", {
    method: "POST",
    body: JSON.stringify({
      valueInputOption: "RAW",
      data: cells.map((c) => ({ range: c.range, values: [[c.value]] })),
    }),
  });
}

const cell = (tab: string, col: number, sheetRow: number) =>
  `'${tab}'!${columnLetter(col)}${sheetRow}`;

/**
 * Reads the Applications tab. Rows Luis typed in by hand without an ID get one written into
 * the Sheet, so they show up and can be edited like any other job.
 */
async function readApplications(): Promise<string[][]> {
  const values = await readTab(APPLICATIONS);
  const idCol = (values[0] ?? []).findIndex((h) => String(h).trim() === "ID");
  if (idCol < 0) return values;
  const fills: { range: string; value: string }[] = [];
  values.forEach((row, i) => {
    if (i === 0 || String(row[idCol] ?? "").trim()) return;
    if (!row.some((v) => String(v ?? "").trim())) return;
    const id = newJobId();
    while (row.length <= idCol) row.push("");
    row[idCol] = id;
    fills.push({ range: cell(APPLICATIONS, idCol, i + 1), value: id });
  });
  await writeCells(fills);
  return values;
}

export async function listJobs(): Promise<Job[]> {
  return parseApplications(await readApplications());
}

export async function getJob(id: string): Promise<{ job: Job; timeline: TimelineEvent[] } | null> {
  const [applications, timeline] = await Promise.all([readApplications(), readTab(TIMELINE)]);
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

export type EventOptions = { source?: string; event?: string };

export async function createJob(
  input: Omit<Job, "id" | "lastUpdate">,
  opts: { source?: string } = {},
): Promise<CreateResult> {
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
  await appendTimeline({
    jobId: job.id,
    date: today(),
    event: "Added",
    source: opts.source ?? "Dashboard",
  });
  return { ok: true, job };
}

export type UpdateResult = { ok: true; job: Job } | { ok: false; reason: "not-found" };

/**
 * Re-reads the tab and finds the row by ID at write time, so hand edits and re-sorts are safe.
 * Only the fields in `patch` that actually differ (plus Last update) are written.
 */
function findRow(values: string[][], id: string): { headers: string[]; rowIndex: number } {
  const headers = (values[0] ?? []).map((h) => String(h).trim());
  const idCol = headers.indexOf("ID");
  const rowIndex =
    idCol < 0 ? -1 : values.findIndex((r, i) => i > 0 && String(r[idCol] ?? "").trim() === id);
  return { headers, rowIndex };
}

export async function updateJob(
  id: string,
  patch: Partial<Omit<Job, "id">>,
  opts: EventOptions = {},
): Promise<UpdateResult> {
  const values = await readTab(APPLICATIONS);
  const { headers, rowIndex } = findRow(values, id);
  if (rowIndex < 0) return { ok: false, reason: "not-found" };

  const [current] = parseApplications([values[0], values[rowIndex]]);
  const next: Partial<Job> = { ...patch };
  for (const key of ["description", "answersGiven", "notes"] as const) {
    if (next[key] !== undefined) next[key] = clampCell(next[key]);
  }
  if (next.url !== undefined) next.url = canonicalUrl(next.url);

  const changed = (Object.keys(next) as (keyof Job)[]).filter(
    (k) => k !== "id" && next[k] !== current[k],
  );
  const job: Job = { ...current, ...next, id, lastUpdate: today() };
  const sheetRow = rowIndex + 1;
  const cells = [...changed, "lastUpdate" as const].flatMap((key) => {
    const header = APPLICATION_COLUMNS.find((c) => c.key === key)?.header;
    const col = header ? headers.indexOf(header) : -1;
    return col < 0 ? [] : [{ range: cell(APPLICATIONS, col, sheetRow), value: job[key] }];
  });
  await writeCells(cells);
  if (changed.includes("status")) {
    await appendTimeline({
      jobId: id,
      date: today(),
      event: opts.event ?? `Status → ${job.status}`,
      source: opts.source ?? "Dashboard",
    });
  }
  return { ok: true, job };
}

/** Logs a timeline event for a job without changing its fields (other than Last update). */
export async function addEvent(
  id: string,
  event: string,
  source: string,
): Promise<{ ok: boolean }> {
  const values = await readTab(APPLICATIONS);
  const { headers, rowIndex } = findRow(values, id);
  if (rowIndex < 0) return { ok: false };
  const col = headers.indexOf("Last update");
  if (col >= 0)
    await writeCells([{ range: cell(APPLICATIONS, col, rowIndex + 1), value: today() }]);
  await appendTimeline({ jobId: id, date: today(), event, source });
  return { ok: true };
}
