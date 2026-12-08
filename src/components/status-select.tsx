"use client";

import { useState, useTransition } from "react";

import { setStatus } from "@/lib/jobs/actions";
import { isKnownStatus, STATUSES } from "@/lib/jobs/model";

const MESSAGES: Record<string, string> = {
  "not-found": "This job isn't in your Sheet anymore.",
  "sheets-error": "Couldn't save. Try again.",
};

export function StatusSelect({
  id,
  company,
  status,
}: {
  id: string;
  company: string;
  status: string;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <div>
      <select
        aria-label={`Status for ${company}`}
        value={status}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.value;
          setError(undefined);
          startTransition(async () => {
            const result = await setStatus(id, next);
            if (!result.ok) setError(MESSAGES[result.reason] ?? "Couldn't save. Try again.");
          });
        }}
        className="w-full rounded-md border border-neutral-200 bg-white px-2 py-1 text-xs disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-900"
      >
        {!isKnownStatus(status) && <option value={status}>{status || "(blank)"}</option>}
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
      {error && (
        <p role="status" className="mt-1 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
