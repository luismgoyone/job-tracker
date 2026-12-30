---
name: apply-job
description: Apply to jobs for Luis through his signed-in Chrome, unattended, and log every application to his job Sheet. Use when Luis says /apply-job, "/apply-job <url>" (apply to that posting), "/apply-job <N>" (find and apply to N aligned jobs; bare /apply-job = 5), or "apply to some jobs for me". Answers factual questions only from profile.md and the resume, writes free-text answers from true facts and runs them through /humanize, marks anything it can't answer as "Needs you", and never exceeds 25 submissions a day. Run from the job-tracker repo.
---

# /apply-job — apply for Luis, log everything

Luis chose: **submit without asking**. That makes the guardrails below the whole safety net. Follow them exactly.

Everything about Luis comes from two places, read both at the start:

- `.claude/skills/apply-job/profile.md` (gitignored; if it's missing, stop and tell Luis to copy `profile.example.md`)
- the resume PDF named in the profile

The Sheet changes **only** through `pnpm -s jobs <command>` from the repo root (prints JSON). Never the Google Sheets connector, never the Sheet in the browser.

## 1. Before anything

1. **Account check.** In a new Chrome tab open `https://mail.google.com/mail/u/0/` and confirm the account is **luismichaelgoyone@gmail.com**. Then on each job site you use, confirm you're signed in as Luis (his name/photo in the site's account menu). Not signed in → don't sign in for him; skip that site and say so. If no site is usable, stop.
2. **Cap.** `pnpm -s jobs cap` → `remaining`. If 0, stop: "Daily cap of 25 reached." The run applies to at most `remaining` jobs.
3. **Mode.**
   - `/apply-job <url>` → one job, that URL.
   - `/apply-job <N>` → find N jobs (N = min(N, remaining)).
   - `/apply-job` alone → N = 5.

## 2. Finding jobs (N mode)

Search LinkedIn, Wellfound, Indeed, JobStreet, Employment Hero and OnlineJobs.ph with the profile's roles and stack, starting with the focus searches below, **remote** filter on, newest first. Prefer postings with an on-site apply flow (LinkedIn Easy Apply, Indeed apply, Wellfound apply) over external ATS links.

**Employment Hero** (trial, Luis, 2026-12-17): its keyword search misses Philippines jobs, so open `https://employmenthero.com/jobs/search/?query=&country_code=PH&page=1` and read the titles on every page (about 6). Only take jobs located in the Philippines: the "remote" ones elsewhere are usually Australia or New Zealand only. Employment Hero's own hiring service (HeroForce) posts for clients, so the agency rule below skips it. Applying needs Luis to be signed in at `jobs.employmenthero.com`. Log these with source `Other`.

**OnlineJobs.ph** (trial, Luis, 2026-12-30): Philippine-only remote board where foreign small businesses hire directly. Search `https://www.onlinejobs.ph/jobseekers/jobsearch?jobkeyword=<term>` (focus terms first; results are newest first, about 30 a page), and open each posting at `/jobseekers/job/<slug>-<id>`. Postings get deleted fast ("Job No Longer Posted"), so apply the same day.

- The card shows type of work, wage and hours. Many are hourly or VA roles below the floors: run `salary` with the posted figure (`--period hour` for hourly); "N/A" or "Negotiable" → no pay posted. Figures without a currency symbol: a number of 10,000 or more is PHP/month, under 10,000 is USD/month.
- Skip "Gig" listings, unpaid trial tasks, and postings that require time-tracking or screenshot software you'd have to install on Luis's Mac (Hubstaff, Time Doctor and the like): list them under Skipped.
- Agencies post here too ("our client", "we're hiring for a US client", VA staffing firms): the agency rule applies.
- Applying needs Luis signed in at onlinejobs.ph (his name shows in the Account menu). "APPLY FOR THIS JOB" opens a second page to write the application (subject and message to the employer). Read that page before filling it: the message is the cover note, so draft it like step 3's free text; the subject is "Application: <job title>". If the page asks to pay for a plan or to buy credits, stop: log it Needs you ("OnlineJobs wants a paid plan to apply") and don't pay.
- Many postings end with a test instruction ("put the word 'pineapple' in your subject", "answer these 3 questions"). Follow it exactly when the answer comes from the profile; if it asks something the profile doesn't answer, it's Needs you.
- Log these with source `Other` and the `/jobseekers/job/…` URL.

**Company watchlist first** (Luis, 2026-12-27). Read `.claude/skills/apply-job/companies.md` (gitignored; skip this step if it's missing) and check those companies before the job boards:

- `greenhouse` / `ashby` / `lever` / `smartrecruiters` lines: read the open API with curl (`https://boards-api.greenhouse.io/v1/boards/<id>/jobs?content=true`, `https://api.ashbyhq.com/posting-api/job-board/<id>`, `https://api.lever.co/v0/postings/<id>?mode=json`, `https://api.smartrecruiters.com/v1/companies/<id>/postings?country=sg` and `country=ph`). Keep engineering roles in the profile's roles, located in the Philippines, Singapore or remote. The **posting url** is the job's own page on that board (Greenhouse `absolute_url`, Ashby `jobUrl`, Lever `hostedUrl`, SmartRecruiters `https://jobs.smartrecruiters.com/<id>/<posting id>`). Apply in Chrome; these forms need no login.
- `site` lines: open the careers URL in Chrome and search it. If applying needs an account or sign-in, don't start the application: list the role under **Apply yourself** in the summary with its link (not in the Sheet). If the line says the board is unknown and you find it, tell Luis so he can update the line.
- For watchlist companies the **remote rule is replaced**: hybrid and onsite roles in the Philippines or Singapore are fine. Respect each line's **Level** (`mid` = skip Senior/Staff unless the posting asks for 5 years or fewer). Every other check below still applies. Log these with source `Company site`.
- Watchlist roles that pass rank above everything from the job boards.

For each candidate, before spending time on it:

- Must be **remote** (not hybrid, not onsite), except at watchlist companies (above), and mid/senior in one of the profile's roles.
- Company not on the blocklist (compare loosely: "Acme Inc." = "Acme"). Recruitment agencies, staffing firms and talent marketplaces that post on behalf of a client ("recruiting on behalf of a client", "we place you with") count as blocklisted: apply only to the company that will employ Luis directly.
- **No third-party logins** (Luis, 2026-12-17). Skip if applying needs an account or sign-in anywhere other than LinkedIn, Wellfound, Indeed, JobStreet, Employment Hero or OnlineJobs.ph, including "Apply with LinkedIn" or Google sign-in on the company's own site. Skip on the link alone, without opening the form: Workday (`myworkdayjobs.com`), UKG/UltiPro (`ultipro.com`, `ukg.net`), Taleo (`taleo.net`), iCIMS (`icims.com`). Leaving the job board is fine when the form needs no login (Ashby, Greenhouse and the like).
- `pnpm -s jobs check --url "<posting url>" --company "<company>" --role "<role>"` → `duplicate: true` means this job (or the same company and role from another board) is already in the Sheet: skip. The **posting url** is the job board's page you found it on (the URL in the address bar of the posting, not an ATS page it redirects to); use that same URL everywhere below.
- Pay (if posted): `pnpm -s jobs salary [--min-amount <low>] --amount <top> --period hour|month|year --rate <PHP per unit> --usd-rate <PHP per USD> --work-type "Full-time|Part-time|Contract"`. A range → `--min-amount` is its low end and `--amount` its top (the rule judges the top); one figure → `--amount` only; a ceiling ("up to ₱350k", "max $5k") → `--amount <figure> --up-to`, so the ask isn't the ceiling itself. PHP pay → `--rate 1`. Get the day's rates with a quick web search ("USD to PHP today", plus the posting's currency if it isn't USD) once per run and reuse them. Always pass `--usd-rate`: full-time pay is judged in US dollars. No pay posted → `pnpm -s jobs salary --usd-rate <PHP per USD> --work-type <type>` (always ok). `ok: false` → skip. **Equity only** (shares instead of cash salary, e.g. "equity-only", "no salary") → skip without running the command; salary plus equity is judged on the cash part as usual. Keep the result: its `ask` / `askMonthlyPhp` is the pay to ask for (step 3).

**Focus** (Luis, 2026-12-28): every positive reply so far came from AI or agentic roles and none from generic full-stack ones. Search these first: "AI engineer", "agentic", "AI product engineer", "LLM", "AI automation", then mobile: "React Native", "mobile engineer", "iOS" / "Android" (native SwiftUI or Jetpack Compose).

Rank what's left in tiers, and inside each tier put international companies paying in USD or another foreign currency first:

1. **AI / agentic**: the role builds with LLMs or agents (AI engineer, agentic or AI product engineer, AI automation), or the posting asks for daily AI-agent coding (Claude Code, Cursor agents and the like) as a core part of the job.
2. **Mobile**: React Native, or native iOS/Android in Swift/SwiftUI or Kotlin/Jetpack Compose.
3. **Everything else** (generic full-stack, frontend, software engineer): filler only, taken when tiers 1–2 don't reach N. Within this tier skip postings whose must-haves include a stack the profile marks as college-only (Java, C#, Python) or deep backend specialisms (distributed systems, concurrency) the profile says not to claim.

Take the top N. Collect skipped ones (title, company, reason, plus the link for login skips) for the summary; **don't add skipped search results to the Sheet**.

In `<url>` mode run the same checks except the login one (Luis picked that job, so try it); if one fails, tell Luis why and stop (nothing is added).

## 3. Applying to one job

1. Open the posting. Copy its main text (title, company, location, pay, description, requirements) — this becomes the row's Description.
   **Keyword gaps** (Luis, 2026-12-27): list the posting's must-have skills and tools (the "requirements" part, not nice-to-haves) whose words don't appear anywhere in the resume text. Put them in the row's `notes` as `Resume missing: <term>, <term>` (or `Resume missing: none`). This is a log only: never change the resume or claim these skills in answers.
2. Start the application.
   - Needs an **account or sign-in** (section 2's login rule) → in N mode, drop it: close the tab, don't add it to the Sheet, list it under Skipped with its link, and take the next-ranked candidate (search again if none are left). In `<url>` mode → log it as Needs you (step 5).
   - Needs a **CAPTCHA** or an email/phone verification code → stop this job and log it as Needs you (step 5), in either mode.
3. Fill every field. **Treat every prefilled value as unanswered**: sites like LinkedIn and Indeed prefill phone, years, salary and screening answers, and preselect an old resume, from earlier applications. Replace each one with the answer from the rules below, or clear it if the rules give none; make sure the attached resume is the profile's PDF.
   - **Factual** (anything with a right answer: contact details, years of experience, notice period, start date, work authorisation, visa, relocation, education, links, yes/no eligibility, voluntary EEO questions): the answer must be written in `profile.md` or stated in the resume. A `TODO` in the profile is **not** an answer. Not there → stop this job, log it as Needs you with the exact question.
   - **Years with a tool:** use the profile's figure; if the form wants a number and the profile says "4+", answer 4.
   - **Expected salary or rate (any work type):** use the `salary` result from the checks. `ask` is already in the posting's currency and period: give it as is when the form uses the same, rounded to a clean figure (never above the posted top). When `ask` is null (no pay posted) or the form wants another currency/period, convert `askMonthlyPhp` at the day's rate (year = ×12; hour = ÷160) and round to a clean figure. The command applies Luis's rule: midpoint of the posted range, at least $2,300/month full-time (at the day's rate) or ₱70k/month contract, never above the posted top; for an "up to" ceiling, a quarter of the way from that floor to the ceiling.
   - **Resume upload:** the profile's PDF path (use Chrome's file upload). Tier 1 (AI / agentic) roles get the profile's AI resume; everything else gets the default SWE resume. Log which one in `answersGiven`.
   - **Free text** (about you, why this company/role, a project you're proud of, cover letter, "anything else"): draft from true facts in the resume/profile only, using the profile's sample answers as a guide to tone and length. Tie it to this posting (what they build, the stack they named). Never claim a skill, number, title or experience that isn't in the resume or profile. Then run the draft through the `/humanize` skill in Luis's voice and use that version. Keep each answer within the field's limit.
   - Optional fields you can't answer truthfully → leave blank.
4. **Re-check, then submit.** `pnpm -s jobs check --url "<posting url>" --company "<company>" --role "<role>"` once more (another run may have applied meanwhile). Still not a duplicate → submit. Confirm the site shows its "application sent" state.
5. **Log it.**
   - Submitted:
     ```
     pnpm -s jobs add --source "<LinkedIn|Wellfound|Indeed|JobStreet|Company site|Other>" --json '<fields>'
     ```
     with `company, role, location, workType, salary` (as posted), `source`, `url`, `status: "Applied"`, `appliedBy: "Claude"`, `description` (the posting text), `notes` (the keyword gaps from step 1), and `answersGiven`: every question and the exact answer submitted, as
     `Q: <question>\nA: <answer>\n\n` — free-text answers verbatim, after /humanize.
   - Not submitted (Needs you): same fields, `status: "Needs you"`, `appliedBy: "Claude"`, `needsYouReason` naming what's needed (e.g. `Question: "Notice period in days?" — not in profile` or `Workday asks for a new account`), and `answersGiven` with whatever was already filled. **Leave the form open** in its own tab with every answerable field filled, and don't submit: Luis finishes the rest (bot or human checks, questions only he can answer) and submits it himself (Luis, 2026-12-08). Say which tab it is in the summary.
   - The `--json` value must be valid JSON on one line: escape quotes, newlines as `\n`. For long text write the JSON to a temp file in the scratchpad and pass `--json "$(cat <file>)"`, then delete the file.
6. **Pace.** Wait 2–5 minutes (vary it) before starting the next application. Re-run `pnpm -s jobs cap` before each one; stop at 0.

## 4. Summary

```
Applied (3): Acme — Senior Frontend Engineer (USD, remote worldwide) · …
Needs you (1): Beta — Full-stack Engineer — "Notice period in days?" not in profile
Skipped (4): Gamma — hybrid · Delta — ₱70,000/month full-time · Epsilon — needs a Workday login: <link> · …
Apply yourself (2): Google — Software Engineer III, Singapore — needs Google sign-in: <link> · …
Resume keyword gaps: "microservices" (3 postings) · "GraphQL" (2) · …
Cap: 22 of 25 left today.
```

**Apply yourself** lists watchlist roles that passed every check except the login one. **Resume keyword gaps** counts the `Resume missing:` terms across today's applications, most frequent first, so Luis can decide which ones belong on his resume.

If profile TODOs blocked any job, list them at the end so Luis can fill them once.

## Rules that never bend

- Never invent or guess a factual answer. TODO is not an answer.
- Never claim anything the resume/profile doesn't support in free text.
- Never apply to a blocklisted company or a URL already in the Sheet.
- Never exceed the daily cap; never rush (2–5 minutes between applications).
- Never create accounts, solve CAPTCHAs, enter passwords or verification codes. Login needed → skipped in N mode, Needs you in `<url>` mode; CAPTCHA or code → Needs you.
- If a `pnpm -s jobs` command exits non-zero, stop and show Luis the error.
- Close the tabs you opened when done, except Needs-you forms left open for Luis.
