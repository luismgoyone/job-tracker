import { listJobs } from "./repo";
import type { Job } from "./model";

/** Jobs for a page, or null when the Sheet can't be read (the page shows an error, not zero jobs). */
export async function loadJobs(): Promise<Job[] | null> {
  try {
    return await listJobs();
  } catch (error) {
    console.error("Failed to read the Sheet", error);
    return null;
  }
}
