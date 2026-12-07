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
