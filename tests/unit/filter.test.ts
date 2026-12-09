import { describe, expect, test } from "vitest";

import { filterJobs, inDateRange } from "@/lib/jobs/filter";
import { emptyJob, type Job } from "@/lib/jobs/model";

const job = (over: Partial<Job>): Job => ({ ...emptyJob(), ...over });
const jobs = [
  job({
    id: "a",
    company: "ACME Corp",
    role: "Frontend",
    source: "LinkedIn",
    status: "Applied",
    workType: "Full-time",
    lastUpdate: "2026-12-01",
  }),
  job({
    id: "b",
    company: "Foo",
    role: "Go Engineer",
    source: "Wellfound",
    status: "Applied",
    workType: "Contract",
    lastUpdate: "2026-12-05",
  }),
  job({
    id: "c",
    company: "Bar",
    role: "React Dev",
    source: "LinkedIn",
    status: "Screening",
    workType: "Full-time",
    lastUpdate: "2026-12-03",
    notes: "recruiter from acme",
  }),
];
const ids = (list: Job[]) => list.map((j) => j.id);

describe("filterJobs", () => {
  test("no filter returns everything, most recently updated first", () => {
    expect(ids(filterJobs(jobs, {}))).toEqual(["b", "c", "a"]);
  });

  test("filters by status, source and work type", () => {
    expect(ids(filterJobs(jobs, { status: "Screening" }))).toEqual(["c"]);
    expect(ids(filterJobs(jobs, { source: "Wellfound" }))).toEqual(["b"]);
    expect(ids(filterJobs(jobs, { workType: "Full-time" }))).toEqual(["c", "a"]);
  });

  test("combines filters", () => {
    expect(ids(filterJobs(jobs, { source: "LinkedIn", status: "Applied" }))).toEqual(["a"]);
  });

  test("search is case-insensitive over company, role, location and notes", () => {
    expect(ids(filterJobs(jobs, { q: "acme" }))).toEqual(["c", "a"]);
    expect(ids(filterJobs(jobs, { q: "GO ENG" }))).toEqual(["b"]);
    expect(ids(filterJobs(jobs, { q: "  " }))).toEqual(["b", "c", "a"]);
  });

  test("does not change the list it was given", () => {
    const copy = [...jobs];
    filterJobs(jobs, {});
    expect(jobs).toEqual(copy);
  });

  test("date range is on applied-on, inclusive at both ends", () => {
    const dated = [
      job({ id: "x", appliedOn: "2026-11-30", lastUpdate: "1" }),
      job({ id: "y", appliedOn: "2026-12-02", lastUpdate: "2" }),
      job({ id: "z", appliedOn: "2026-12-05", lastUpdate: "3" }),
      job({ id: "n", appliedOn: "", lastUpdate: "4" }),
    ];
    expect(ids(filterJobs(dated, { from: "2026-12-02" }))).toEqual(["z", "y"]);
    expect(ids(filterJobs(dated, { to: "2026-12-02" }))).toEqual(["y", "x"]);
    expect(ids(filterJobs(dated, { from: "2026-12-01", to: "2026-12-04" }))).toEqual(["y"]);
    expect(ids(filterJobs(dated, {}))).toEqual(["n", "z", "y", "x"]);
  });
});

describe("inDateRange", () => {
  test("no range keeps everything, even undated rows", () => {
    expect(inDateRange(job({ appliedOn: "" }), {})).toBe(true);
  });

  test("a range leaves out undated rows", () => {
    expect(inDateRange(job({ appliedOn: "" }), { from: "2026-01-01" })).toBe(false);
  });
});
