/**
 * `pnpm jobs <command>` — the only way the /track-jobs and /apply-job skills touch the Sheet.
 * Every command returns JSON; rules that need no judgment are enforced here, not in the skills.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { z } from "zod";

import { emptyJob, STATUSES, type Job } from "./model";
import { addEvent, createJob, listJobs, today, updateJob } from "./repo";
import {
  askingPay,
  DAILY_CAP,
  matchJob,
  remainingToday,
  salaryDecision,
  staleApplied,
  statusChange,
  toMonthlyPhp,
  type PayPeriod,
} from "./rules";
import { canonicalUrl } from "./url";

export const USAGE = `usage: pnpm jobs <command>
  list [--status S] [--full]
  match --company C [--role R] [--url U]
  check --url U [--company C --role R]
  add --json '<fields>' [--source S]
  update <id> --json '<fields>' [--source S] [--event E] [--force]
  event <id> --event E --source S
  ghost [--days 30]
  state get <key> | state set <key> <value>
  salary [[--min-amount LOW | --up-to] --amount TOP --period hour|month|year --rate PHP_PER_UNIT] [--usd-rate PHP_PER_USD] --work-type W
  cap`;

export type Deps = { stateDir?: string };
export type Result = { code: number; out: unknown };

class UsageError extends Error {}

const fieldsSchema = z
  .object({
    company: z.string(),
    role: z.string(),
    location: z.string(),
    workType: z.string(),
    salary: z.string(),
    source: z.string(),
    url: z.string(),
    status: z.enum(STATUSES),
    needsYouReason: z.string(),
    appliedOn: z.string(),
    appliedBy: z.string(),
    answersGiven: z.string(),
    notes: z.string(),
    description: z.string(),
  })
  .partial()
  .strict();

function parseFields(json: string | undefined): z.infer<typeof fieldsSchema> {
  if (!json) throw new UsageError("--json is required");
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new UsageError("--json is not valid JSON");
  }
  const parsed = fieldsSchema.safeParse(data);
  if (!parsed.success) throw new UsageError(`--json: ${parsed.error.issues[0].message}`);
  return parsed.data;
}

const summary = (j: Job) => ({
  id: j.id,
  company: j.company,
  role: j.role,
  status: j.status,
  url: j.url,
  lastUpdate: j.lastUpdate,
});

const withoutLongFields = (j: Job) => {
  const { description: _d, answersGiven: _a, ...rest } = j;
  void _d;
  void _a;
  return rest;
};

async function readState(dir: string): Promise<Record<string, unknown>> {
  try {
    return JSON.parse(await readFile(join(dir, "jobs.json"), "utf8"));
  } catch {
    return {};
  }
}

export async function runJobs(argv: string[], deps: Deps = {}): Promise<Result> {
  try {
    return { code: 0, out: await dispatch(argv, deps) };
  } catch (error) {
    if (error instanceof UsageError)
      return { code: 2, out: { error: `${error.message}\n${USAGE}` } };
    throw error;
  }
}

async function dispatch(argv: string[], deps: Deps): Promise<unknown> {
  const [command, ...rest] = argv;
  let parsed;
  try {
    parsed = parseArgs({
      args: rest,
      allowPositionals: true,
      options: {
        status: { type: "string" },
        full: { type: "boolean" },
        company: { type: "string" },
        role: { type: "string" },
        url: { type: "string" },
        json: { type: "string" },
        source: { type: "string" },
        event: { type: "string" },
        force: { type: "boolean" },
        days: { type: "string" },
        amount: { type: "string" },
        "min-amount": { type: "string" },
        "up-to": { type: "boolean" },
        period: { type: "string" },
        rate: { type: "string" },
        "usd-rate": { type: "string" },
        "work-type": { type: "string" },
      },
    });
  } catch (error) {
    throw new UsageError((error as Error).message);
  }
  const { values: opt, positionals: pos } = parsed;

  switch (command) {
    case "list": {
      const jobs = (await listJobs()).filter((j) => !opt.status || j.status === opt.status);
      return opt.full ? jobs : jobs.map(withoutLongFields);
    }
    case "match": {
      if (!opt.company && !opt.url) throw new UsageError("match needs --company or --url");
      const result = matchJob(await listJobs(), {
        company: opt.company ?? "",
        role: opt.role,
        url: opt.url,
      });
      if ("match" in result) return { match: summary(result.match) };
      if ("ambiguous" in result) return { ambiguous: result.ambiguous.map(summary) };
      return result;
    }
    case "check": {
      if (!opt.url) throw new UsageError("check needs --url");
      const jobs = await listJobs();
      const url = canonicalUrl(opt.url);
      let found = jobs.find((j) => j.url && canonicalUrl(j.url) === url);
      // The same job on another board (or the company site) has a different link.
      if (!found && opt.company && opt.role) {
        const result = matchJob(jobs, { company: opt.company, role: opt.role });
        if ("match" in result) found = result.match;
        else if ("ambiguous" in result) found = result.ambiguous[0];
      }
      return found ? { duplicate: true, id: found.id, status: found.status } : { duplicate: false };
    }
    case "add": {
      const fields = parseFields(opt.json);
      const { id: _id, lastUpdate: _lu, ...blank } = emptyJob();
      void _id;
      void _lu;
      return createJob(
        { ...blank, appliedOn: today(), ...fields },
        { source: opt.source ?? "Claude" },
      );
    }
    case "update": {
      const id = pos[0];
      if (!id) throw new UsageError("update needs a job id");
      const patch = parseFields(opt.json);
      if (patch.status) {
        const current = (await listJobs()).find((j) => j.id === id);
        if (!current) return { ok: false, reason: "not-found" };
        const change = statusChange(current.status, patch.status);
        if (change === "backwards" && !opt.force) {
          return { ok: false, reason: "backwards", from: current.status, to: patch.status };
        }
        if (change === "same") delete patch.status;
      }
      if (patch.status === undefined && opt.event) {
        // Same stage again (e.g. a 2nd-round invite): keep the event on the timeline.
        const rest = { ...patch };
        if (Object.keys(rest).length) {
          const r = await updateJob(id, rest, { source: opt.source ?? "Claude" });
          if (!r.ok) return r;
        }
        const e = await addEvent(id, opt.event, opt.source ?? "Claude");
        return e.ok ? { ok: true } : { ok: false, reason: "not-found" };
      }
      return updateJob(id, patch, { source: opt.source ?? "Claude", event: opt.event });
    }
    case "event": {
      const id = pos[0];
      if (!id || !opt.event || !opt.source)
        throw new UsageError("event needs <id> --event --source");
      return addEvent(id, opt.event, opt.source);
    }
    case "ghost": {
      const days = opt.days ? Number(opt.days) : 30;
      if (!Number.isInteger(days) || days < 1)
        throw new UsageError("--days must be a whole number");
      const stale = staleApplied(await listJobs(), today(), days);
      for (const job of stale) {
        await updateJob(
          job.id,
          { status: "Ghosted" },
          { source: "track-jobs", event: `No reply in ${days} days` },
        );
      }
      return { ghosted: stale.map((j) => j.id) };
    }
    case "state": {
      const dir = deps.stateDir ?? join(process.cwd(), ".state");
      const [action, key, value] = pos;
      if (
        !key ||
        (action !== "get" && action !== "set") ||
        (action === "set" && value === undefined)
      ) {
        throw new UsageError("state get <key> | state set <key> <value>");
      }
      const state = await readState(dir);
      if (action === "get") return state[key] ?? null;
      state[key] = value;
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, "jobs.json"), JSON.stringify(state, null, 2) + "\n");
      return { ok: true };
    }
    case "salary": {
      const workType = opt["work-type"] ?? "";
      const usdRate = opt["usd-rate"] === undefined ? undefined : Number(opt["usd-rate"]);
      if (usdRate !== undefined && !(usdRate > 0)) {
        throw new UsageError("--usd-rate must be positive");
      }
      if (opt.amount === undefined) {
        return {
          monthlyPhp: null,
          ...salaryDecision(workType, null, usdRate),
          askMonthlyPhp: askingPay(workType, null, usdRate),
          ask: null,
        };
      }
      const amount = Number(opt.amount);
      const rate = Number(opt.rate);
      const period = opt.period as PayPeriod;
      if (!["hour", "month", "year"].includes(period)) {
        throw new UsageError("--period must be hour, month or year");
      }
      if (!(amount > 0) || !(rate > 0))
        throw new UsageError("--amount and --rate must be positive");
      const low = opt["min-amount"] === undefined ? null : Number(opt["min-amount"]);
      if (low !== null && !(low > 0 && low <= amount)) {
        throw new UsageError("--min-amount must be positive and not above --amount");
      }
      const upTo = opt["up-to"] === true;
      if (upTo && low !== null) {
        throw new UsageError("--up-to takes one figure (--amount), not a range");
      }
      // A range is judged by its top figure.
      const monthlyPhp = toMonthlyPhp(amount, period, rate);
      const decision = salaryDecision(workType, monthlyPhp, usdRate);
      if (!decision.ok) return { monthlyPhp, ...decision, askMonthlyPhp: null, ask: null };
      const askMonthlyPhp = askingPay(
        workType,
        { low: low === null ? null : toMonthlyPhp(low, period, rate), top: monthlyPhp, upTo },
        usdRate,
      );
      // Back into the posting's currency and period, for the form.
      const perMonth = askMonthlyPhp / rate;
      const ask =
        period === "hour"
          ? Math.round((perMonth / 160) * 100) / 100
          : Math.round(period === "year" ? perMonth * 12 : perMonth);
      return { monthlyPhp, ...decision, askMonthlyPhp, ask };
    }
    case "cap":
      return { remaining: remainingToday(await listJobs(), today()), cap: DAILY_CAP };
    default:
      throw new UsageError(command ? `unknown command "${command}"` : "no command given");
  }
}
