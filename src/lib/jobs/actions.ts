"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireOwner } from "@/lib/require-owner";

import { emptyJob, isKnownStatus, SOURCES, STATUSES, WORK_TYPES, type Job } from "./model";
import { createJob, today, updateJob } from "./repo";

export type ActionResult = { ok: true } | { ok: false; reason: string };

export async function setStatus(id: string, status: string): Promise<ActionResult> {
  await requireOwner();
  if (!isKnownStatus(status)) return { ok: false, reason: "unknown-status" };
  return save(id, { status });
}

const editSchema = z.object({
  status: z.enum(STATUSES),
  notes: z.string().max(100_000),
});

/** Saves the editable fields of the job page. */
export async function saveJob(
  id: string,
  patch: { status: string; notes: string },
): Promise<ActionResult> {
  await requireOwner();
  const parsed = editSchema.safeParse(patch);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  return save(id, parsed.data);
}

async function save(id: string, patch: Partial<Omit<Job, "id">>): Promise<ActionResult> {
  try {
    const result = await updateJob(id, patch);
    if (!result.ok) return result;
  } catch (error) {
    console.error("Failed to save to the Sheet", error);
    return { ok: false, reason: "sheets-error" };
  }
  refresh();
  return { ok: true };
}

const optional = <T extends readonly [string, ...string[]]>(values: T) =>
  z.union([z.enum(values), z.literal("")]).default("");

const addSchema = z.object({
  url: z
    .string()
    .trim()
    .refine((v) => /^https?:\/\/[^\s]+$/i.test(v) && URL.canParse(v), {
      message: "Enter a link that starts with http:// or https://",
    }),
  company: z.string().trim().min(1, "Company is required"),
  role: z.string().trim().min(1, "Role is required"),
  source: optional(SOURCES),
  workType: optional(WORK_TYPES),
  location: z.string().trim().default(""),
  salary: z.string().trim().default(""),
  status: z.union([z.enum(STATUSES), z.literal("")]).transform((v) => v || "Applied"),
  appliedOn: z
    .string()
    .trim()
    .regex(/^(\d{4}-\d{2}-\d{2})?$/, "Use a date like 2026-12-07")
    .default(""),
  description: z.string().default(""),
  notes: z.string().default(""),
});

export type AddJobState = {
  errors?: Partial<Record<string, string>>;
  duplicateOf?: string;
  failed?: boolean;
};

export async function addJob(_prev: AddJobState, form: FormData): Promise<AddJobState> {
  await requireOwner();
  // Read every field by name: empty inputs can arrive missing, and they mean "".
  const raw = Object.fromEntries(
    Object.keys(addSchema.shape).map((key) => {
      const value = form.get(key);
      return [key, typeof value === "string" ? value : ""];
    }),
  );
  const parsed = addSchema.safeParse(raw);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) errors[String(issue.path[0])] ??= issue.message;
    return { errors };
  }
  const { id: _id, lastUpdate: _lastUpdate, ...blank } = emptyJob();
  void _id;
  void _lastUpdate;
  let result;
  try {
    result = await createJob({
      ...blank,
      ...parsed.data,
      appliedOn: parsed.data.appliedOn || today(),
      appliedBy: "Luis",
    });
  } catch (error) {
    console.error("Failed to add the job to the Sheet", error);
    return { failed: true };
  }
  if (!result.ok) return { duplicateOf: result.existingId };
  redirect(`/jobs/${result.job.id}`);
}
