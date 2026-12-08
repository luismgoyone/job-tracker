"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

export function LoadError() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-sm dark:border-red-900 dark:bg-red-950/40">
      <p className="font-medium text-red-800 dark:text-red-300">Couldn&apos;t load your Sheet</p>
      <p className="mt-1 text-red-700 dark:text-red-400">
        Google Sheets didn&apos;t answer. Your data is safe; try again in a moment.
      </p>
      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(() => router.refresh())}
        className="mt-4 rounded-md bg-red-700 px-3 py-1.5 font-medium text-white hover:bg-red-800 disabled:opacity-60"
      >
        {pending ? "Retrying…" : "Retry"}
      </button>
    </div>
  );
}
