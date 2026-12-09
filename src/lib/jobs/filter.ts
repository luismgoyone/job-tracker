import type { Job } from "./model";

export type DateRange = { from?: string; to?: string };

export type JobFilter = DateRange & {
  status?: string;
  source?: string;
  workType?: string;
  q?: string;
};

/**
 * Applied-on date between `from` and `to` (YYYY-MM-DD, both inclusive). Dates are ISO strings,
 * so they compare as text. With a range set, rows without an applied-on date are left out.
 */
export function inDateRange(job: Job, { from, to }: DateRange): boolean {
  if (!from && !to) return true;
  const d = job.appliedOn.trim();
  if (!d) return false;
  return (!from || d >= from) && (!to || d <= to);
}

/** Exact match on status/source/work type, case-insensitive search, newest update first. */
export function filterJobs(jobs: Job[], f: JobFilter): Job[] {
  const q = f.q?.trim().toLowerCase();
  return jobs
    .filter((j) => !f.status || j.status === f.status)
    .filter((j) => !f.source || j.source === f.source)
    .filter((j) => !f.workType || j.workType === f.workType)
    .filter((j) => inDateRange(j, f))
    .filter(
      (j) =>
        !q || [j.company, j.role, j.location, j.notes].some((v) => v.toLowerCase().includes(q)),
    )
    .sort((a, b) => b.lastUpdate.localeCompare(a.lastUpdate));
}
