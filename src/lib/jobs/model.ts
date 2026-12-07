/**
 * One job application = one row of the "Applications" tab. Luis edits the Sheet by hand,
 * so everything here tolerates reordered columns, blank cells and hand-typed values.
 */

export const STATUSES = [
  "Saved",
  "Applied",
  "Screening",
  "Interview",
  "Offer",
  "Rejected",
  "Withdrawn",
  "Ghosted",
  "Needs you",
] as const;
export const SOURCES = [
  "LinkedIn",
  "Wellfound",
  "Indeed",
  "JobStreet",
  "Company site",
  "Other",
] as const;
export const WORK_TYPES = ["Full-time", "Part-time", "Contract"] as const;
export const APPLIED_BY = ["Luis", "Claude"] as const;

export type Status = (typeof STATUSES)[number];
export type Source = (typeof SOURCES)[number];
export type WorkType = (typeof WORK_TYPES)[number];

export function isKnownStatus(status: string): status is Status {
  return (STATUSES as readonly string[]).includes(status);
}

/** All cells are strings; `status` stays a string so hand-typed values survive. */
export type Job = {
  id: string;
  company: string;
  role: string;
  location: string;
  workType: string;
  salary: string;
  source: string;
  url: string;
  status: string;
  needsYouReason: string;
  appliedOn: string;
  lastUpdate: string;
  appliedBy: string;
  answersGiven: string;
  notes: string;
  description: string;
};

export const APPLICATION_COLUMNS: { key: keyof Job; header: string }[] = [
  { key: "id", header: "ID" },
  { key: "company", header: "Company" },
  { key: "role", header: "Role" },
  { key: "location", header: "Location" },
  { key: "workType", header: "Work type" },
  { key: "salary", header: "Salary (as posted)" },
  { key: "source", header: "Source" },
  { key: "url", header: "URL" },
  { key: "status", header: "Status" },
  { key: "needsYouReason", header: "Needs you reason" },
  { key: "appliedOn", header: "Applied on" },
  { key: "lastUpdate", header: "Last update" },
  { key: "appliedBy", header: "Applied by" },
  { key: "answersGiven", header: "Answers given" },
  { key: "notes", header: "Notes" },
  { key: "description", header: "Description" },
];

const KEY_BY_HEADER = new Map(APPLICATION_COLUMNS.map((c) => [c.header, c.key]));

export function emptyJob(): Job {
  return Object.fromEntries(APPLICATION_COLUMNS.map((c) => [c.key, ""])) as Job;
}

/** Row 0 holds the headers. Cells are matched to fields by header name, never by position. */
export function parseApplications(values: string[][]): Job[] {
  const [headers = [], ...rows] = values;
  const keys = headers.map((h) => KEY_BY_HEADER.get(String(h).trim()));
  const jobs: Job[] = [];
  for (const row of rows) {
    const job = emptyJob();
    keys.forEach((key, i) => {
      if (key) job[key] = String(row[i] ?? "").trim();
    });
    if (job.id) jobs.push(job);
  }
  return jobs;
}

/** Cells for one row, in the Sheet's actual header order. Columns we don't know stay blank. */
export function toRow(job: Job, headers: string[]): string[] {
  return headers.map((h) => {
    const key = KEY_BY_HEADER.get(String(h).trim());
    return key ? job[key] : "";
  });
}

export type TimelineEvent = { jobId: string; date: string; event: string; source: string };
export const TIMELINE_HEADERS = ["Job ID", "Date", "Event", "Source"];

export function parseTimeline(values: string[][]): TimelineEvent[] {
  return values
    .slice(1)
    .map(([jobId = "", date = "", event = "", source = ""]) => ({
      jobId: String(jobId).trim(),
      date: String(date).trim(),
      event: String(event).trim(),
      source: String(source).trim(),
    }))
    .filter((e) => e.jobId);
}

export function timelineRow(e: TimelineEvent): string[] {
  return [e.jobId, e.date, e.event, e.source];
}

export function newJobId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return "job_" + Array.from(bytes, (b) => (b % 36).toString(36)).join("");
}

/** Google Sheets cells hold at most 50,000 characters. */
const CELL_LIMIT = 49_000;
const TRUNCATED = "\n[…truncated]";

export function clampCell(text: string): string {
  return text.length <= CELL_LIMIT ? text : text.slice(0, CELL_LIMIT) + TRUNCATED;
}
