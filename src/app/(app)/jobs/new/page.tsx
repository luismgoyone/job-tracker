import { Suspense } from "react";

import { AddJobForm } from "@/components/add-job-form";
import { requireOwner } from "@/lib/require-owner";

export default function NewJobPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Add a job</h1>
      <Suspense>
        <Gate />
      </Suspense>
    </div>
  );
}

async function Gate() {
  await requireOwner();
  return <AddJobForm />;
}
