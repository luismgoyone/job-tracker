import type { Job } from "./model";

export type JobFilter = { status?: string; source?: string; workType?: string; q?: string };

/** Exact match on status/source/work type, case-insensitive search, newest update first. */
export function filterJobs(jobs: Job[], f: JobFilter): Job[] {
  const q = f.q?.trim().toLowerCase();
  return jobs
    .filter((j) => !f.status || j.status === f.status)
    .filter((j) => !f.source || j.source === f.source)
    .filter((j) => !f.workType || j.workType === f.workType)
    .filter(
      (j) =>
        !q || [j.company, j.role, j.location, j.notes].some((v) => v.toLowerCase().includes(q)),
    )
    .sort((a, b) => b.lastUpdate.localeCompare(a.lastUpdate));
}
