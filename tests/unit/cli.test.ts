import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";

import { runJobs } from "@/lib/jobs/cli";
import { APPLICATION_COLUMNS, emptyJob, TIMELINE_HEADERS, toRow, type Job } from "@/lib/jobs/model";

import { startMockSheets, type MockSheets } from "../support/mock-sheets.mts";

const HEADERS = APPLICATION_COLUMNS.map((c) => c.header);
const row = (over: Partial<Job>) => toRow({ ...emptyJob(), ...over }, HEADERS);
let mock: MockSheets;
let stateDir: string;
const run = (...argv: string[]) => runJobs(argv, { stateDir });

beforeAll(async () => {
  mock = await startMockSheets();
  vi.stubEnv("SHEETS_API_URL", mock.url);
  vi.stubEnv("GOOGLE_SHEET_ID", "test-sheet");
  stateDir = await mkdtemp(join(tmpdir(), "jobs-state-"));
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await mock.close();
  await rm(stateDir, { recursive: true, force: true });
});
beforeEach(() =>
  mock.reset({
    Applications: [
      HEADERS,
      row({
        id: "job_li",
        company: "Acme",
        role: "Frontend Engineer",
        status: "Interview",
        url: "https://www.linkedin.com/jobs/view/111",
        description: "long text",
        lastUpdate: "2026-12-01",
      }),
      row({
        id: "job_old",
        company: "Old Co",
        role: "Dev",
        status: "Applied",
        lastUpdate: "2020-01-01",
      }),
    ],
    Timeline: [TIMELINE_HEADERS],
  }),
);

describe("pnpm jobs", () => {
  test("list leaves out long fields unless --full", async () => {
    const { code, out } = await run("list");
    expect(code).toBe(0);
    expect((out as Job[])[0]).not.toHaveProperty("description");
    const full = await run("list", "--full");
    expect((full.out as Job[])[0].description).toBe("long text");
  });

  test("list --status filters", async () => {
    const { out } = await run("list", "--status", "Applied");
    expect((out as Job[]).map((j) => j.id)).toEqual(["job_old"]);
  });

  test("check finds an applied posting under a tracking link", async () => {
    expect(
      (await run("check", "--url", "https://www.linkedin.com/jobs/view/111/?trk=x")).out,
    ).toEqual({
      duplicate: true,
      id: "job_li",
      status: "Interview",
    });
    expect((await run("check", "--url", "https://www.linkedin.com/jobs/view/222")).out).toEqual({
      duplicate: false,
    });
  });

  test("match returns a short summary of the matched row", async () => {
    const { out } = await run("match", "--company", "ACME inc", "--role", "frontend engineer");
    expect(out).toEqual({
      match: {
        id: "job_li",
        company: "Acme",
        role: "Frontend Engineer",
        status: "Interview",
        lastUpdate: "2026-12-01",
        url: "https://www.linkedin.com/jobs/view/111",
      },
    });
  });

  test("update refuses to move a row backwards and leaves the Sheet alone", async () => {
    const before = await mock.state();
    const { code, out } = await run(
      "update",
      "job_li",
      "--json",
      '{"status":"Applied"}',
      "--source",
      "Gmail",
    );
    expect(code).toBe(0);
    expect(out).toEqual({ ok: false, reason: "backwards", from: "Interview", to: "Applied" });
    expect(await mock.state()).toEqual(before);
  });

  test("update --force writes a backwards move", async () => {
    const { out } = await run("update", "job_li", "--json", '{"status":"Applied"}', "--force");
    expect(out).toMatchObject({ ok: true });
    expect((await mock.state()).Applications[1][HEADERS.indexOf("Status")]).toBe("Applied");
  });

  test("update logs the event text and source", async () => {
    await run(
      "update",
      "job_old",
      "--json",
      '{"status":"Interview"}',
      "--source",
      "Gmail",
      "--event",
      "Interview invite",
    );
    expect((await mock.state()).Timeline[1].slice(2)).toEqual(["Interview invite", "Gmail"]);
  });

  test("update rejects unknown fields", async () => {
    const { code } = await run("update", "job_li", "--json", '{"salaryy":"1"}');
    expect(code).toBe(2);
  });

  test("add creates a row with the given source", async () => {
    const { out } = await run(
      "add",
      "--json",
      '{"company":"New Co","role":"Engineer","status":"Applied","url":"https://jobs.example.com/1","appliedBy":"Luis"}',
      "--source",
      "Gmail",
    );
    expect(out).toMatchObject({ ok: true });
    const state = await mock.state();
    expect(state.Applications).toHaveLength(4);
    expect(state.Timeline[1].slice(2)).toEqual(["Added", "Gmail"]);
  });

  test("event logs without changing fields", async () => {
    expect(
      (await run("event", "job_li", "--event", "Recruiter replied", "--source", "Gmail")).out,
    ).toEqual({ ok: true });
  });

  test("ghost marks only rows with no update for 30 days", async () => {
    const { out } = await run("ghost");
    expect(out).toEqual({ ghosted: ["job_old"] });
    const state = await mock.state();
    expect(state.Applications[2][HEADERS.indexOf("Status")]).toBe("Ghosted");
    expect(state.Applications[1][HEADERS.indexOf("Status")]).toBe("Interview");
    expect(state.Timeline[1].slice(2)).toEqual(["No reply in 30 days", "track-jobs"]);
  });

  test("state remembers values between runs", async () => {
    expect((await run("state", "get", "lastTrackRun")).out).toBeNull();
    await run("state", "set", "lastTrackRun", "2026-12-08");
    expect((await run("state", "get", "lastTrackRun")).out).toBe("2026-12-08");
  });

  test("an unknown command prints usage with code 2", async () => {
    const { code, out } = await run("frobnicate");
    expect(code).toBe(2);
    expect(String((out as { error: string }).error)).toMatch(/usage/i);
  });
});

describe("pnpm jobs apply rules", () => {
  test("salary converts and decides", async () => {
    const { out } = await run(
      "salary",
      "--amount",
      "25",
      "--period",
      "hour",
      "--rate",
      "58",
      "--work-type",
      "Full-time",
    );
    expect(out).toMatchObject({ monthlyPhp: 232000, ok: true });
    expect((await run("salary", "--work-type", "Contract")).out).toMatchObject({
      monthlyPhp: null,
      ok: true,
    });
  });

  test("salary judges full-time against $1,500 at --usd-rate", async () => {
    const salary = (amount: string) =>
      run(
        "salary",
        "--amount",
        amount,
        "--period",
        "month",
        "--rate",
        "64.16",
        "--usd-rate",
        "64.16",
        "--work-type",
        "Full-time",
      );
    expect((await salary("1250")).out).toMatchObject({ ok: false, ask: null });
    expect((await salary("1500")).out).toMatchObject({ ok: true, ask: 1500 });
    // no pay posted: ask $2,300 in pesos at the day's rate
    expect(
      (await run("salary", "--work-type", "Full-time", "--usd-rate", "64.16")).out,
    ).toMatchObject({ ok: true, askMonthlyPhp: 147_568 });
  });

  test("salary rejects a bad --usd-rate", async () => {
    const { code } = await run("salary", "--work-type", "Full-time", "--usd-rate", "abc");
    expect(code).toBe(2);
  });

  test("salary judges a range by its top and asks for the midpoint, in the posted currency and period", async () => {
    // NZD 110k–160k a year at ₱36/NZD → ₱330k–₱480k a month
    const { out } = await run(
      "salary",
      "--min-amount",
      "110000",
      "--amount",
      "160000",
      "--period",
      "year",
      "--rate",
      "36",
      "--work-type",
      "Full-time",
    );
    expect(out).toMatchObject({ monthlyPhp: 480000, ok: true, askMonthlyPhp: 405000, ask: 135000 });
  });

  test("salary asks the floor in PHP when no pay is posted, and gives an hourly ask to 2 decimals", async () => {
    expect((await run("salary", "--work-type", "Contract")).out).toMatchObject({
      askMonthlyPhp: 70000,
      ask: null,
    });
    const { out } = await run(
      "salary",
      "--amount",
      "10",
      "--period",
      "hour",
      "--rate",
      "58",
      "--work-type",
      "Contract",
    );
    // $10/h = ₱92,800/month: one figure, above the floor → ask it back
    expect(out).toMatchObject({ askMonthlyPhp: 92800, ask: 10 });
  });

  test("salary gives no ask when the pay fails the rule", async () => {
    const { out } = await run(
      "salary",
      "--amount",
      "40000",
      "--period",
      "month",
      "--rate",
      "1",
      "--work-type",
      "Full-time",
    );
    expect(out).toMatchObject({ ok: false, askMonthlyPhp: null, ask: null });
  });

  test("salary --up-to treats the one figure as a ceiling, not the ask", async () => {
    const { out } = await run(
      "salary",
      "--amount",
      "350000",
      "--up-to",
      "--period",
      "month",
      "--rate",
      "1",
      "--usd-rate",
      "64.16",
      "--work-type",
      "Full-time",
    );
    expect(out).toMatchObject({ monthlyPhp: 350000, ok: true, askMonthlyPhp: 198176, ask: 198176 });
  });

  test("salary rejects --up-to with --min-amount", async () => {
    const { code } = await run(
      "salary",
      "--min-amount",
      "100000",
      "--amount",
      "350000",
      "--up-to",
      "--period",
      "month",
      "--rate",
      "1",
      "--work-type",
      "Full-time",
    );
    expect(code).toBe(2);
  });

  test("salary rejects a low end above the top", async () => {
    const { code } = await run(
      "salary",
      "--min-amount",
      "9",
      "--amount",
      "5",
      "--period",
      "hour",
      "--rate",
      "58",
      "--work-type",
      "Contract",
    );
    expect(code).toBe(2);
  });

  test("salary rejects a bad period", async () => {
    expect(
      (
        await run(
          "salary",
          "--amount",
          "5",
          "--period",
          "week",
          "--rate",
          "1",
          "--work-type",
          "Contract",
        )
      ).code,
    ).toBe(2);
  });

  test("cap reports what is left today", async () => {
    expect((await run("cap")).out).toEqual({ remaining: 25, cap: 25 });
  });
});

describe("review fixes", () => {
  test("update with the same status and an --event still logs the event", async () => {
    const { out } = await run(
      "update",
      "job_li",
      "--json",
      '{"status":"Interview"}',
      "--source",
      "Gmail",
      "--event",
      "2nd-round interview invite",
    );
    expect(out).toMatchObject({ ok: true });
    expect((await mock.state()).Timeline[1].slice(2)).toEqual([
      "2nd-round interview invite",
      "Gmail",
    ]);
  });

  test("check also catches the same company and role under another board's link", async () => {
    const { out } = await run(
      "check",
      "--url",
      "https://www.indeed.com/viewjob?jk=999",
      "--company",
      "Acme Inc",
      "--role",
      "frontend engineer",
    );
    expect(out).toEqual({ duplicate: true, id: "job_li", status: "Interview" });
  });

  test("check with company only is a duplicate when the company has an open row", async () => {
    const { out } = await run(
      "check",
      "--url",
      "https://jobs.example.com/x",
      "--company",
      "Acme",
      "--role",
      "Designer",
    );
    expect(out).toEqual({ duplicate: false });
  });
});
