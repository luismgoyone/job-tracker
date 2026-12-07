import { describe, expect, test } from "vitest";

import {
  APPLICATION_COLUMNS,
  clampCell,
  isKnownStatus,
  newJobId,
  parseApplications,
  parseTimeline,
  STATUSES,
  timelineRow,
  toRow,
  type Job,
} from "@/lib/jobs/model";

const HEADERS = APPLICATION_COLUMNS.map((c) => c.header);

const fullJob: Job = {
  id: "job_abc12345",
  company: "Acme",
  role: "Frontend Engineer",
  location: "Remote",
  workType: "Full-time",
  salary: "$3,000/mo",
  source: "LinkedIn",
  url: "https://www.linkedin.com/jobs/view/1",
  status: "Applied",
  needsYouReason: "",
  appliedOn: "2026-12-01",
  lastUpdate: "2026-12-02",
  appliedBy: "Claude",
  answersGiven: 'Q: "Why us?"\nA: Because, honestly, you ship.',
  notes: "",
  description: 'Line one, with "quotes".\n\nLine two, with commas, and more.',
};

describe("columns", () => {
  test("headers are in the spec's order with ID first", () => {
    expect(HEADERS).toEqual([
      "ID",
      "Company",
      "Role",
      "Location",
      "Work type",
      "Salary (as posted)",
      "Source",
      "URL",
      "Status",
      "Needs you reason",
      "Applied on",
      "Last update",
      "Applied by",
      "Answers given",
      "Notes",
      "Description",
    ]);
  });

  test("statuses are exactly the spec's list", () => {
    expect(STATUSES).toEqual([
      "Saved",
      "Applied",
      "Screening",
      "Interview",
      "Offer",
      "Rejected",
      "Withdrawn",
      "Ghosted",
      "Needs you",
    ]);
  });
});

describe("parseApplications", () => {
  test("maps cells by header name, whatever the column order, ignoring extra columns", () => {
    const headers = ["Role", "Recruiter", "ID", "Company", "Status"];
    const jobs = parseApplications([headers, ["Engineer", "Jane", "job_1", "Acme", "Applied"]]);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      id: "job_1",
      company: "Acme",
      role: "Engineer",
      status: "Applied",
    });
    expect(jobs[0]).not.toHaveProperty("Recruiter");
  });

  test("keeps a hand-typed status as written", () => {
    const [job] = parseApplications([
      HEADERS,
      ["job_1", "Acme", "Dev", "", "", "", "", "", "interviewing"],
    ]);
    expect(job.status).toBe("interviewing");
    expect(isKnownStatus(job.status)).toBe(false);
    expect(isKnownStatus("Interview")).toBe(true);
  });

  test("fills missing cells with empty strings and trims whitespace", () => {
    const [job] = parseApplications([HEADERS, ["  job_1 ", " Acme "]]);
    expect(job.id).toBe("job_1");
    expect(job.company).toBe("Acme");
    expect(job.role).toBe("");
    expect(job.description).toBe("");
  });

  test("skips rows without an ID", () => {
    const jobs = parseApplications([HEADERS, ["", "No id"], [], ["job_2", "Kept"]]);
    expect(jobs.map((j) => j.id)).toEqual(["job_2"]);
  });

  test("an empty sheet has no jobs", () => {
    expect(parseApplications([])).toEqual([]);
    expect(parseApplications([HEADERS])).toEqual([]);
  });
});

describe("toRow", () => {
  test("round-trips a full job, including quotes, commas and newlines", () => {
    const row = toRow(fullJob, HEADERS);
    expect(parseApplications([HEADERS, row])).toEqual([fullJob]);
  });

  test("writes cells in the sheet's own header order and leaves unknown columns blank", () => {
    const headers = ["Company", "Recruiter", "ID"];
    expect(toRow(fullJob, headers)).toEqual(["Acme", "", "job_abc12345"]);
  });
});

describe("timeline", () => {
  test("parses and writes Job ID, Date, Event, Source", () => {
    const event = { jobId: "job_1", date: "2026-12-01", event: "Added", source: "Dashboard" };
    expect(timelineRow(event)).toEqual(["job_1", "2026-12-01", "Added", "Dashboard"]);
    expect(parseTimeline([["Job ID", "Date", "Event", "Source"], timelineRow(event)])).toEqual([
      event,
    ]);
  });
});

describe("helpers", () => {
  test("clampCell keeps short text and cuts long text under the Sheets cell limit", () => {
    expect(clampCell("short")).toBe("short");
    const clamped = clampCell("a".repeat(60000));
    expect(clamped.length).toBe(49000 + "\n[…truncated]".length);
    expect(clamped.endsWith("\n[…truncated]")).toBe(true);
  });

  test("newJobId makes job_ plus 8 base36 characters", () => {
    expect(newJobId()).toMatch(/^job_[a-z0-9]{8}$/);
    expect(newJobId()).not.toBe(newJobId());
  });
});
