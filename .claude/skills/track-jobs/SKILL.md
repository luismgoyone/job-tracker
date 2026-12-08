---
name: track-jobs
description: Update Luis's job applications Sheet from his Gmail. Use when Luis says /track-jobs, "check my job emails", "update my applications", or runs it on a loop (`/loop 2h /track-jobs`). Reads Gmail in Chrome (signed in as luismichaelgoyone@gmail.com), moves each application to its new stage, logs a timeline event, saves missing posting text, marks 30-day-quiet applications Ghosted, and prints a short summary. Run from the job-tracker repo.
---

# /track-jobs — keep the Sheet in step with Gmail

The Sheet "Job Applications" is the source of truth; the dashboard at https://jobs.luisgoyone.com shows it. You change it **only** through `pnpm -s jobs <command>` run from this repo (it prints JSON). Never use the Google Sheets connector, and never edit the Sheet in the browser.

Run every `pnpm -s jobs` command from the repo root (`/Users/luis/Documents/Projects/job-tracker`).

## 1. Account check — stop if it fails

Open a new Chrome tab at `https://mail.google.com/mail/u/0/#inbox` and read the signed-in account (account button, top right). It must be **luismichaelgoyone@gmail.com**. If it isn't, or Gmail asks to sign in, stop and tell Luis. Don't sign in for him.

## 2. Which emails

`pnpm -s jobs state get lastTrackRun` → a date `YYYY-MM-DD`, or `null`.

- `null` (first run): `D` = **today**. No backfill of older applications.
- Otherwise `D` = **the day before** that date. Gmail reads `after:` dates in US Pacific time, so starting a day early makes sure nothing between runs is missed. Re-reading is harmless because of the handled-email check below.

Search in Gmail's search box, with `D` as `YYYY/MM/DD`:

```
after:D (application OR applied OR "applying" OR interview OR assessment OR "coding challenge" OR offer OR unfortunately OR "not moving forward" OR "next steps" OR recruiter)
```

Skip job alerts, "jobs you may like", newsletters, and Luis's own sent mail. If the results run to several pages, go through all of them.

**Work through the emails oldest first** (Gmail lists newest first, so start from the bottom of the last page). A same-day confirmation and rejection must land in that order.

**Handled-email check.** Each email gets a key: `msg:<thread id from the URL after #search/…/ or #inbox/>:<the email's sent time as shown, e.g. 2026-12-08T09:14>`. Before acting on an email, `pnpm -s jobs state get <key>`; anything but `null` → already handled, skip it. After acting on it (including "Needs a look"), `pnpm -s jobs state set <key> 1`.

## 3. Each email

Open it and decide what happened:

| Email says                                             | New status | Event text example          |
| ------------------------------------------------------ | ---------- | --------------------------- |
| Application received / submitted / thanks for applying | Applied    | `Application confirmed`     |
| Recruiter reply, intro call, screening call            | Screening  | `Recruiter reached out`     |
| Take-home, assessment, coding test, interview invite   | Interview  | `Interview invite (Dec 12)` |
| Offer                                                  | Offer      | `Offer received`            |
| Rejection, "not moving forward", position filled       | Rejected   | `Rejected`                  |
| Anything else about an application (reschedule, etc.)  | (none)     | short description           |

Then find the row:

```
pnpm -s jobs match --company "<company>" [--role "<role as written>"] [--url "<posting link if the email has one>"]
```

- `{ "match": … }` → update it (below).
- `{ "ambiguous": [...] }` → change nothing; list it under **Needs a look** with the email subject and the candidate rows.
- `{ "none": true }` → before adding anything, `pnpm -s jobs list` and look for an open row whose company is the same or nearly the same ("Acme" vs "Acme Technologies"). If there is one, change nothing and put it under **Needs a look** ("confirmation for Acme Technologies — Backend Engineer; Sheet has Acme — Frontend Engineer"). Never fall back to a company-only match: a different role is a different job.
- `{ "none": true }`, no similar company, and the email is a **confirmation** → add the job:
  ```
  pnpm -s jobs add --source Gmail --json '{"company":"…","role":"…","status":"Applied","appliedBy":"Luis","appliedOn":"<email date YYYY-MM-DD>","source":"<LinkedIn|Wellfound|Indeed|JobStreet|Company site|Other>","url":"<link if any>"}'
  ```
- `{ "none": true }` otherwise (Interview/Offer/Rejection/other for a job not in the Sheet) → **Needs a look**; don't add it.

**Updating a matched row:**

- New status (also when the row is already at that status: the event is still logged):
  ```
  pnpm -s jobs update <id> --source Gmail --event "<event text>" --json '{"status":"<new status>"}'
  ```
  If it returns `"reason": "backwards"`, **do not retry with `--force`**. Put it under **Needs a look** ("Interview → Applied from '<subject>'").
- No status change: `pnpm -s jobs event <id> --source Gmail --event "<event text>"`.

JSON passed in `--json` must be valid: escape quotes in company names and keep it on one line.

## 4. Save the posting text

For every row you added or matched whose description is empty (`pnpm -s jobs list --full` shows it) and that has a URL: open the URL in Chrome, copy the posting's main text (title, company, location, pay, description, requirements — not the site's navigation or "similar jobs"), and save it:

```
pnpm -s jobs update <id> --source track-jobs --json '{"description":"<text>"}'
```

If the posting is gone or needs a login you don't have, skip it silently.

## 5. Ghosting

```
pnpm -s jobs ghost
```

Marks Applied/Screening rows with no update for 30 days as Ghosted. A later email reverses it through step 3 (Ghosted → anything is allowed).

## 6. Remember the run

Only after all of the above succeeded:

```
pnpm -s jobs state set lastTrackRun <today YYYY-MM-DD, Asia/Manila>
```

If anything failed partway, don't set it; the next run re-reads the same emails, and the "already logged" check keeps that harmless.

## 7. Summary

Keep it short:

```
Tracked Gmail since <date>.
Added: Acme — Frontend Engineer (Applied)
Moved: Beta Labs — Screening → Interview (Interview invite, Dec 12)
Events: Gamma — Recruiter rescheduled call
Ghosted: Old Co — Dev
Needs a look: "Your application to Beta" — two Beta Labs rows, no role in the email
```

Nothing new → `Nothing new since <date>.`

## Rules

- Never move a row backwards; never use `--force` in this skill.
- Never guess which row an email belongs to.
- Close the tabs you opened when done.
- If a `pnpm -s jobs` command exits non-zero, stop and show Luis the error.
