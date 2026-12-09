import { Suspense } from "react";

import { Board } from "@/components/board";
import { DateFilter } from "@/components/date-filter";
import { LoadError } from "@/components/load-error";
import { inDateRange, type DateRange } from "@/lib/jobs/filter";
import { loadJobs } from "@/lib/jobs/load";
import { requireOwner } from "@/lib/require-owner";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default function BoardPage({ searchParams }: Props) {
  return (
    <div className="space-y-4">
      <Suspense>
        <DateFilter />
      </Suspense>
      <Suspense fallback={<p className="text-sm text-neutral-500">Loading your Sheet…</p>}>
        <BoardData searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function BoardData({ searchParams }: Props) {
  await requireOwner();
  const params = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const range: DateRange = { from: one(params.from), to: one(params.to) };
  const jobs = await loadJobs();
  if (!jobs) return <LoadError />;
  const filtered = range.from || range.to;
  return <Board jobs={jobs.filter((j) => inDateRange(j, range))} filtered={Boolean(filtered)} />;
}
