"use client";

import Link from "next/link";
import { useActionState } from "react";

import { addJob, type AddJobState } from "@/lib/jobs/actions";
import { SOURCES, STATUSES, WORK_TYPES } from "@/lib/jobs/model";

const field =
  "w-full rounded-md border border-neutral-200 bg-white px-2 py-1.5 text-sm dark:border-neutral-600 dark:bg-neutral-800";

function Field({
  label,
  name,
  error,
  children,
}: {
  label: string;
  name: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1 text-sm" htmlFor={name}>
      <span className="font-medium">{label}</span>
      {children}
      {error && <span className="block text-xs text-red-600">{error}</span>}
    </label>
  );
}

export function AddJobForm() {
  const [state, action, pending] = useActionState<AddJobState, FormData>(addJob, {});
  const e = state.errors ?? {};
  return (
    <form action={action} noValidate className="max-w-2xl space-y-4">
      {state.duplicateOf && (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950/40">
          You already have this job.{" "}
          <Link href={`/jobs/${state.duplicateOf}`} className="font-medium underline">
            Open it
          </Link>
        </p>
      )}
      {state.failed && (
        <p className="text-sm text-red-600">Couldn&apos;t save to your Sheet. Try again.</p>
      )}
      <Field label="Job link" name="url" error={e.url}>
        <input
          id="url"
          name="url"
          type="text"
          inputMode="url"
          placeholder="https://…"
          className={field}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Company" name="company" error={e.company}>
          <input id="company" name="company" type="text" className={field} />
        </Field>
        <Field label="Role" name="role" error={e.role}>
          <input id="role" name="role" type="text" className={field} />
        </Field>
        <Field label="Source" name="source" error={e.source}>
          <select id="source" name="source" defaultValue="" className={field}>
            <option value="">—</option>
            {SOURCES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
        <Field label="Work type" name="workType" error={e.workType}>
          <select id="workType" name="workType" defaultValue="" className={field}>
            <option value="">—</option>
            {WORK_TYPES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
        <Field label="Location" name="location">
          <input id="location" name="location" type="text" placeholder="Remote" className={field} />
        </Field>
        <Field label="Salary (as posted)" name="salary">
          <input id="salary" name="salary" type="text" className={field} />
        </Field>
        <Field label="Status" name="status" error={e.status}>
          <select id="status" name="status" defaultValue="Applied" className={field}>
            {STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
        <Field label="Applied on" name="appliedOn" error={e.appliedOn}>
          <input id="appliedOn" name="appliedOn" type="date" className={field} />
        </Field>
      </div>
      <Field label="Description" name="description">
        <textarea
          id="description"
          name="description"
          rows={10}
          placeholder="Paste the full posting so you still have it if the site takes it down."
          className={field}
        />
      </Field>
      <Field label="Notes" name="notes">
        <textarea id="notes" name="notes" rows={3} className={field} />
      </Field>
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-60 dark:bg-white dark:text-neutral-900"
      >
        {pending ? "Adding…" : "Add job"}
      </button>
    </form>
  );
}
