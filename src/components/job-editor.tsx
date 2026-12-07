"use client";

import { useState, useTransition } from "react";

import { saveJob } from "@/lib/jobs/actions";
import { isKnownStatus, STATUSES } from "@/lib/jobs/model";

const MESSAGES: Record<string, string> = {
  "not-found": "This job isn't in your Sheet anymore.",
  invalid: "Pick a status from the list.",
};

export function JobEditor({ id, status, notes }: { id: string; status: string; notes: string }) {
  const [draftStatus, setDraftStatus] = useState(status);
  const [draftNotes, setDraftNotes] = useState(notes);
  const [message, setMessage] = useState<string>();
  const [pending, startTransition] = useTransition();
  const field =
    "w-full rounded-md border border-neutral-200 bg-white px-2 py-1.5 text-sm dark:border-neutral-700 dark:bg-neutral-900";

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        setMessage(undefined);
        startTransition(async () => {
          const patch: { status?: string; notes?: string } = {};
          if (draftStatus !== status) patch.status = draftStatus;
          if (draftNotes !== notes) patch.notes = draftNotes;
          const result = await saveJob(id, patch);
          setMessage(
            result.ok ? "Saved" : (MESSAGES[result.reason] ?? "Couldn't save. Try again."),
          );
        });
      }}
    >
      <label className="block space-y-1 text-sm">
        <span className="font-medium">Status</span>
        <select
          value={draftStatus}
          onChange={(e) => setDraftStatus(e.target.value)}
          className={field}
        >
          {!isKnownStatus(draftStatus) && (
            <option value={draftStatus}>{draftStatus || "(blank)"}</option>
          )}
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1 text-sm">
        <span className="font-medium">Notes</span>
        <textarea
          rows={5}
          value={draftNotes}
          onChange={(e) => setDraftNotes(e.target.value)}
          className={field}
        />
      </label>
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-60 dark:bg-white dark:text-neutral-900"
        >
          {pending ? "Saving…" : "Save changes"}
        </button>
        {message && (
          <p role="status" className="text-sm text-neutral-600 dark:text-neutral-400">
            {message}
          </p>
        )}
      </div>
    </form>
  );
}
