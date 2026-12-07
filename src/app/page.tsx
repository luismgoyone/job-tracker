import { Suspense } from "react";

import { requireOwner } from "@/lib/require-owner";

export default function HomePage() {
  return (
    <Suspense>
      <Home />
    </Suspense>
  );
}

async function Home() {
  await requireOwner();
  return (
    <main className="p-6">
      <h1 className="text-xl font-semibold">Job Tracker</h1>
    </main>
  );
}
