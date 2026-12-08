import Link from "next/link";

import { isKnownStatus, type Job } from "@/lib/jobs/model";

import { StatusSelect } from "./status-select";

export function JobCard({ job }: { job: Job }) {
  return (
    <li className="space-y-2 rounded-lg border border-neutral-200 bg-white p-3 shadow-xs dark:border-neutral-800 dark:bg-neutral-900">
      <Link href={`/jobs/${job.id}`} className="block hover:underline">
        <span className="block text-sm font-medium">{job.company || "(no company)"}</span>
        <span className="block text-xs text-neutral-600 dark:text-neutral-400">{job.role}</span>
      </Link>
      <p className="flex flex-wrap gap-x-2 text-xs text-neutral-500">
        {job.source && <span>{job.source}</span>}
        {job.appliedOn && <span>Applied {job.appliedOn}</span>}
        {!isKnownStatus(job.status) && (
          <span className="rounded bg-neutral-200 px-1 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
            {job.status || "(no status)"}
          </span>
        )}
        {job.status === "Needs you" && job.needsYouReason && (
          <span className="text-amber-700 dark:text-amber-400">{job.needsYouReason}</span>
        )}
      </p>
      {/* A status typed by hand that the app doesn't know stays visible as written. */}
      <StatusSelect id={job.id} company={job.company} status={job.status} />
    </li>
  );
}
