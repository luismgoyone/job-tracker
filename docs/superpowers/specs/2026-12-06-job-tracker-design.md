# Job Tracker — Design

Date: 2026-12-06 · Owner: Luis Goyone · Status: draft for approval (builder check done)

## Intent

Luis is job hunting across LinkedIn, Wellfound, Indeed, JobStreet and others. He wants one place that lists every job he has applied to, lets him open each posting (even after the site takes it down), and shows where each hiring process stands — without keeping it up to date by hand. He also wants Claude to find and apply to aligned jobs for him.

Success: every application he makes (or Claude makes) shows up with its current stage, and stage changes from email land automatically; he can still edit anything by hand.

## Goals

1. A Google Sheet "Job Applications" (in luismichaelgoyone@gmail.com's Drive) is the single source of truth, editable by hand.
2. A private dashboard at `jobs.luisgoyone.com` that reads and edits that Sheet.
3. A `/track-jobs` Claude Code skill that updates the Sheet from Gmail.
4. A `/apply-job` Claude Code skill that applies to a given link, or finds and applies to N aligned jobs, unattended.

## Non-goals

- No 24/7 background service. Tracking/applying only run while Claude Code + Chrome are open on Luis's Mac.
- No scraping of job sites' "my applications" pages via API, no Gmail API/connector.
- No multi-user support.

## Anti-goals (failure even if it "works")

- Anyone other than Luis can see the dashboard or the data.
- `/apply-job` submits an application containing an invented or guessed answer.
- Luis's LinkedIn (or other) account gets restricted because of bot-like volume.
- Duplicate applications to the same posting.

## Constraints

- Chrome must be signed in as **luismichaelgoyone@gmail.com** (Google and job sites). Skills check this first and stop if not.
- Job sites block automated scraping/APIs; everything goes through Luis's real logged-in Chrome via Claude in Chrome.
- Claude's cloud scheduled tasks can't reach local Chrome; recurring runs use `/loop` locally.
- Repo must match Luis's other repos (ParsePass, Outpost).

## Approaches (decided)

- **A. Sheet as data + separate dashboard (chosen).** Hand-editable data, nicer reading/editing UI.
- B. Sheet is the dashboard — no code, but poor for reading long postings.
- C. Built-in database — rejected: harder to edit by hand.

Hosting: Luis chose his own repo + Vercel + Cloudflare subdomain over a Claude-hosted page.
Automation: skills, not agents — one browser and one account, so parallel agents would only contend for Chrome.

## Part 1 — Repo, hosting, login

- Public GitHub repo `luismgoyone/job-tracker`. No job data in the repo.
- Next.js 16 + TypeScript + Tailwind, pnpm (same stack as Outpost). Read `node_modules/next/dist/docs/` before writing code (Next 16 has breaking changes).
- Copy from ParsePass/Outpost: `repo.config.json` (description, homepage `https://jobs.luisgoyone.com`, topics), `scripts/sync-repo.sh`, `.github/workflows/ci.yml` with required `checks` (lint, format:check, typecheck, test, build) and `e2e` (Playwright) jobs, squash-only, protected `main`, AGENTS.md/CLAUDE.md.
- Vercel personal scope `luisgoyonees-projects`. Custom domain `jobs.luisgoyone.com`: add to the Vercel project, then a Cloudflare CNAME `jobs → cname.vercel-dns.com` (DNS only / grey cloud), like `shop.` and `paperweight.`.
- **Login:** Auth.js (`next-auth` v5, as Outpost uses) with Google provider. Allow-list exactly one email, `luismichaelgoyone@gmail.com`; any other account is refused. All pages and API routes require a session. Env: `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `ALLOWED_EMAIL`.
- **Sheet access:** Google service account (pattern: `lead-autopilot/src/lib/sheets.ts`, `google-auth-library` JWT + Sheets REST). Sheet shared with the service account as Editor. Env: `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`, `GOOGLE_SHEET_ID`.
- E2E in CI runs against a fake Sheet adapter and a test session (no real Google calls).

## Part 2 — The Sheet

Tab `Applications`, one row per job, `ID` first so rows can be found:

| Column                             | Notes                                                                                        |
| ---------------------------------- | -------------------------------------------------------------------------------------------- |
| ID                                 | stable, generated (e.g. `job_<short-uuid>`)                                                  |
| Company, Role, Location, Work type | Work type: Full-time / Part-time / Contract                                                  |
| Salary (as posted)                 | raw text                                                                                     |
| Source                             | LinkedIn / Wellfound / Indeed / JobStreet / Company site / Other                             |
| URL                                | canonical posting URL; used for de-duplication                                               |
| Status                             | Saved · Applied · Screening · Interview · Offer · Rejected · Withdrawn · Ghosted · Needs you |
| Needs you reason                   | why `/apply-job` skipped it                                                                  |
| Applied on, Last update            | dates                                                                                        |
| Applied by                         | Luis / Claude                                                                                |
| Answers given                      | what `/apply-job` filled in                                                                  |
| Notes                              | free text                                                                                    |
| Description                        | full saved posting text                                                                      |

Tab `Timeline`: `Job ID, Date, Event, Source` (e.g. "Interview invite — Gmail"). Tab `Profile` is not used; the profile lives in the repo (Part 5).

## Part 3 — Dashboard

```
[Applied 24] [Screening 6] [Interview 3] [Offer 1] [Rejected 9] [Needs you 2]
┌Applied──────┐┌Screening────┐┌Interview────┐
│ Acme · SWE  ││ Foo · FE Dev││ Bar · Eng II│   click → detail: full posting,
│ LinkedIn    ││ Wellfound   ││ JobStreet   │   timeline, notes, answers given;
└─────────────┘└─────────────┘└─────────────┘   edit status/notes inline
```

- Board by status (drag or dropdown to change status), plus a table view with filters (source, status, work type) and search.
- Detail view: full saved description, link to original, timeline, notes, answers given. Edits write back to the Sheet; dashboard re-reads on load and on focus. Hand edits in the Sheet show on next load.
- Add a job manually (paste URL + fields, with a box to paste the description; the server can't fetch job sites). _(Claude's call.)_
- Visual design and exact layout are left to the builder (follow Luis's other dashboards, e.g. Outpost).

## Part 4 — `/track-jobs` skill

Lives in `.claude/skills/track-jobs/SKILL.md` in the repo.

1. Confirm Chrome is signed into Gmail as luismichaelgoyone@gmail.com; stop otherwise.
2. Search Gmail for job emails since the last run (first run starts from the day it's first run — no backfill of past applications) (stored in Sheet or a local state file — builder's call): application confirmations, recruiter replies, assessments, interview invites, offers, rejections.
3. Match each to a row (by company + role, then URL); create a row if it's a confirmation for an unknown job.
4. Update Status / Last update and append a Timeline event. Never move a row backwards (e.g. Interview → Applied) from an ambiguous email; flag it in the summary instead.
5. When it creates or matches a row with no saved description, open the posting URL in Chrome and save the text (if still up). _(Claude's call.)_
6. Rows with no update for 30 days after Applied are set to `Ghosted` (reversible by any later email). _(Claude's call.)_
7. Print a short summary of what changed.
   Recurring: `/loop 2h /track-jobs`.

## Part 5 — `/apply-job` skill

Lives in `.claude/skills/apply-job/SKILL.md`. Luis's facts and standard answers live in `profile.md`, which is **gitignored** (the repo is public); a committed `profile.example.md` shows the shape. _(Claude's call.)_ Resume: `personal-website-v2/public/Luis_Goyone_Resume.pdf` (path in profile).

Modes:

- `/apply-job <url>` — apply to that posting.
- `/apply-job <N>` — search LinkedIn, Wellfound, Indeed, JobStreet for N aligned jobs and apply to each. `/apply-job` alone = 5.

Submits **without asking** (Luis's explicit choice). Every application is logged with the saved description and answers given.

**Aligned means** (in `profile.md`, editable):

- Roles: Software Engineer, Frontend, Full-stack, AI engineering; React / TypeScript / Next.js / Go. Mid to senior.
- Remote only (no hybrid/onsite — Claude's call, Luis didn't ask for them), Luis based in the Philippines. **Prefer international companies** hiring remotely (APAC or worldwide) that pay in USD or other foreign currency; rank them first when picking N jobs. PH-local remote roles still qualify if they meet the salary rule.
- Salary thresholds are PHP per month (confirmed). Foreign-currency or hourly pay is converted at the day's rate (hourly × 160 h/month) before applying them: Full-time below ₱80k → skip. Contract/part-time ₱50k+ → OK. Full-time target ₱140k. Postings with no salary listed are not skipped.
- Expected-salary answers: full-time ₱140,000/month, stated in the form's currency and period (converted at the day's rate). Contract/part-time → `Needs you` unless the profile has a rate.
- Skip already-applied URLs (Sheet de-dup) and companies on the profile's blocklist.

Guardrails:

- **Factual questions** (numbers, dates, yes/no, legal/eligibility, years with a tool, notice period, links) must come from `profile.md` or the resume. Never guess these → `Needs you` with the question in "Needs you reason".
- **Free-text questions** (why this company, cover letter, describe a project, tell us about yourself, etc.) are written by Claude, using only true facts from the resume/`profile.md` plus Luis's sample answers in `profile.md` as a guide, then run through the `/humanize` skill in Luis's voice before submitting. Every question and answer is logged verbatim in "Answers given".
- Sites requiring a new account or CAPTCHA (e.g. Workday) → `Needs you`.
- Human pace between applications; hard cap 25 submissions per day across runs (raised from 15, Luis, 2026-12-08).
- Stop if not signed in as the expected account.

## Build order

1. Repo, login, Sheet, dashboard, deploy to `jobs.luisgoyone.com`.
2. `/track-jobs`.
3. `/apply-job` (+ `profile.md`).

## Left to the builder

Visual design, component structure, ID format, where `/track-jobs` stores its last-run time, test strategy details, exact Gmail search queries.
