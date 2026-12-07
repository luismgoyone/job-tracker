# Job Tracker Dashboard Implementation Plan (Part 1 of 3)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A private dashboard at `https://jobs.luisgoyone.com` that reads and edits Luis's "Job Applications" Google Sheet, behind Google sign-in for one email.

**Architecture:** Next.js 16 App Router app. All data lives in a Google Sheet, read/written server-side through the Sheets REST API with a service account (same pattern as `lead-autopilot/src/lib/sheets.ts`). Auth.js v5 Google sign-in with a one-email allow-list, gated in `src/proxy.ts` and again in every server action (same pattern as `Outpost/src/auth.ts` + `src/proxy.ts`). No database.

**Tech Stack:** Next.js 16.3.x, React 19, TypeScript, Tailwind 4, shadcn/base-ui (as Outpost), next-auth 5.0.0-beta.32, google-auth-library, zod, Vitest, Playwright, pnpm 11, Node 24.

**Spec:** `docs/superpowers/specs/2026-12-06-job-tracker-design.md` (Parts 1–3). `/track-jobs` and `/apply-job` get their own plans after this ships.

## Global Constraints

- Read `node_modules/next/dist/docs/` before writing Next code; Next 16 has breaking changes (e.g. `proxy.ts`, not `middleware.ts`).
- Repo `luismgoyone/job-tracker`, public, default branch `main`, squash-only, required checks `checks` and `e2e`, `enforceAdmins: true`, 0 approvals — via `repo.config.json` + `scripts/sync-repo.sh` copied from ParsePass.
- No job data, personal data, or secrets committed. `.env*` (except `.env.example`) and `profile.md` gitignored.
- Only `luismichaelgoyone@gmail.com` may sign in (env `ALLOWED_EMAIL`). Every page and API route except `/sign-in` and `/api/auth/*` requires that session.
- Env vars: `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `ALLOWED_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`, `GOOGLE_SHEET_ID`, optional `SHEETS_API_URL` (default `https://sheets.googleapis.com/v4/spreadsheets`; tests point it at a mock).
- Statuses, exact strings and order: `Saved, Applied, Screening, Interview, Offer, Rejected, Withdrawn, Ghosted, Needs you`.
- Sources: `LinkedIn, Wellfound, Indeed, JobStreet, Company site, Other`. Work types: `Full-time, Part-time, Contract`. Applied by: `Luis, Claude`.
- Tabs: `Applications` (columns in Task 3 order, `ID` first) and `Timeline` (`Job ID, Date, Event, Source`).
- Vercel scope `luisgoyonees-projects`; domain `jobs.luisgoyone.com` via Cloudflare CNAME `jobs → cname.vercel-dns.com`, DNS only.
- CI: copy `Outpost/.github/workflows/ci.yml`, drop the Postgres service; `checks` = lint, format:check, typecheck, test, build; `e2e` = Playwright against the mock Sheets server.

## Review Focus

1. **Luis hand-edits the Sheet badly** (unknown status like "interviewing", blank cells, extra columns, rows sorted) → page still renders; unknown statuses show in an "Other" column with the raw text; rows matched by `ID`, never position. Tests: Task 3 (`parseRow` tolerance), Task 4 (update after re-sort).
2. **Row moved or deleted in the Sheet between load and save** → `updateJob` re-finds the row by ID at write time; a missing ID returns `{ ok: false, reason: "not-found" }` and the UI says so. Test: Task 4.
3. **Same job pasted twice with different URLs** (`?utm_…`, LinkedIn `/jobs/view/123/?refId=…` vs `/jobs/view/123`) → `canonicalUrl` makes them equal; `createJob` refuses the duplicate and links to the existing row. Tests: Task 3, Task 7.
4. **A long description** (Sheets cell limit 50,000 chars; text with quotes, commas, newlines) → stored verbatim, cut at 49,000 chars with `\n[…truncated]`. Test: Task 3.
5. **Google sign-in with the right email in different case, or an unverified email** → case-insensitive match accepted; `email_verified !== true` refused. Test: Task 2.
6. **Sheets API down or rate-limited (429/5xx)** → error state with "Retry", not an empty board that looks like zero jobs. Test: Task 5.

---

### Task 1: Scaffold repo, tooling, CI, GitHub repo

**Files:**

- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `.prettierrc`, `postcss.config.mjs`, `vitest.config.mts`, `playwright.config.ts`, `.gitignore`, `.env.example`, `AGENTS.md`, `CLAUDE.md` (`@AGENTS.md`), `README.md`, `repo.config.json`, `scripts/sync-repo.sh`, `.github/workflows/ci.yml`, `src/app/layout.tsx`, `src/app/globals.css`
- Test: `tests/unit/smoke.test.ts`

**Interfaces:**

- Produces: scripts `dev, build, start, lint, typecheck, test, test:e2e, format, format:check, sync-repo` (same commands as Outpost's `package.json`); path alias `@/* → src/*`.

- [ ] **Step 1:** `create-next-app` (TypeScript, Tailwind, App Router, `src/`, pnpm) in `/Users/luis/Documents/Projects/job-tracker` (the folder already holds `docs/`). Pin `packageManager: pnpm@11.1.3`, `engines.node: 24.x`. Add prettier + tailwind plugin, vitest, @playwright/test, zod, next-auth@5.0.0-beta.32, google-auth-library, server-only. Init shadcn the way Outpost's `components.json` does.
- [ ] **Step 2:** `repo.config.json`: description "Private dashboard for every job I apply to: one Google Sheet, status board, saved postings, and Claude skills that track and apply for me.", homepage `https://jobs.luisgoyone.com`, topics `nextjs, typescript, google-sheets, next-auth, job-search, dashboard, claude-code, portfolio`, branchProtection as Global Constraints. Copy `scripts/sync-repo.sh` from ParsePass, replacing "ParsePass" in its comments.
- [ ] **Step 3:** `.gitignore` adds `.env*`, `!.env.example`, `.claude/skills/**/profile.md`, `playwright-report`, `test-results`. `.env.example` lists every env var from Global Constraints with empty values.
- [ ] **Step 4:** Write `tests/unit/smoke.test.ts` asserting `1 + 1 === 2` so `pnpm test` has a target; run `pnpm lint && pnpm format:check && pnpm typecheck && pnpm test && pnpm build`. Expected: all pass.
- [ ] **Step 5:** CI workflow per Global Constraints (e2e job runs `pnpm exec playwright install --with-deps chromium && pnpm test:e2e`; it will have no tests until Task 2 — use `--pass-with-no-tests`).
- [ ] **Step 6:** Commit, `gh repo create luismgoyone/job-tracker --public --source . --push`, then `pnpm sync-repo`. Expected: `✓` lines for every setting; CI green on `main`.

### Task 2: Google sign-in, one allowed email

**Files:**

- Create: `src/auth.ts`, `src/proxy.ts`, `src/app/api/auth/[...nextauth]/route.ts`, `src/app/sign-in/page.tsx`, `src/lib/require-owner.ts`
- Test: `tests/unit/auth.test.ts`, `tests/e2e/auth.spec.ts`, `tests/e2e/support/env.ts`, `tests/e2e/support/fixtures.ts`

**Interfaces:**

- Produces: `isAllowedEmail(email: unknown, verified: unknown): boolean`; `auth`, `signIn`, `signOut`, `handlers` from `@/auth`; `requireOwner(): Promise<{ email: string }>` (throws/redirects to `/sign-in` otherwise); e2e fixture `test` with `signedIn` page and `signInAs(email)` helper (mints `authjs.session-token` with `next-auth/jwt` `encode`, as `Outpost/tests/e2e/support/fixtures.ts`).

- [ ] **Step 1: Failing unit tests** in `tests/unit/auth.test.ts` with `ALLOWED_EMAIL=luismichaelgoyone@gmail.com`:
  - `isAllowedEmail("luismichaelgoyone@gmail.com", true)` → `true`
  - `isAllowedEmail("LuisMichaelGoyone@Gmail.com", true)` → `true`
  - `isAllowedEmail("luismichaelgoyone@gmail.com", false)` → `false`
  - `isAllowedEmail("someone@gmail.com", true)` → `false`
  - with `ALLOWED_EMAIL` unset: any input → `false`
- [ ] **Step 2:** `pnpm test tests/unit/auth.test.ts` → FAIL (module missing).
- [ ] **Step 3:** Implement `src/auth.ts` modelled on Outpost's: Google provider, `pages: { signIn: "/sign-in", error: "/sign-in" }`, `callbacks.signIn({ profile }) → isAllowedEmail(profile?.email, profile?.email_verified)`. `src/proxy.ts`: redirect any request without an allowed session to `/sign-in?callbackUrl=…`; matcher excludes `/sign-in`, `/api/auth`, `_next`, static files. `requireOwner()` re-checks `isAllowedEmail` on the session email. Sign-in page: one "Sign in with Google" button; shows "That account isn't allowed." when `?error=AccessDenied`.
- [ ] **Step 4:** `pnpm test` → PASS.
- [ ] **Step 5: E2E** `tests/e2e/auth.spec.ts`: (a) visiting `/` signed out lands on `/sign-in`; (b) a minted session for the allowed email loads `/` (status 200, not `/sign-in`); (c) a minted session for `someone@gmail.com` is redirected to `/sign-in`. Playwright config modelled on Outpost's (app env sets `AUTH_TRUST_HOST=true`, test `AUTH_SECRET`, `ALLOWED_EMAIL`). Run `pnpm test:e2e` → PASS.
- [ ] **Step 6:** Commit `feat: google sign-in limited to one email`.

### Task 3: Job model and Sheet row mapping (pure)

**Files:**

- Create: `src/lib/jobs/model.ts`, `src/lib/jobs/url.ts`
- Test: `tests/unit/model.test.ts`, `tests/unit/url.test.ts`

**Interfaces:**

- Produces:
  - `STATUSES`, `SOURCES`, `WORK_TYPES`, `APPLIED_BY` (readonly tuples, exact strings from Global Constraints) and types `Status`, `Source`, `WorkType`.
  - `type Job = { id; company; role; location; workType; salary; source; url; status: string; needsYouReason; appliedOn; lastUpdate; appliedBy; answersGiven; notes; description }` — all `string`; `status` is `string` so hand-typed values survive; `isKnownStatus(s): s is Status`.
  - `APPLICATION_COLUMNS`: ordered `{ key: keyof Job; header: string }[]` — headers `ID, Company, Role, Location, Work type, Salary (as posted), Source, URL, Status, Needs you reason, Applied on, Last update, Applied by, Answers given, Notes, Description`.
  - `parseApplications(values: string[][]): Job[]` — row 0 is headers; map **by header name**, not position; skip rows with empty ID; missing cells → `""`; trims whitespace.
  - `toRow(job: Job, headers: string[]): string[]` — in the Sheet's actual header order.
  - `type TimelineEvent = { jobId; date; event; source }`; `parseTimeline(values: string[][]): TimelineEvent[]`; `timelineRow(e): string[]`.
  - `newJobId(): string` → `job_` + 8 lowercase base36 chars.
  - `clampCell(text: string): string` → unchanged if ≤ 49,000 chars, else first 49,000 + `"\n[…truncated]"`.
  - `canonicalUrl(raw: string): string` in `url.ts`.

- [ ] **Step 1: Failing tests** (`model.test.ts`):
  - headers in a shuffled order plus an extra `Recruiter` column → `parseApplications` returns correct fields; extra column ignored.
  - row with `Status = "interviewing"` → `job.status === "interviewing"`, `isKnownStatus` false.
  - row with only ID + Company → other fields `""`; row with blank ID skipped.
  - `toRow` round-trips through `parseApplications` for a full job, including a description with `"`, `,`, and `\n`.
  - `clampCell("a".repeat(60000)).length === 49000 + "\n[…truncated]".length`; `clampCell("short") === "short"`.
  - `newJobId()` matches `/^job_[a-z0-9]{8}$/`.
- [ ] **Step 2: Failing tests** (`url.test.ts`) — `canonicalUrl`:
  - `https://www.linkedin.com/jobs/view/4012345678/?refId=abc&trackingId=x` and `https://linkedin.com/jobs/view/4012345678` → both `https://www.linkedin.com/jobs/view/4012345678`
  - LinkedIn search URL `https://www.linkedin.com/jobs/search/?currentJobId=4012345678&keywords=react` → `https://www.linkedin.com/jobs/view/4012345678`
  - any URL: strips `utm_*`, `ref`, `refId`, `trackingId`, `fbclid`, `gclid`, hash, trailing slash; lowercases host; keeps other query params (e.g. Indeed `jk=abc123` kept).
  - invalid string → returned trimmed, unchanged.
- [ ] **Step 3:** `pnpm test` → FAIL.
- [ ] **Step 4:** Implement.
- [ ] **Step 5:** `pnpm test` → PASS. Commit `feat: job model and sheet row mapping`.

### Task 4: Sheets client and jobs repository

**Files:**

- Create: `src/lib/sheets/client.ts`, `src/lib/jobs/repo.ts`, `scripts/setup-sheet.ts`
- Test: `tests/unit/repo.test.ts`, `tests/support/mock-sheets.mts` (shared with e2e)

**Interfaces:**

- Consumes: Task 3 everything.
- Produces:
  - `sheetsFetch<T>(path: string, init?: RequestInit): Promise<T>` — service-account JWT (scope `https://www.googleapis.com/auth/spreadsheets`), base `SHEETS_API_URL`; throws `SheetsError { status: number }` on non-2xx.
  - `listJobs(): Promise<Job[]>`
  - `getJob(id: string): Promise<{ job: Job; timeline: TimelineEvent[] } | null>` (timeline newest first)
  - `createJob(input: Omit<Job, "id" | "lastUpdate">): Promise<{ ok: true; job: Job } | { ok: false; reason: "duplicate"; existingId: string }>` — sets `id`, `lastUpdate` (today, `YYYY-MM-DD`, Asia/Manila), canonicalizes `url`, clamps `description`, appends a `Timeline` row `{ event: "Added", source: "Dashboard" }`.
  - `updateJob(id: string, patch: Partial<Omit<Job, "id">>): Promise<{ ok: true; job: Job } | { ok: false; reason: "not-found" }>` — re-reads the tab, finds the row by ID at write time, writes that one row; bumps `lastUpdate`; if `status` changed, appends Timeline `{ event: "Status → <new>", source: "Dashboard" }`.
  - `mock-sheets.mts`: in-memory HTTP server implementing `values.get`, `values.update`, `values.append` for the two tabs, plus `POST /__reset` (seed body) and `POST /__fail` (`{ status: 429 }` makes the next call fail). Accepts any bearer token; the client skips JWT signing when `SHEETS_API_URL` is not Google's.
  - `pnpm setup-sheet`: creates `Applications` and `Timeline` tabs with headers if missing; never touches existing rows. Idempotent.

- [ ] **Step 1: Failing tests** (`repo.test.ts`, mock server started in `beforeAll`):
  - `createJob` then `listJobs` → one job with `/^job_/` id and canonical URL; Timeline has an `Added` row.
  - `createJob` again with the same posting under a `?utm_source=x` URL → `{ ok: false, reason: "duplicate", existingId }`.
  - seed 3 rows, reorder them in the mock (simulate hand sort), `updateJob(secondId, { status: "Interview" })` → the right row changed, others untouched; Timeline gains `Status → Interview`.
  - `updateJob("job_missing0", …)` → `{ ok: false, reason: "not-found" }`.
  - `updateJob(id, { notes: "x" })` → no Timeline row added.
  - mock `__fail` 429 → `listJobs` rejects with `SheetsError` `status === 429`.
- [ ] **Step 2:** `pnpm test tests/unit/repo.test.ts` → FAIL.
- [ ] **Step 3:** Implement client, repo, setup script.
- [ ] **Step 4:** `pnpm test` → PASS. Commit `feat: sheets-backed jobs repository`.

### Task 5: Board page with status counts and status change

**Files:**

- Create: `src/app/page.tsx`, `src/app/error.tsx`, `src/lib/jobs/actions.ts`, `src/components/board.tsx`, `src/components/job-card.tsx`, `src/components/status-select.tsx`, `src/components/app-shell.tsx` (nav: Board · Table · Add job · Sign out)
- Test: `tests/e2e/board.spec.ts`

**Interfaces:**

- Consumes: `listJobs`, `updateJob`, `requireOwner`, `STATUSES`, `isKnownStatus`.
- Produces: server action `setStatus(id: string, status: Status): Promise<{ ok: boolean; reason?: string }>` (calls `requireOwner` first, then `updateJob`, then `revalidatePath("/")`); `<JobCard job>` (company · role, source, applied on, links to `/jobs/[id]`); `<StatusSelect id status>` used by Tasks 5 and 6.

- [ ] **Step 1: Failing e2e** (signed in, mock seeded with 1 Applied, 2 Screening, 1 `"interviewing"`):
  - count chips read `Applied 1`, `Screening 2`, … one chip per status in `STATUSES` order, plus `Other 1`.
  - board has a column per status in order, plus an `Other` column holding the `"interviewing"` card showing that raw text.
  - change one Applied card's status to `Interview` via `StatusSelect` → card appears under Interview after reload, and the mock Sheet row has `Status = Interview`.
  - mock set to fail 429 → page shows "Couldn't load your Sheet" and a Retry button; no "0" counts rendered.
  - empty Sheet → "No jobs yet" with an "Add job" link.
  - change a row's Status directly in the mock (simulating a hand edit in the Sheet), then fire a window `focus` event → the card moves without a manual reload (spec: re-read on load and on focus; implement with a small client `RefreshOnFocus` that calls `router.refresh()`).
- [ ] **Step 2:** `pnpm test:e2e tests/e2e/board.spec.ts` → FAIL.
- [ ] **Step 3:** Implement. Server component reads `listJobs()`; status change via `StatusSelect` (no drag-and-drop in v1). Visual style follows Outpost (dense, dark/light).
- [ ] **Step 4:** e2e → PASS. Commit `feat: status board`.

### Task 6: Table view with filters and search

**Files:**

- Create: `src/app/table/page.tsx`, `src/components/job-table.tsx`, `src/lib/jobs/filter.ts`
- Test: `tests/unit/filter.test.ts`, `tests/e2e/table.spec.ts`

**Interfaces:**

- Produces: `type JobFilter = { status?: string; source?: string; workType?: string; q?: string }`; `filterJobs(jobs: Job[], f: JobFilter): Job[]` — exact match on the three fields; `q` case-insensitive substring over company, role, location, notes; result sorted by `lastUpdate` desc. Filters live in the URL search params.

- [ ] **Step 1: Failing unit tests**: each filter alone; combined `source=LinkedIn&status=Applied`; `q="acme"` matches `"ACME Corp"`; sort order by `lastUpdate`.
- [ ] **Step 2: Failing e2e**: `/table?source=Wellfound` shows only Wellfound rows; typing in search narrows rows and updates the URL; columns Company, Role, Source, Work type, Salary, Status (`StatusSelect`), Applied on, Last update.
- [ ] **Step 3:** Run → FAIL. **Step 4:** Implement. **Step 5:** Run → PASS. Commit `feat: table view with filters`.

### Task 7: Job detail, editing, and manual add

**Files:**

- Create: `src/app/jobs/[id]/page.tsx`, `src/app/jobs/new/page.tsx`, `src/components/job-form.tsx`
- Modify: `src/lib/jobs/actions.ts` (add actions)
- Test: `tests/e2e/job.spec.ts`

**Interfaces:**

- Consumes: `getJob`, `createJob`, `updateJob`, `canonicalUrl`.
- Produces: server actions `saveJob(id: string, patch: Partial<Omit<Job,"id">>)` and `addJob(form: FormData)` → redirects to `/jobs/<newId>`, or returns `{ error: "duplicate", existingId }`. Both call `requireOwner` first and validate with zod (`url` must be http(s); `company` and `role` required; enums from Task 3).

- [ ] **Step 1: Failing e2e**:
  - `/jobs/<id>` shows company, role, source, salary, work type, link "Open original posting" (`target=_blank`, `rel=noopener`), full description with line breaks preserved, Answers given, Notes, and the timeline newest first.
  - edit Notes + Status, save → values persist after reload; timeline shows `Status → Offer`.
  - `/jobs/job_missing0` → 404 page "This job isn't in your Sheet anymore."
  - `/jobs/new`: fill URL, company, role, source, work type, paste description, Save → lands on the new job's page; Applied by = `Luis`, status defaults to `Applied`, applied on = today.
  - add the same posting again with `?utm_source=x` → form shows "You already have this job" with a link to the existing one; no new row in the mock.
  - a description of 60,000 chars saves and shows the `[…truncated]` marker.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. Commit `feat: job detail, editing and manual add`.

### Task 8: Real Sheet, Google credentials, deploy, custom domain

Mostly account setup; done in the terminal (`gh`, `vercel`, `gcloud` if installed) or Luis's Chrome signed in as luismichaelgoyone@gmail.com. Never print secrets; pipe them straight into `vercel env add`.

**Files:**

- Modify: `README.md` (setup section listing these steps without values)

- [ ] **Step 1: Sheet.** Create Google Sheet "Job Applications" in luismichaelgoyone@gmail.com's Drive (Google Sheets connector or Chrome). Record its ID.
- [ ] **Step 2: Service account.** In a Google Cloud project owned by that account (create `job-tracker` if none): enable Sheets API, create service account `job-tracker-sheets`, create a JSON key into `/private/tmp/claude-501/` (deleted after Step 5). Share the Sheet with the service account email as Editor.
- [ ] **Step 3: OAuth client.** Same project: OAuth consent screen (External, Testing mode, test user luismichaelgoyone@gmail.com — Testing mode is enough for one user), Web client with redirect URIs `https://jobs.luisgoyone.com/api/auth/callback/google` and `http://localhost:3000/api/auth/callback/google`.
- [ ] **Step 4:** Local `.env.local` with all vars; `pnpm setup-sheet` → tabs `Applications` and `Timeline` exist with exact headers. `pnpm dev`, sign in with Google → board shows "No jobs yet". Add one test job; confirm it appears in the Sheet; delete it by hand in the Sheet; reload → gone.
- [ ] **Step 5: Vercel.** `vercel link --scope luisgoyonees-projects` (new project `job-tracker`, connected to the GitHub repo), `vercel env add` each var for Production and Preview (`AUTH_SECRET` from `openssl rand -base64 32`). Delete the local JSON key file. `vercel deploy --prod --scope luisgoyonees-projects`.
- [ ] **Step 6: Domain.** `vercel domains add jobs.luisgoyone.com` on the project; in Cloudflare (Chrome, dashboard for luisgoyone.com) add `CNAME jobs → cname.vercel-dns.com`, proxy off. Verify: `dig +short jobs.luisgoyone.com CNAME` → `cname.vercel-dns.com.`; Vercel shows the domain Valid with a certificate.
- [ ] **Step 7: Live check.** In a private window `https://jobs.luisgoyone.com` → `/sign-in`. Sign in as luismichaelgoyone@gmail.com → board. Sign in with any other Google account → "That account isn't allowed." `curl -sI https://jobs.luisgoyone.com/table` and `/jobs/new` signed out → 307 to `/sign-in`, never data.
- [ ] **Step 8:** Update README setup section, set `homepage` already in `repo.config.json`, commit `docs: setup and deploy steps`, PR → CI green → squash-merge.
