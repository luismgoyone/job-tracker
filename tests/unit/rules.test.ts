import { describe, expect, test } from "vitest";

import { emptyJob, type Job } from "@/lib/jobs/model";
import {
  askingPay,
  matchJob,
  remainingToday,
  salaryDecision,
  staleApplied,
  statusChange,
  toMonthlyPhp,
} from "@/lib/jobs/rules";

const job = (over: Partial<Job>): Job => ({ ...emptyJob(), id: "job_x", ...over });

describe("statusChange", () => {
  test.each([
    ["Interview", "Applied", "backwards"],
    ["Offer", "Screening", "backwards"],
    ["Applied", "Interview", "ok"],
    ["Saved", "Applied", "ok"],
    ["Needs you", "Applied", "ok"],
    ["Interview", "Rejected", "ok"],
    ["Screening", "Withdrawn", "ok"],
    ["Ghosted", "Screening", "ok"],
    ["Ghosted", "Applied", "ok"],
    ["Rejected", "Interview", "ok"],
    ["Rejected", "Screening", "ok"],
    ["Rejected", "Applied", "backwards"],
    ["Withdrawn", "Applied", "backwards"],
    ["Rejected", "Ghosted", "backwards"],
    ["Applied", "Applied", "same"],
    ["Waiting on reference", "Applied", "ok"],
  ] as const)("%s → %s is %s", (from, to, expected) => {
    expect(statusChange(from, to)).toBe(expected);
  });
});

describe("matchJob", () => {
  const jobs = [
    job({
      id: "job_li",
      company: "Acme",
      role: "Frontend Engineer",
      url: "https://www.linkedin.com/jobs/view/111",
    }),
    job({ id: "job_b1", company: "Beta Labs", role: "Frontend Engineer", status: "Applied" }),
    job({ id: "job_b2", company: "Beta Labs", role: "Backend Engineer", status: "Applied" }),
    job({ id: "job_c", company: "Gamma", role: "Engineer", status: "Applied" }),
  ];

  test("matches by canonical URL first, ignoring tracking params", () => {
    expect(
      matchJob(jobs, { company: "Wrong Co", url: "https://linkedin.com/jobs/view/111/?trk=abc" }),
    ).toEqual({
      match: jobs[0],
    });
  });

  test("matches company + role ignoring case, punctuation and company suffixes", () => {
    expect(matchJob(jobs, { company: "Acme, Inc.", role: "frontend engineer" })).toEqual({
      match: jobs[0],
    });
  });

  test("two open rows for the same company and no role is ambiguous", () => {
    expect(matchJob(jobs, { company: "Beta Labs LLC" })).toEqual({ ambiguous: [jobs[1], jobs[2]] });
  });

  test("company alone matches when exactly one open row has it", () => {
    expect(matchJob(jobs, { company: "gamma" })).toEqual({ match: jobs[3] });
  });

  test("company with a role that matches no row is none, not a guess", () => {
    expect(matchJob(jobs, { company: "Gamma", role: "Designer" })).toEqual({ none: true });
  });

  test("an unknown company is none", () => {
    expect(matchJob(jobs, { company: "Delta" })).toEqual({ none: true });
  });
});

describe("staleApplied", () => {
  const today = "2026-12-31";
  test("picks Applied/Screening rows with no update for 30+ days", () => {
    const jobs = [
      job({ id: "a30", status: "Applied", lastUpdate: "2026-12-01" }),
      job({ id: "a29", status: "Applied", lastUpdate: "2026-12-02" }),
      job({ id: "s40", status: "Screening", lastUpdate: "2026-11-21" }),
      job({ id: "i40", status: "Interview", lastUpdate: "2026-11-21" }),
      job({ id: "none", status: "Applied", lastUpdate: "" }),
    ];
    expect(staleApplied(jobs, today).map((j) => j.id)).toEqual(["a30", "s40"]);
  });
});

describe("salary", () => {
  test("hourly pay is converted at 160 hours a month, yearly divided by 12", () => {
    expect(toMonthlyPhp(25, "hour", 58)).toBe(232_000);
    expect(toMonthlyPhp(1_200_000, "year", 1)).toBe(100_000);
    expect(toMonthlyPhp(90_000, "month", 1)).toBe(90_000);
  });

  test.each([
    ["Full-time", 232_000, true],
    ["Full-time", 96_000, true], // $1,500 at ₱64, the fallback when no USD rate is given
    ["Full-time", 95_999, false],
    ["Full-time", 80_000, false],
    ["", 80_000, false],
    ["Contract", 55_000, true],
    ["Contract", 50_000, true],
    ["Part-time", 45_000, false],
    ["Full-time", null, true],
    ["Contract", null, true],
  ] as const)("%s at %s → ok %s", (workType, monthly, ok) => {
    expect(salaryDecision(workType, monthly).ok).toBe(ok);
  });

  test("full-time needs $1,500/month at the day's USD rate", () => {
    // $1,500 × ₱64.16 = ₱96,240
    expect(salaryDecision("Full-time", 96_240, 64.16).ok).toBe(true);
    expect(salaryDecision("Full-time", 96_239, 64.16).ok).toBe(false);
    expect(salaryDecision("Full-time", 96_239, 64.16).reason).toContain("$1,500");
    // a weaker peso lowers the bar in pesos, not in dollars
    expect(salaryDecision("Full-time", 95_250, 63.5).ok).toBe(true);
    // contract minimum is unchanged
    expect(salaryDecision("Contract", 50_000, 64.16).ok).toBe(true);
  });
});

describe("askingPay", () => {
  test.each([
    // [workType, range (PHP/month) or null, ask]
    ["Contract", { low: 60_000, top: 100_000 }, 80_000], // midpoint
    ["Contract", { low: 50_000, top: 80_000 }, 70_000], // midpoint under the floor, top reaches it
    ["Contract", { low: 50_000, top: 60_000 }, 60_000], // top under the floor: ask the top
    ["Part-time", { low: null, top: 90_000 }, 90_000], // one figure
    ["Contract", { low: null, top: 55_000 }, 55_000], // one figure under the floor
    ["Contract", null, 70_000], // no pay posted
    ["Full-time", { low: 370_000, top: 550_000 }, 460_000],
    ["Full-time", { low: 90_000, top: 150_000 }, 147_200], // $2,300 at ₱64, the fallback
    ["Full-time", { low: 90_000, top: 140_000 }, 140_000], // top under the ask floor: ask the top
    ["Full-time", { low: 80_000, top: 100_000 }, 100_000],
    ["Full-time", null, 147_200],
    ["", null, 147_200],
  ] as const)("%s %j → asks ₱%s", (workType, range, ask) => {
    expect(askingPay(workType, range)).toBe(ask);
  });

  test("full-time asks at least $2,300/month at the day's USD rate", () => {
    // $2,300 × ₱64.16 = ₱147,568
    expect(askingPay("Full-time", null, 64.16)).toBe(147_568);
    expect(askingPay("Full-time", { low: 100_000, top: 200_000 }, 64.16)).toBe(150_000);
    expect(askingPay("Full-time", { low: 100_000, top: 160_000 }, 64.16)).toBe(147_568);
    expect(askingPay("Contract", null, 64.16)).toBe(70_000);
  });

  test("an 'up to' figure is a ceiling: ask a quarter of the way from the floor to it", () => {
    // up to ₱350k full-time: ₱147,568 + (350,000 − 147,568) / 4 = ₱198,176
    expect(askingPay("Full-time", { low: null, top: 350_000, upTo: true }, 64.16)).toBe(198_176);
    // contract: ₱70k + (150k − 70k) / 4
    expect(askingPay("Contract", { low: null, top: 150_000, upTo: true })).toBe(90_000);
    // a ceiling under the floor: ask the ceiling, as with any top under the floor
    expect(askingPay("Contract", { low: null, top: 60_000, upTo: true })).toBe(60_000);
    // a plain single figure is still asked back
    expect(askingPay("Full-time", { low: null, top: 350_000 }, 64.16)).toBe(350_000);
  });
});

describe("remainingToday", () => {
  test("counts only today's Claude applications against the cap of 25", () => {
    const jobs = [
      job({ appliedBy: "Claude", appliedOn: "2026-12-08", status: "Applied" }),
      job({ appliedBy: "Claude", appliedOn: "2026-12-08", status: "Interview" }),
      job({ appliedBy: "Claude", appliedOn: "2026-12-07", status: "Applied" }),
      job({ appliedBy: "Luis", appliedOn: "2026-12-08", status: "Applied" }),
      job({ appliedBy: "Claude", appliedOn: "2026-12-08", status: "Needs you" }),
    ];
    expect(remainingToday(jobs, "2026-12-08")).toBe(23);
    expect(remainingToday([], "2026-12-08", 15)).toBe(15);
  });
});
