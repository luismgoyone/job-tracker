"use server";

import { refresh } from "next/cache";

import { requireOwner } from "@/lib/require-owner";

import { isKnownStatus } from "./model";
import { updateJob } from "./repo";

export type ActionResult = { ok: true } | { ok: false; reason: string };

export async function setStatus(id: string, status: string): Promise<ActionResult> {
  await requireOwner();
  if (!isKnownStatus(status)) return { ok: false, reason: "unknown-status" };
  try {
    const result = await updateJob(id, { status });
    if (!result.ok) return result;
  } catch {
    return { ok: false, reason: "sheets-error" };
  }
  refresh();
  return { ok: true };
}
