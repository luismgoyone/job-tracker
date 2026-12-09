import Link from "next/link";

import { isKnownStatus, STATUSES, type Job } from "@/lib/jobs/model";

import { JobCard } from "./job-card";

const OTHER = "Other";

export function groupByStatus(jobs: Job[]): Map<string, Job[]> {
  const groups = new Map<string, Job[]>([...STATUSES, OTHER].map((s) => [s, []]));
  for (const job of jobs) groups.get(isKnownStatus(job.status) ? job.status : OTHER)!.push(job);
  return groups;
}

export function Board({ jobs, filtered = false }: { jobs: Job[]; filtered?: boolean }) {
  if (jobs.length === 0 && filtered) {
    return <p className="text-sm text-neutral-500">No jobs in these dates.</p>;
  }
  if (jobs.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-neutral-300 p-10 text-center dark:border-neutral-600">
        <p className="font-medium">No jobs yet</p>
        <p className="mt-1 text-sm text-neutral-500">
          Jobs appear here as you apply, or{" "}
          <Link href="/jobs/new" className="underline">
            Add job
          </Link>{" "}
          by hand.
        </p>
      </div>
    );
  }
  const groups = groupByStatus(jobs);
  const columns = [...groups].filter(([status, list]) => status !== OTHER || list.length > 0);
  return (
    <div className="space-y-6">
      <ul aria-label="Status counts" className="flex flex-wrap gap-2">
        {[...groups].map(([status, list]) =>
          status === OTHER && list.length === 0 ? null : (
            <li
              key={status}
              className="rounded-full border border-neutral-200 px-3 py-1 text-xs dark:border-neutral-700"
            >
              {status} <span className="font-semibold tabular-nums">{list.length}</span>
            </li>
          ),
        )}
      </ul>
      {/* Columns are capped to the viewport and scroll on their own, so the sideways
          scrollbar stays on screen however many cards a column holds. */}
      <div className="scroll-roomy flex items-start gap-3 overflow-x-auto pb-2">
        {columns.map(([status, list]) => {
          const headingId = `col-${status.replace(/\W+/g, "-").toLowerCase()}`;
          return (
            <section
              key={status}
              aria-labelledby={headingId}
              className="flex max-h-[max(20rem,calc(100dvh-15rem))] w-64 shrink-0 flex-col rounded-xl bg-neutral-100 p-2 dark:bg-neutral-700/40"
            >
              <div className="flex items-baseline justify-between px-1 pb-2">
                <h2
                  id={headingId}
                  className="text-xs font-semibold tracking-wide text-neutral-700 uppercase dark:text-neutral-300"
                >
                  {status}
                </h2>
                <span className="text-xs text-neutral-500 tabular-nums">{list.length}</span>
              </div>
              <ul className="scroll-roomy min-h-0 space-y-2 overflow-y-auto pr-1">
                {list.map((job) => (
                  <JobCard key={job.id} job={job} />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
