/**
 * Rules the skills must not decide by judgment: which way a status may move, which row an
 * email belongs to, and when a quiet application counts as ghosted.
 */
import { isKnownStatus, type Job, type Status } from "./model";
import { canonicalUrl } from "./url";

const RANK: Partial<Record<Status, number>> = {
  Saved: 0,
  "Needs you": 0,
  Applied: 1,
  Screening: 2,
  Interview: 3,
  Offer: 4,
};
const ALWAYS_REACHABLE: Status[] = ["Rejected", "Withdrawn"];
const REOPENABLE: Status[] = ["Ghosted", "Rejected", "Withdrawn"];

/** "backwards" means an email would move the row to an earlier stage: report it, don't apply it. */
export function statusChange(from: string, to: Status): "ok" | "same" | "backwards" {
  if (from === to) return "same";
  if (!isKnownStatus(from) || REOPENABLE.includes(from) || ALWAYS_REACHABLE.includes(to)) {
    return "ok";
  }
  const a = RANK[from];
  const b = RANK[to];
  if (a === undefined || b === undefined) return "ok";
  return b < a ? "backwards" : "ok";
}

const SUFFIX = /\b(inc|llc|ltd|limited|corp|corporation|co|pte|gmbh|plc)\b/g;
export function normaliseName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(SUFFIX, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const isOpen = (j: Job) => j.status !== "Rejected" && j.status !== "Withdrawn";

export type MatchResult = { match: Job } | { ambiguous: Job[] } | { none: true };

export function matchJob(
  jobs: Job[],
  q: { url?: string; company: string; role?: string },
): MatchResult {
  if (q.url) {
    const url = canonicalUrl(q.url);
    const byUrl = jobs.find((j) => j.url && canonicalUrl(j.url) === url);
    if (byUrl) return { match: byUrl };
  }
  const company = normaliseName(q.company);
  const sameCompany = jobs.filter((j) => company && normaliseName(j.company) === company);
  const candidates = q.role
    ? sameCompany.filter((j) => normaliseName(j.role) === normaliseName(q.role!))
    : sameCompany.filter(isOpen);
  if (candidates.length === 1) return { match: candidates[0] };
  if (candidates.length > 1) return { ambiguous: candidates };
  return { none: true };
}

const DAY = 86_400_000;
export function staleApplied(jobs: Job[], today: string, days = 30): Job[] {
  const now = Date.parse(today);
  return jobs.filter((j) => {
    if (j.status !== "Applied" && j.status !== "Screening") return false;
    const last = Date.parse(j.lastUpdate);
    return !Number.isNaN(last) && now - last >= days * DAY;
  });
}
