import { Suspense } from "react";

import { JobTable } from "@/components/job-table";
import { LoadError } from "@/components/load-error";
import { TableFilters } from "@/components/table-filters";
import { filterJobs, type JobFilter } from "@/lib/jobs/filter";
import { loadJobs } from "@/lib/jobs/load";
import { requireOwner } from "@/lib/require-owner";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default function TablePage({ searchParams }: Props) {
  return (
    <div className="space-y-4">
      <Suspense>
        <TableFilters />
      </Suspense>
      <Suspense fallback={<p className="text-sm text-neutral-500">Loading your Sheet…</p>}>
        <TableData searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function TableData({ searchParams }: Props) {
  await requireOwner();
  const params = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const filter: JobFilter = {
    status: one(params.status),
    source: one(params.source),
    workType: one(params.workType),
    q: one(params.q),
    from: one(params.from),
    to: one(params.to),
  };
  const jobs = await loadJobs();
  return jobs ? <JobTable jobs={filterJobs(jobs, filter)} /> : <LoadError />;
}
