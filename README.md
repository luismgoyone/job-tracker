# Job Tracker

Private dashboard for every job I apply to. One Google Sheet holds the data (editable by hand); this app shows it as a status board and table, keeps the full text of each posting, and lets me edit everything. Claude Code skills (`/track-jobs`, `/apply-job`) keep the Sheet up to date from Gmail and apply to aligned jobs.

Live at https://jobs.luisgoyone.com (sign-in limited to one Google account).

## Stack

Next.js 16 · TypeScript · Tailwind · Auth.js (Google) · Google Sheets API (service account) · Vitest · Playwright

## Develop

```bash
pnpm install
cp .env.example .env.local   # fill in values
pnpm dev
```

Checks: `pnpm lint && pnpm format:check && pnpm typecheck && pnpm test && pnpm build`, plus `pnpm test:e2e`.

## Setup (one time)

Everything lives in personal accounts (Google Cloud project `luis-job-tracker`, Vercel scope `luisgoyonees-projects`, Cloudflare `luisgoyone.com`).

1. **Sheet:** create a Google Sheet, share it with the service account as Editor, put its ID in `GOOGLE_SHEET_ID`, then run `pnpm setup-sheet` to create the `Applications` and `Timeline` tabs with headers.
2. **Service account:** in the Cloud project, enable the Google Sheets API, create a service account and one JSON key. Put its `client_email` and `private_key` in `GOOGLE_SERVICE_ACCOUNT_EMAIL` and `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`, then delete the key file.
3. **Google sign-in:** Google Auth Platform → External app in Testing, the allowed account as its only test user, and a Web client with redirect URIs `https://jobs.luisgoyone.com/api/auth/callback/google` and `http://localhost:3000/api/auth/callback/google`. Client ID and secret go in `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET`.
4. **Session and access:** `AUTH_SECRET` from `npx auth secret`; `ALLOWED_EMAIL` is the one Google account that may sign in.
5. **Hosting:** Vercel project `job-tracker` (connected to this repo, env vars in Production), domain `jobs.luisgoyone.com`, and a Cloudflare `CNAME jobs` to the target `vercel domains verify jobs.luisgoyone.com` prints, proxy off (DNS only).
