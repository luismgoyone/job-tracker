"use client";

import Link from "next/link";
import { useSyncExternalStore, type ReactNode } from "react";

import type { Job } from "@/lib/jobs/model";

import { StatusSelect } from "./status-select";

type Column = {
  key: keyof Job;
  header: string;
  /** Shown until you choose otherwise. */
  shown: boolean;
  className?: string;
  cell?: (job: Job) => ReactNode;
};

const nowrap = "whitespace-nowrap";
const dates = "whitespace-nowrap tabular-nums";

/** Company is always shown: it's the link to the job. Everything else can be toggled. */
const COLUMNS: Column[] = [
  { key: "role", header: "Role", shown: true },
  { key: "location", header: "Location", shown: false },
  { key: "source", header: "Source", shown: true },
  { key: "workType", header: "Work type", shown: true, className: nowrap },
  { key: "salary", header: "Salary", shown: true, className: nowrap },
  {
    key: "status",
    header: "Status",
    shown: true,
    className: "w-40",
    cell: (job) => <StatusSelect id={job.id} company={job.company} status={job.status} />,
  },
  { key: "needsYouReason", header: "Needs you reason", shown: false, className: "min-w-48" },
  { key: "appliedOn", header: "Applied on", shown: true, className: dates },
  { key: "lastUpdate", header: "Last update", shown: true, className: dates },
  { key: "appliedBy", header: "Applied by", shown: false, className: nowrap },
  {
    key: "url",
    header: "URL",
    shown: false,
    cell: (job) =>
      job.url && (
        <a
          href={job.url}
          target="_blank"
          rel="noreferrer"
          className="text-blue-600 hover:underline dark:text-blue-400"
        >
          Posting
        </a>
      ),
  },
  { key: "notes", header: "Notes", shown: false, className: "min-w-48" },
];

const DEFAULT_SHOWN = COLUMNS.filter((c) => c.shown).map((c) => c.key);

// Column choices are a per-browser preference, kept in localStorage.
const STORAGE_KEY = "job-table-columns";
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => e.key === STORAGE_KEY && listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

const readSaved = () => localStorage.getItem(STORAGE_KEY);

function parseShown(saved: string | null): (keyof Job)[] {
  if (!saved) return DEFAULT_SHOWN;
  try {
    const keys: unknown = JSON.parse(saved);
    if (!Array.isArray(keys)) return DEFAULT_SHOWN;
    return COLUMNS.map((c) => c.key).filter((k) => keys.includes(k));
  } catch {
    return DEFAULT_SHOWN;
  }
}

function saveShown(keys: (keyof Job)[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
  listeners.forEach((l) => l());
}

export function JobTable({ jobs }: { jobs: Job[] }) {
  const saved = useSyncExternalStore(subscribe, readSaved, () => null);
  const shown = parseShown(saved);
  const visible = COLUMNS.filter((c) => shown.includes(c.key));

  const toggle = (key: keyof Job) =>
    saveShown(shown.includes(key) ? shown.filter((k) => k !== key) : [...shown, key]);

  if (jobs.length === 0)
    return <p className="text-sm text-neutral-500">No jobs match these filters.</p>;
  return (
    <div className="space-y-2">
      <div className="flex justify-end">
        <details className="relative">
          <summary className="cursor-pointer rounded-md border border-neutral-200 bg-white px-2 py-1.5 text-sm select-none dark:border-neutral-600 dark:bg-neutral-800">
            Columns
          </summary>
          <fieldset className="absolute right-0 z-10 mt-1 w-52 space-y-1 rounded-md border border-neutral-200 bg-white p-2 text-sm shadow-lg dark:border-neutral-600 dark:bg-neutral-800">
            <legend className="sr-only">Columns to show</legend>
            {COLUMNS.map((c) => (
              <label key={c.key} className="flex items-center gap-2 px-1 py-0.5">
                <input
                  type="checkbox"
                  checked={shown.includes(c.key)}
                  onChange={() => toggle(c.key)}
                />
                {c.header}
              </label>
            ))}
            <button
              type="button"
              onClick={() => saveShown(DEFAULT_SHOWN)}
              className="mt-1 w-full rounded px-1 py-0.5 text-left text-xs text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-700"
            >
              Reset to default
            </button>
          </fieldset>
        </details>
      </div>
      <div className="overflow-x-auto rounded-lg border border-neutral-200 dark:border-neutral-700">
        <table className="w-full text-left text-sm">
          <thead className="bg-neutral-50 text-xs text-neutral-500 uppercase dark:bg-neutral-800">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium whitespace-nowrap">
                Company
              </th>
              {visible.map((c) => (
                <th key={c.key} scope="col" className="px-3 py-2 font-medium whitespace-nowrap">
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200 dark:divide-neutral-700">
            {jobs.map((job) => (
              <tr key={job.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-800/60">
                <td className="px-3 py-2 font-medium">
                  <Link href={`/jobs/${job.id}`} className="hover:underline">
                    {job.company || "(no company)"}
                  </Link>
                </td>
                {visible.map((c) => (
                  <td key={c.key} className={`px-3 py-2 ${c.className ?? ""}`}>
                    {c.cell ? c.cell(job) : job[c.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
