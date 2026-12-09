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
const CLOSED: Status[] = ["Rejected", "Withdrawn"];

/**
 * "backwards" means an email would move the row to an earlier stage: report it, don't apply it.
 * Ghosted reopens to anything (any later email). Rejected/Withdrawn reopen only to Screening or
 * later — a recruiter coming back — never to Applied (a re-read confirmation).
 */
export function statusChange(from: string, to: Status): "ok" | "same" | "backwards" {
  if (from === to) return "same";
  if (!isKnownStatus(from) || from === "Ghosted" || ALWAYS_REACHABLE.includes(to)) return "ok";
  if (CLOSED.includes(from)) return (RANK[to] ?? 0) >= RANK.Screening! ? "ok" : "backwards";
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

export type PayPeriod = "hour" | "month" | "year";

/** Converts posted pay to PHP per month: hourly × 160 hours, yearly ÷ 12. */
export function toMonthlyPhp(amount: number, period: PayPeriod, phpPerUnit: number): number {
  const monthly = period === "hour" ? amount * 160 : period === "year" ? amount / 12 : amount;
  return Math.round(monthly * phpPerUnit);
}

/** Full-time pay is set in US dollars and judged at the day's USD→PHP rate. */
export const FULL_TIME_MIN_USD = 1_500;
export const ASK_FLOOR_FULL_TIME_USD = 2_300;
/** Used only when no USD rate is given: the USD figures at ₱64. */
export const FALLBACK_USD_RATE = 64;
export const CONTRACT_MIN = 50_000;

const usdToPhp = (usd: number, usdRate?: number) =>
  Math.round(usd * (usdRate ?? FALLBACK_USD_RATE));
const isContract = (workType: string) => workType === "Contract" || workType === "Part-time";

/** Luis's salary rule. No salary listed is never a reason to skip. */
export function salaryDecision(
  workType: string,
  monthlyPhp: number | null,
  usdRate?: number,
): { ok: boolean; reason: string } {
  if (monthlyPhp === null) return { ok: true, reason: "No salary listed" };
  const contract = isContract(workType);
  const min = contract ? CONTRACT_MIN : usdToPhp(FULL_TIME_MIN_USD, usdRate);
  const kind = contract ? workType : "Full-time";
  const pay = `₱${monthlyPhp.toLocaleString("en-US")}/month`;
  const bar = contract
    ? `₱${min.toLocaleString("en-US")}`
    : `$${FULL_TIME_MIN_USD.toLocaleString("en-US")} (₱${min.toLocaleString("en-US")})`;
  return monthlyPhp >= min
    ? { ok: true, reason: `${kind} at ${pay}` }
    : { ok: false, reason: `${kind} at ${pay} is below ${bar}` };
}

/** What Luis asks for at least: $2,300/month full-time, ₱70k/month contract or part-time. */
export const ASK_FLOOR_CONTRACT = 70_000;

/**
 * The pay to ask for, in PHP/month. A posted range → its midpoint, raised to Luis's floor but
 * never above the posted top (asking above their range gets filtered). One figure counts as a
 * range of one. "Up to X" (`upTo`) is a ceiling, not an offer: ask a quarter of the way from
 * the floor to it (Luis, 2026-12-09: "up to ₱350k" → ask ₱180k–200k). No pay posted → the
 * floor. Call only when salaryDecision passed.
 */
export function askingPay(
  workType: string,
  range: { low: number | null; top: number; upTo?: boolean } | null,
  usdRate?: number,
): number {
  const floor = isContract(workType)
    ? ASK_FLOOR_CONTRACT
    : usdToPhp(ASK_FLOOR_FULL_TIME_USD, usdRate);
  if (!range) return floor;
  if (range.upTo && range.top >= floor) return Math.round(floor + (range.top - floor) / 4);
  const mid = range.low === null ? range.top : Math.round((range.low + range.top) / 2);
  return range.top >= floor ? Math.max(mid, floor) : range.top;
}

export const DAILY_CAP = 25;

/** Submissions Claude may still make today (Manila date); "Needs you" rows weren't submitted. */
export function remainingToday(jobs: Job[], today: string, cap = DAILY_CAP): number {
  const used = jobs.filter(
    (j) => j.appliedBy === "Claude" && j.appliedOn === today && j.status !== "Needs you",
  ).length;
  return Math.max(0, cap - used);
}
