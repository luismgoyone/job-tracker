"use client";

import { SOURCES, STATUSES, WORK_TYPES } from "@/lib/jobs/model";

import { DateFilter } from "./date-filter";
import { useSearchParam } from "./use-search-param";

const SELECTS = [
  { name: "status", label: "Status", options: STATUSES },
  { name: "source", label: "Source", options: SOURCES },
  { name: "workType", label: "Work type", options: WORK_TYPES },
] as const;

const field =
  "rounded-md border border-neutral-200 bg-white px-2 py-1.5 text-sm dark:border-neutral-600 dark:bg-neutral-800";

/** Filters live in the URL, so a filtered view can be bookmarked or reloaded. */
export function TableFilters() {
  const { params, set: setParams } = useSearchParam();
  const set = (name: string, value: string) => setParams({ [name]: value });

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        type="search"
        aria-label="Search"
        placeholder="Search company, role, notes…"
        defaultValue={params.get("q") ?? ""}
        onChange={(e) => set("q", e.target.value)}
        className={`${field} w-64`}
      />
      {SELECTS.map((s) => (
        <select
          key={s.name}
          aria-label={s.label}
          value={params.get(s.name) ?? ""}
          onChange={(e) => set(s.name, e.target.value)}
          className={field}
        >
          <option value="">All {s.label.toLowerCase()}</option>
          {s.options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      ))}
      <DateFilter />
    </div>
  );
}
