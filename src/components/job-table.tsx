import Link from "next/link";

import type { Job } from "@/lib/jobs/model";

import { StatusSelect } from "./status-select";

const HEADERS = [
  "Company",
  "Role",
  "Source",
  "Work type",
  "Salary",
  "Status",
  "Applied on",
  "Last update",
];

export function JobTable({ jobs }: { jobs: Job[] }) {
  if (jobs.length === 0)
    return <p className="text-sm text-neutral-500">No jobs match these filters.</p>;
  return (
    <div className="overflow-x-auto rounded-lg border border-neutral-200 dark:border-neutral-800">
      <table className="w-full text-left text-sm">
        <thead className="bg-neutral-50 text-xs text-neutral-500 uppercase dark:bg-neutral-900">
          <tr>
            {HEADERS.map((h) => (
              <th key={h} scope="col" className="px-3 py-2 font-medium whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {jobs.map((job) => (
            <tr key={job.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-900/60">
              <td className="px-3 py-2 font-medium">
                <Link href={`/jobs/${job.id}`} className="hover:underline">
                  {job.company || "(no company)"}
                </Link>
              </td>
              <td className="px-3 py-2">{job.role}</td>
              <td className="px-3 py-2">{job.source}</td>
              <td className="px-3 py-2 whitespace-nowrap">{job.workType}</td>
              <td className="px-3 py-2 whitespace-nowrap">{job.salary}</td>
              <td className="w-40 px-3 py-2">
                <StatusSelect id={job.id} company={job.company} status={job.status} />
              </td>
              <td className="px-3 py-2 whitespace-nowrap tabular-nums">{job.appliedOn}</td>
              <td className="px-3 py-2 whitespace-nowrap tabular-nums">{job.lastUpdate}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
