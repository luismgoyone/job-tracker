import { Suspense } from "react";

import { Board } from "@/components/board";
import { LoadError } from "@/components/load-error";
import { loadJobs } from "@/lib/jobs/load";
import { requireOwner } from "@/lib/require-owner";

export default function BoardPage() {
  return (
    <Suspense fallback={<p className="text-sm text-neutral-500">Loading your Sheet…</p>}>
      <BoardData />
    </Suspense>
  );
}

async function BoardData() {
  await requireOwner();
  const jobs = await loadJobs();
  return jobs ? <Board jobs={jobs} /> : <LoadError />;
}
