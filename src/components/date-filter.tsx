"use client";

import { useSearchParam } from "./use-search-param";

const field =
  "rounded-md border border-neutral-200 bg-white px-2 py-1 text-sm dark:border-neutral-600 dark:bg-neutral-800";

/** Applied-on date range, kept in the URL as `from` and `to`. */
export function DateFilter() {
  const { params, set } = useSearchParam();
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-neutral-600 dark:text-neutral-400">
      <label className="flex items-center gap-1.5">
        Applied from
        <input
          type="date"
          value={from}
          max={to || undefined}
          onChange={(e) => set({ from: e.target.value })}
          className={field}
        />
      </label>
      <label className="flex items-center gap-1.5">
        to
        <input
          type="date"
          value={to}
          min={from || undefined}
          onChange={(e) => set({ to: e.target.value })}
          className={field}
        />
      </label>
      {(from || to) && (
        <button
          type="button"
          onClick={() => set({ from: "", to: "" })}
          className="text-xs text-neutral-500 underline hover:text-neutral-950 dark:hover:text-white"
        >
          Clear dates
        </button>
      )}
    </div>
  );
}
