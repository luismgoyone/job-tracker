import Link from "next/link";

import { isKnownStatus, type Job } from "@/lib/jobs/model";

import { StatusSelect } from "./status-select";

export function JobCard({ job }: { job: Job }) {
  return (
    <li className="space-y-2 rounded-lg border border-neutral-200 bg-white p-3 shadow-xs dark:border-neutral-700 dark:bg-neutral-800">
      <Link href={`/jobs/${job.id}`} className="block hover:underline">
        <span className="block text-sm font-medium">{job.company || "(no company)"}</span>
        <span className="block text-xs text-neutral-600 dark:text-neutral-400">{job.role}</span>
      </Link>
      <p className="flex flex-wrap gap-x-2 text-xs text-neutral-500">
        {job.source && <span>{job.source}</span>}
        {job.appliedOn && (
          // Saved and Needs you rows were never submitted: their date is when they were added.
          <span>
            {job.status === "Needs you" || job.status === "Saved" ? "Added" : "Applied"}{" "}
            {job.appliedOn}
          </span>
        )}
        {!isKnownStatus(job.status) && (
          <span className="rounded bg-neutral-200 px-1 text-neutral-700 dark:bg-neutral-700 dark:text-neutral-300">
            {job.status || "(no status)"}
          </span>
        )}
      </p>
      {job.status === "Needs you" && job.needsYouReason && (
        // Reasons can be long and hold long links: clamp to three lines, full text on hover
        // and on the job's page.
        <p
          title={job.needsYouReason}
          className="line-clamp-3 text-xs [overflow-wrap:anywhere] text-amber-700 dark:text-amber-400"
        >
          {job.needsYouReason}
        </p>
      )}
      {/* A status typed by hand that the app doesn't know stays visible as written. */}
      <StatusSelect id={job.id} company={job.company} status={job.status} />
    </li>
  );
}
