import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";

import { addEvent, createJob, ensureTabs, getJob, listJobs, updateJob } from "@/lib/jobs/repo";
import { APPLICATION_COLUMNS, emptyJob, TIMELINE_HEADERS, toRow, type Job } from "@/lib/jobs/model";
import { SheetsError } from "@/lib/sheets/client";

import { startMockSheets, type MockSheets } from "../support/mock-sheets.mts";

const HEADERS = APPLICATION_COLUMNS.map((c) => c.header);
let mock: MockSheets;

const input = (over: Partial<Job> = {}): Omit<Job, "id" | "lastUpdate"> => {
  const base: Partial<Job> = {
    ...emptyJob(),
    company: "Acme",
    role: "Frontend Engineer",
    source: "LinkedIn",
    status: "Applied",
    url: "https://www.linkedin.com/jobs/view/111/?refId=abc",
    ...over,
  };
  delete base.id;
  delete base.lastUpdate;
  return base as Omit<Job, "id" | "lastUpdate">;
};
const row = (over: Partial<Job>) => toRow({ ...emptyJob(), ...over }, HEADERS);

beforeAll(async () => {
  mock = await startMockSheets();
  vi.stubEnv("SHEETS_API_URL", mock.url);
  vi.stubEnv("GOOGLE_SHEET_ID", "test-sheet");
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await mock.close();
});
beforeEach(() => mock.reset({ Applications: [HEADERS], Timeline: [TIMELINE_HEADERS] }));

describe("createJob", () => {
  test("adds a row with a new ID and canonical URL, and logs 'Added' on the timeline", async () => {
    const result = await createJob(input());
    expect(result.ok).toBe(true);
    const jobs = await listJobs();
    expect(jobs).toHaveLength(1);
    expect(jobs[0].id).toMatch(/^job_/);
    expect(jobs[0].url).toBe("https://www.linkedin.com/jobs/view/111");
    expect(jobs[0].lastUpdate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const detail = await getJob(jobs[0].id);
    expect(detail?.timeline.map((e) => [e.event, e.source])).toEqual([["Added", "Dashboard"]]);
  });

  test("refuses the same posting under a different tracking URL", async () => {
    const first = await createJob(input());
    if (!first.ok) throw new Error("setup failed");
    const again = await createJob(
      input({ url: "https://linkedin.com/jobs/view/111?utm_source=x" }),
    );
    expect(again).toEqual({ ok: false, reason: "duplicate", existingId: first.job.id });
    expect(await listJobs()).toHaveLength(1);
  });

  test("clamps a very long description", async () => {
    const result = await createJob(input({ description: "x".repeat(60000) }));
    if (!result.ok) throw new Error("create failed");
    expect(result.job.description.endsWith("[…truncated]")).toBe(true);
  });
});

describe("updateJob", () => {
  test("finds the row by ID even after the Sheet was re-sorted by hand", async () => {
    await mock.reset({
      Applications: [
        HEADERS,
        row({ id: "job_c", company: "C", status: "Applied" }),
        row({ id: "job_a", company: "A", status: "Applied" }),
        row({ id: "job_b", company: "B", status: "Applied" }),
      ],
      Timeline: [TIMELINE_HEADERS],
    });
    const result = await updateJob("job_a", { status: "Interview" });
    expect(result.ok).toBe(true);
    const byId = Object.fromEntries((await listJobs()).map((j) => [j.id, j]));
    expect(byId.job_a.status).toBe("Interview");
    expect(byId.job_b.status).toBe("Applied");
    expect(byId.job_c.status).toBe("Applied");
    const detail = await getJob("job_a");
    expect(detail?.timeline[0]).toMatchObject({ event: "Status → Interview", source: "Dashboard" });
  });

  test("reports a job that is no longer in the Sheet", async () => {
    expect(await updateJob("job_missing0", { notes: "x" })).toEqual({
      ok: false,
      reason: "not-found",
    });
  });

  test("editing notes does not add a timeline event", async () => {
    await mock.reset({
      Applications: [HEADERS, row({ id: "job_a", status: "Applied" })],
      Timeline: [TIMELINE_HEADERS],
    });
    await updateJob("job_a", { notes: "Recruiter is Jane" });
    const detail = await getJob("job_a");
    expect(detail?.job.notes).toBe("Recruiter is Jane");
    expect(detail?.timeline).toEqual([]);
  });
});

describe("getJob", () => {
  test("returns null for an unknown ID", async () => {
    expect(await getJob("job_nope0000")).toBeNull();
  });

  test("lists the timeline newest first", async () => {
    await mock.reset({
      Applications: [HEADERS, row({ id: "job_a" })],
      Timeline: [
        TIMELINE_HEADERS,
        ["job_a", "2026-12-01", "Added", "Dashboard"],
        ["job_b", "2026-12-02", "Added", "Dashboard"],
        ["job_a", "2026-12-03", "Status → Screening", "Gmail"],
      ],
    });
    const detail = await getJob("job_a");
    expect(detail?.timeline.map((e) => e.date)).toEqual(["2026-12-03", "2026-12-01"]);
  });
});

describe("errors", () => {
  test("a rate-limited Sheets call rejects with SheetsError 429", async () => {
    await mock.failNext(429);
    await expect(listJobs()).rejects.toMatchObject({ name: "SheetsError", status: 429 });
    await expect(listJobs()).resolves.toEqual([]);
    expect(SheetsError).toBeDefined();
  });
});

describe("hand-added columns", () => {
  test("updating a job keeps what Luis typed in a column the app doesn't know", async () => {
    await mock.reset({
      Applications: [
        [...HEADERS, "Recruiter"],
        [...row({ id: "job_a", status: "Applied" }), "Jane Cruz"],
      ],
      Timeline: [TIMELINE_HEADERS],
    });
    await updateJob("job_a", { status: "Screening" });
    const state = await mock.state();
    expect(state.Applications[1].at(-1)).toBe("Jane Cruz");
  });
});

describe("ensureTabs", () => {
  test("creates both tabs with headers in a blank Sheet, and a re-run changes nothing", async () => {
    await mock.reset({ Sheet1: [] });
    await ensureTabs();
    let state = await mock.state();
    expect(state.Applications).toEqual([HEADERS]);
    expect(state.Timeline).toEqual([TIMELINE_HEADERS]);

    await mock.reset({ ...state, Applications: [HEADERS, row({ id: "job_a" })] });
    await ensureTabs();
    state = await mock.state();
    expect(state.Applications).toHaveLength(2);
  });
});

describe("writes touch only what changed", () => {
  test("changing status leaves every other cell exactly as it was in the Sheet", async () => {
    const original = row({
      id: "job_a",
      status: "Applied",
      salary: "80000",
      description: "  padded text  ",
    });
    await mock.reset({ Applications: [HEADERS, original], Timeline: [TIMELINE_HEADERS] });
    await updateJob("job_a", { status: "Interview" });
    const after = (await mock.state()).Applications[1];
    const changed = HEADERS.filter((_, i) => after[i] !== original[i]);
    expect(changed.sort()).toEqual(["Last update", "Status"]);
  });

  test("a field that wasn't sent is never written", async () => {
    await mock.reset({
      Applications: [HEADERS, row({ id: "job_a", status: "Interview", notes: "old" })],
      Timeline: [TIMELINE_HEADERS],
    });
    await updateJob("job_a", { notes: "new" });
    const [job] = await listJobs();
    expect(job.status).toBe("Interview");
    expect(job.notes).toBe("new");
  });
});

describe("rows added by hand without an ID", () => {
  test("get an ID written into the Sheet and show up", async () => {
    await mock.reset({
      Applications: [
        HEADERS,
        row({ id: "job_a", company: "A" }),
        row({ company: "Typed by hand" }),
        [],
      ],
      Timeline: [TIMELINE_HEADERS],
    });
    const jobs = await listJobs();
    expect(jobs.map((j) => j.company)).toEqual(["A", "Typed by hand"]);
    const added = jobs[1];
    expect(added.id).toMatch(/^job_[a-z0-9]{8}$/);
    const state = await mock.state();
    expect(state.Applications[2][0]).toBe(added.id);
    expect(state.Applications[3] ?? []).toEqual([]);
    expect((await listJobs())[1].id).toBe(added.id);
  });
});

describe("timeline source and events for the skills", () => {
  const seeded = async () =>
    mock.reset({
      Applications: [
        HEADERS,
        row({ id: "job_a", company: "A", status: "Applied", lastUpdate: "2026-01-01" }),
      ],
      Timeline: [TIMELINE_HEADERS],
    });

  test("createJob logs 'Added' with the given source", async () => {
    const result = await createJob(input(), { source: "Gmail" });
    expect(result.ok).toBe(true);
    const state = await mock.state();
    expect(state.Timeline[1].slice(2)).toEqual(["Added", "Gmail"]);
  });

  test("updateJob logs the given event text and source instead of 'Status → X · Dashboard'", async () => {
    await seeded();
    await updateJob(
      "job_a",
      { status: "Interview" },
      { source: "Gmail", event: "Interview invite" },
    );
    const state = await mock.state();
    expect(state.Timeline[1].slice(2)).toEqual(["Interview invite", "Gmail"]);
  });

  test("addEvent appends one timeline row and bumps Last update", async () => {
    await seeded();
    expect(await addEvent("job_a", "Recruiter replied", "Gmail")).toEqual({ ok: true });
    const state = await mock.state();
    expect(state.Timeline.slice(1).map((r: string[]) => r.slice(2))).toEqual([
      ["Recruiter replied", "Gmail"],
    ]);
    const [job] = await listJobs();
    expect(job.lastUpdate).not.toBe("2026-01-01");
  });

  test("addEvent on a missing job reports not ok and writes nothing", async () => {
    await seeded();
    expect(await addEvent("job_missing", "x", "Gmail")).toEqual({ ok: false });
    expect((await mock.state()).Timeline).toHaveLength(1);
  });
});
