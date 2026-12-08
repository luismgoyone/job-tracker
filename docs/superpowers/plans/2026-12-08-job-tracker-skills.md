# Job Tracker Skills Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship `/track-jobs` (Gmail → Sheet) and `/apply-job` (find/apply → Sheet) as Claude Code skills in this repo, backed by a small tested CLI so the skills never write to the Sheet by hand.

**Architecture:** The skills are instructions (`.claude/skills/*/SKILL.md`) that drive Chrome through Claude in Chrome. Every Sheet read/write and every rule that can be decided without judgment (status direction, ghosting, matching, salary threshold, daily cap, de-dup) goes through `pnpm jobs <command>`, a CLI over the existing `src/lib/jobs/repo.ts`, printing JSON. Judgment (reading emails, picking jobs, writing free-text answers) stays in the skill.

**Tech Stack:** TypeScript run with `tsx`, existing repo/model/url modules, Vitest + the in-memory mock Sheets server.

**Spec:** `docs/superpowers/specs/2026-12-06-job-tracker-design.md` (Parts 2, 4, 5).

## Global Constraints

- Chrome must be signed in as **luismichaelgoyone@gmail.com**; each skill checks first and stops otherwise.
- Gmail is read only through Chrome — no Gmail API or connector. Sheet writes only through `pnpm jobs` (service account), never the claude.ai Sheets connector (it isn't the personal account).
- First `/track-jobs` run starts from the day it runs — no backfill.
- Never move a row backwards from an ambiguous email; flag it instead. `Ghosted` after 30 days with no update since Applied; any later email reverses it.
- `/apply-job` submits without asking. Factual answers only from `profile.md` or the resume, else `Needs you`. Free-text answers from true facts, run through `/humanize`, logged verbatim in "Answers given".
- Salary (PHP/month; foreign or hourly converted at the day's rate, hourly × 160): Full-time < ₱80,000 → skip; Contract/Part-time ≥ ₱50,000 → OK (below → skip); no salary listed → not skipped. Full-time expected-salary answer ₱140,000/month in the form's currency/period; Contract/Part-time expected rate → `Needs you` unless the profile has one.
- Remote only; prefer international companies paying in USD/foreign currency, ranked first.
- Hard cap 15 Claude submissions per day (Asia/Manila date) across runs; human pace between applications.
- New account or CAPTCHA required → `Needs you`. Skip already-applied URLs and blocklisted companies.
- `profile.md` is gitignored (public repo); `profile.example.md` is committed.
- Personal accounts only: Google Cloud `luis-job-tracker`, never 24metrics/fraudshield/Storytell.

## Review Focus

1. **One email, two possible rows** (same company, two roles, no URL in the email) — must not update either; report it as ambiguous. Pinned in Task 2 (`matchJob`).
2. **Backward move** (a re-sent "application received" after Interview) — refused and reported, row unchanged. Pinned in Task 2 (`statusChange`) and Task 3 (`update` refuses).
3. **Ghosted then a new email** — a Ghosted row moves to the email's status. Pinned in Task 2.
4. **Same posting under a different link** (LinkedIn tracking params, Indeed `vjk`) found again by `/apply-job` search — `check` reports already-applied. Pinned in Task 3 (`check`).
5. **Cap across midnight** — applications from yesterday (Manila date) don't count toward today's 15. Pinned in Task 4 (`remainingToday`).

---

### Task 1: Local credentials and event source in the repo layer

**Files:**

- Modify: `src/lib/jobs/repo.ts` (`createJob`, `updateJob`; add `addEvent`)
- Test: `tests/unit/repo.test.ts`

**Interfaces:**

- Produces: `createJob(input, opts?: { source?: string })`; `updateJob(id, patch, opts?: { source?: string; event?: string })` — `event` replaces the default `Status → X` text; `addEvent(id: string, event: string, source: string): Promise<{ ok: boolean }>` (not-found → `{ ok: false }`). Default source stays `"Dashboard"`.

- [ ] **Step 1: Local service-account key (ask Luis first — it creates a credential).** With his OK: `gcloud iam service-accounts keys create` for `job-tracker-sheets@luis-job-tracker.iam.gserviceaccount.com` into the scratchpad, write `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`, `GOOGLE_SHEET_ID` into `.env.local` (chmod 600, gitignored), delete the key file. Never print the key.
- [ ] **Step 2: Failing tests** — `createJob(..., { source: "Gmail" })` logs `Added · Gmail`; `updateJob(id, { status: "Interview" }, { source: "Gmail", event: "Interview invite" })` logs `Interview invite · Gmail`; `addEvent(id, "Recruiter replied", "Gmail")` appends one Timeline row and bumps Last update; `addEvent("job_missing", …)` → `{ ok: false }`.
- [ ] **Step 3: Run** `pnpm test tests/unit/repo.test.ts` — Expected: the four new tests FAIL.
- [ ] **Step 4: Implement** the options and `addEvent` (writes the Last update cell via `writeCells`, then `appendTimeline`).
- [ ] **Step 5: Run** `pnpm test` — Expected: all pass.
- [ ] **Step 6: Commit** `feat: timeline source and events for skills`.

### Task 2: Tracking rules

**Files:**

- Create: `src/lib/jobs/rules.ts`
- Test: `tests/unit/rules.test.ts`

**Interfaces:**

- Produces:
  - `statusChange(from: string, to: Status): "ok" | "same" | "backwards"` — rank: Saved/Needs you 0, Applied 1, Screening 2, Interview 3, Offer 4. Rejected and Withdrawn are reachable from anything. From Ghosted, Rejected or Withdrawn, any new status is `"ok"` (a later email reopens it). Unknown hand-typed `from` → `"ok"`.
  - `matchJob(jobs: Job[], q: { url?: string; company: string; role?: string }): { match: Job } | { ambiguous: Job[] } | { none: true }` — canonical URL first; then company (case/punctuation-insensitive, trailing Inc/LLC/Ltd/Corp/Pte dropped) + role (same normalisation); company-only when `role` is absent and exactly one open (non-Rejected/Withdrawn) row has that company.
  - `staleApplied(jobs: Job[], today: string, days = 30): Job[]` — Status Applied or Screening and Last update ≥ `days` before `today`.

- [ ] **Step 1: Failing tests**, at least: Interview→Applied `"backwards"`; Applied→Interview `"ok"`; Interview→Rejected `"ok"`; Ghosted→Screening `"ok"`; Applied→Applied `"same"`; `matchJob` by LinkedIn URL with tracking params; "Acme, Inc." + "frontend engineer" matches "Acme"/"Frontend Engineer"; two Acme rows + no role → `ambiguous` with both; no Acme → `none`; `staleApplied` includes a row 30 days old and excludes 29 days and Interview.
- [ ] **Step 2: Run** `pnpm test tests/unit/rules.test.ts` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `rules.ts`.
- [ ] **Step 4: Run** `pnpm test` — Expected: all pass.
- [ ] **Step 5: Commit** `feat: status direction, matching and ghosting rules`.

### Task 3: `pnpm jobs` CLI

**Files:**

- Create: `src/lib/jobs/cli.ts` (`runJobs(argv: string[], deps?): Promise<{ code: number; out: unknown }>`), `scripts/jobs.ts` (loads `.env.local` like `setup-sheet.ts`, prints `out` as JSON, exits with `code`)
- Modify: `package.json` (`"jobs": "tsx scripts/jobs.ts"`), `.gitignore` (`.state/`)
- Test: `tests/unit/cli.test.ts` (against the mock Sheets server)

**Interfaces** (all output JSON; non-zero `code` only for usage/Sheet errors):

- `list [--status S] [--full]` → jobs without `description`/`answersGiven` unless `--full`.
- `match --company C [--role R] [--url U]` → `matchJob` result (ids, company, role, status).
- `check --url U` → `{ duplicate: false }` or `{ duplicate: true, id, status }`.
- `add --json '<Job fields>' [--source S]` → createJob result.
- `update <id> --json '<patch>' [--source S] [--event E] [--force]` → refuses a backwards status with `{ ok: false, reason: "backwards", from, to }` unless `--force`; `"same"` status is dropped from the patch.
- `event <id> --event E --source S` → addEvent result.
- `ghost [--days 30]` → sets each stale row to Ghosted with event `No reply in 30 days` (source `track-jobs`); returns the ids.
- `state get|set <key> [value]` → reads/writes `.state/jobs.json` (gitignored); `get` of a missing key → `null`.

- [ ] **Step 1: Failing tests**: `check` with `https://www.linkedin.com/jobs/view/111/?trk=x` finds the seeded `/jobs/view/111` row; `update` Interview→Applied returns `backwards` and the Sheet row is unchanged; same with `--force` writes it; `ghost` marks only the stale row; `add` with `--source Gmail` logs Gmail; `state set lastRun 2026-12-08` then `get` returns it (state dir pointed at a temp dir via deps); unknown command → code 2 with usage.
- [ ] **Step 2: Run** `pnpm test tests/unit/cli.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** `cli.ts` with `node:util` `parseArgs`, zod-validate `--json` against Job fields (unknown keys rejected), then `scripts/jobs.ts`.
- [ ] **Step 4: Run** `pnpm test` and, against the real Sheet, `pnpm jobs list` — Expected: tests pass; `list` prints `[]` (or real rows).
- [ ] **Step 5: Commit** `feat: pnpm jobs CLI for the skills`.

### Task 4: Apply rules

**Files:**

- Modify: `src/lib/jobs/rules.ts`, `src/lib/jobs/cli.ts`
- Test: `tests/unit/rules.test.ts`, `tests/unit/cli.test.ts`

**Interfaces:**

- `toMonthlyPhp(amount: number, period: "hour" | "month" | "year", phpPerUnit: number): number` — hour × 160, year ÷ 12.
- `salaryDecision(workType: WorkType | "", monthlyPhp: number | null): { ok: boolean; reason: string }` — null → ok; Full-time (or unknown) < 80,000 → skip; Contract/Part-time < 50,000 → skip.
- `remainingToday(jobs: Job[], today: string, cap = 15): number` — counts Applied by Claude with Applied on = today.
- CLI: `salary --amount N --period P --rate R --work-type W` (omit `--amount` for "not listed") and `cap` → `{ remaining }` using `today()` (Asia/Manila).

- [ ] **Step 1: Failing tests**: US$25/hour at rate 58 → 232,000 → Full-time ok; ₱75,000 Full-time → skip; ₱55,000 Contract → ok; ₱45,000 Part-time → skip; null → ok; two Claude rows today + one yesterday + one by Luis today → `remainingToday` 13.
- [ ] **Step 2: Run** `pnpm test` — Expected: new tests FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `pnpm test` — Expected: pass.
- [ ] **Step 5: Commit** `feat: salary rule and daily cap`.

### Task 5: `/track-jobs` skill

**Files:**

- Create: `.claude/skills/track-jobs/SKILL.md`

Content the skill must carry (frontmatter `name: track-jobs`, a description that triggers on "/track-jobs", "check my job emails", "update my applications"):

1. Check Chrome's Gmail account is luismichaelgoyone@gmail.com (account menu in a new tab on `mail.google.com/mail/u/0`); stop if not.
2. `pnpm jobs state get lastTrackRun`; null → today (first run: no backfill). Gmail search in Chrome: `after:<YYYY/MM/DD> (application OR applied OR interview OR assessment OR offer OR unfortunately OR "next steps" OR recruiter)` plus `from:(linkedin.com OR wellfound.com OR indeed.com OR jobstreet.com)`; skip newsletters and job alerts.
3. Per email: classify (confirmation → Applied, recruiter reply/screen → Screening, assessment or interview invite → Interview, offer → Offer, rejection → Rejected, other → event only); `pnpm jobs match`; `ambiguous` → report, change nothing; `none` + confirmation → `pnpm jobs add` (Applied by Luis, source Gmail, Applied on = email date); `update` with `--event "<short what happened>" --source Gmail`; `backwards` → report, never `--force`.
4. New or matched row with empty description and a URL → open it, save the posting text via `update --json '{"description": …}'` (skip if taken down).
5. `pnpm jobs ghost`.
6. `pnpm jobs state set lastTrackRun <today>`, only after everything above succeeded.
7. Summary: added, moved, events, ghosted, flagged (ambiguous/backwards) with email subjects.

Recurring: `/loop 2h /track-jobs`.

- [ ] **Step 1:** Write the skill.
- [ ] **Step 2: Live check** with Luis watching: run `/track-jobs` once; Expected: account check passes, state set to today, summary printed (likely "nothing new" on the first run), dashboard unchanged or showing real rows.
- [ ] **Step 3: Commit** `feat: /track-jobs skill`.

### Task 6: Profile and `/apply-job` skill

**Files:**

- Create: `.claude/skills/apply-job/profile.example.md` (committed shape), `.claude/skills/apply-job/profile.md` (gitignored, drafted from the resume), `.claude/skills/apply-job/SKILL.md`

`profile.md` sections: contact + links; resume path `../personal-website-v2/public/Luis_Goyone_Resume.pdf`; facts (years per tool, notice period, work authorisation, current location, availability) — anything not in the resume left `TODO` for Luis; aligned roles/stack/seniority; remote-only and international preference; salary numbers and contract rate (`TODO`); blocklist; sample free-text answers (Luis to supply).

The skill must carry:

1. Account check (as track-jobs, plus the job site's own signed-in account).
2. Modes: `/apply-job <url>`; `/apply-job <N>`; bare = 5. `pnpm jobs cap` first; stop at 0; N = min(N, remaining).
3. Search (N mode): LinkedIn, Wellfound, Indeed, JobStreet, remote filters, role keywords from profile; rank international/foreign-currency first; skip blocklisted companies; `pnpm jobs check --url` for each.
4. Per job: read the description; salary → `pnpm jobs salary`. Skipped search results are not added to the Sheet (they appear in the summary); a skipped `<url>` is reported to Luis.
5. Apply: expected salary (Full-time) = ₱140,000/month converted to the form's currency and period; Contract/Part-time rate from profile or `Needs you`. Factual question not answerable from profile/resume → stop this job, `pnpm jobs add` status `Needs you` with the question in Needs you reason; free-text → draft from true facts, run `/humanize`, use the result; new account/CAPTCHA → `Needs you`; never invent.
6. After submit: `pnpm jobs check --url` again (race), then `pnpm jobs add` (Applied by Claude, status Applied, source the site, description, Answers given verbatim Q/A); pause 2–5 minutes before the next.
7. Summary: applied, Needs you (with reasons), skipped (with reasons), cap remaining.

- [ ] **Step 1:** Write the three files; fill `profile.md` from the resume (read the PDF) and list every `TODO` for Luis.
- [ ] **Step 2: Check** `git check-ignore .claude/skills/apply-job/profile.md` — Expected: the path is printed (ignored).
- [ ] **Step 3: Live check** after Luis fills the TODOs: `/apply-job <one url Luis picks>`; Expected: one row Applied by Claude with description and Answers given, or Needs you with a reason.
- [ ] **Step 4: Commit** `feat: /apply-job skill and profile template`; run the full checks, push, open PR.
