# Stage 4 · Wave 1 test plan and results

Baseline [6ebca75](https://github.com/mayank-hc/home-due/commit/6ebca750ba1cee9a02ca7a840dc5f3393b231e70) · 23 December 2026 · [Pilot history](03-pilot.md) · [Recovery guide](03-recovery.md)

**Scope.** Wave 1 only. Keep Gemini disabled. Never submit live household changes, run scheduled functions manually on the shared database or include personal records, secrets or invitation links in reports. Preview shares the production database. Exercise mutations against synthetic local accounts and isolated CI only. Production checks use anonymous reads, simulated responses and aggregate metrics.

**Release criteria.** Block release on unauthorized reads or writes, loss of data, exposed private content, broken essential tasks or unexplained failures in due jobs. High means likely disclosure, corruption or a blocked core workflow. Medium means a reproducible privacy or functional regression with a workaround. Low means nonblocking usability or performance issues. File every defect with the test label. Require a regression test for every high or medium fix. Recheck outstanding manual and first-run gates before wider rollout.

## Coverage and expected results

| Area | Exercise | Pass condition |
| --- | --- | --- |
| W1.1–2 accounts | Try disposable email, verification, wrong and expired codes, resend, verified login, refresh, recovery and sign-out. Try foreign origin and stale session. | Block temporary domains, unverified access, old passwords after reset and malformed requests. A signed-out session never returns household data. Fake mail in automation. |
| W1.3 homes | Separate profiles for Owner, Editor and Viewer. Accept, repeat, revoke, expire and race an invitation. Switch homes, downgrade and remove. | Same home and totals appear to members. Access follows the current role. No cross-home reads. Single-use invitations. |
| W1.4 dates | Enter over ten items, including a bill, warranty, service, PUC or passport expiry, and insurance. Edit, complete, change the paid amount, try a stale version. Track RO service and filter separately. | Manual entry stays available. Only the intended item changes. Invalid dates, duplicate writes and stale edits fail safely. |
| W1.5 dashboard | Compare upcoming and overdue items. Check missing amounts, IST boundaries, Indian currency, split payment dates, multiple covered people and policy reveal. | Scheduled and paid totals reconcile separately. Premium appears once. Cover is excluded. Mask by default and reauthorize every reveal. Wrong keys or swapped fields fail. |
| W1.6 recurrence | Enable as Owner. Retry yearly rollover, month-end and leap-day schedules. Complete service late. | One successor per sequence. Original anchor returns when valid. Services advance from completion. No implied payment or coverage. |
| W1.7 delivery | Check 30 days for insurance/documents plus 7, 1 and 0 days at 09:00 IST. Deny browser permission. Mark read, retry, revoke a device, export ICS. | Inbox remains available. No duplicate pushes. Lock screen shows generic text. Calendar contains an opaque UID, private generic title and correct all-day date, without biller, amount, policy or names. Exported dates remain visible outside HomeDue. |
| W1.8 attachments | Check JPEG/PNG, forged types, oversize files, decoded size, EXIF, transfer, removal, guessed paths and role changes during an open. Switch tabs mid-download. | Server re-encodes and strips metadata. Private storage denies direct reads. Only members can open. Pixels can still reveal anything photographed. Hide on blur, discard late responses and clear removed previews on Refresh. |
| W1.9 OCR | Use a fictional PNG and PDF. Review, correct or cancel. Reject IDs and policies. Race 11 mocked dispatches across homes, a second user and the last free unit. Test retries, timeouts and month boundaries. | Both files yield INR 1,250.50 due 25 Dec 2030. No submission on recognition or cancellation. Local OCR has no quota. Ten server dispatches across homes per IST month, including failures. No paid traffic. |
| W1.10 lifecycle | Try incorrect typed names and addresses, transfer ownership, retain shared bills on account deletion, erase one home and restore encrypted fixtures. Run aged invite and scan cleanup twice. | No orphaned home or unrelated deletion. Purge queued. Wrong keys rejected. Replay deletions. Remove expired invites after 30 days and aggregate aged scan events after 90 days once. |

### Role and database checks

| Operation | Owner | Editor | Viewer |
| --- | --- | --- | --- |
| See dashboard, reveal authorized policy, open photos, use own reminders and calendar | Yes | Yes | Yes |
| Add, scan, edit, complete, upload eligible photos | Yes | Yes | No |
| Delete items or photos, enable rollover, manage members, transfer or delete home | Yes | No | No |
| Delete own account | Resolve every owned home first | Same rule across all homes | Same rule across all homes |

Repeat denied operations through database functions and direct table access in disposable Postgres. Include anonymous, removed, unverified and other-home callers. Check RLS, private bucket, absence of direct counter edits, worker-only operations, transaction rollback and isolation under simultaneous claims. Never infer a database pass from hidden buttons.

## How to repeat

Use Node 24 and the lockfile. On a clean disposable checkout run `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npx playwright install chromium` and `npm run test:e2e`. Use the [CI workflow](../.github/workflows/signup.yml) for Supabase start with synthetic seed, pgTAP, restoration, invitation, item and quota contention tests. Never reset the shared project. Isolate accessibility and performance tools from app dependencies.

- Use axe-core on sign-in, signup, recovery, each role, add item and scan dialogs. Check focus order and outlines by keyboard, Escape and return focus, error announcements, reflow at 320 and 390 CSS pixels, 200% zoom and Android TalkBack. An automated result cannot establish full accessibility.
- Use Chrome Lighthouse mobile with the same sign-in screen and no extensions. Record FCP, LCP, total blocking time and CLS. Proposed lab targets are LCP ≤ 2.5 s, CLS ≤ 0.1 and total blocking time ≤ 200 ms. Repeat noisy runs. On mid-range Android separately time cold launch, first usable dashboard and first local OCR, then retry warm. Report slow interactions and offline behaviour.
- Compare every scheduled minute against cron.job_run_details for the last 24 complete hours. Count missing slots, failed runs, delays of one minute or more and duplicates separately. Confirm active schedules. Inspect HTTP errors, stale purges and actual phone delivery separately. Do not backfill by invoking live jobs.

## Execution record

The [baseline CI rerun](https://github.com/mayank-hc/home-due/actions/runs/51263372496/attempts/2) passed 68 pgTAP checks in nine files plus recovery and concurrency checks. Local Docker was unavailable. Baseline lint, typecheck, build, 21 Vitest and six Playwright tests passed. The two new Chromium regressions then failed as expected on the original code. After fixes, all eight browser tests, lint, typecheck, 21 Vitest checks and build passed.

| Issue | Severity | Disposition |
| --- | --- | --- |
| [#21 Late photo after blur](https://github.com/mayank-hc/home-due/issues/21) | Medium | Invalidate pending opens on blur and visibility change. Test explicit reopening. |
| [#23 Removed photo survives Refresh](https://github.com/mayank-hc/home-due/issues/23) | Medium | Invalidate the photo panel on manual Refresh even for unchanged item versions. Test a Viewer after removal. |
| [#22 Sign-in blocking time](https://github.com/mayank-hc/home-due/issues/22) | Low | Leave open for physical-device measurement. |

### Production schedule

Window 22 Dec 14:40 through 23 Dec 14:39 IST inclusive. Delays shown in seconds from the scheduled minute. All five jobs were active. No logged failure or missing minute after the first observed push or photo-cleanup run.

| Job and IST schedule | Successful / full-window slots | Maximum start delay | Interpretation |
| --- | ---: | ---: | --- |
| Daily rollover and inbox, 09:00 | 1 / 1 | 0.05 | On time |
| Push, every minute | 1080 / 1440 | 0.41 | Continuous from 20:40 IST on 22 Dec. Earlier 360 slots precede first log. |
| Photo cleanup, every ten minutes | 105 / 144 | 0.17 | Continuous from 21:10 IST on 22 Dec. Earlier 39 slots precede first log. |
| Invitation expiry, 01:40 | 0 / 1 | — | Installed after the window's scheduled time. Check first run on 24 Dec. |
| Scan totals, 01:50 | 0 / 1 | — | Installed after the window's scheduled time. Check first run on 24 Dec. |

No retained HTTP errors or overdue photo purges were found. This does not guarantee push delivery or prove full 24-hour coverage.

### Production privacy and recovery

The owner previously confirmed live upload, scanning and device alerts. Fresh anonymous list, policy and photo requests returned 401. Session status returned no email and scanning status reported disabled. All five responses used private, no-store. The deployed worker matched the tested generic wording. Cache Storage contained only /offline.html and the generic page opened offline. The six sign-in controls were reachable in order with visible focus. At 390 pixels axe found zero violations or horizontal overflow in eight tested states. Signed-in views used synthetic responses against the production client. No live household mutations were attempted.

Three existing Windows-protected backups were readable by the current Windows user. The production insurance key and both push encryption keys passed in-memory authenticated encryption round trips on synthetic bytes. Push fields passed format checks. No values were printed, stored in reports or sent to a provider. This establishes local usability only. Independent custody and matching the active deployed keys require separate evidence.

### Mobile lab results

Lighthouse 13.9.1 on production scored 85 then 92 for performance, 100 for accessibility, best practices and SEO in both runs. FCP was 1.0 / 0.9 s, LCP 1.1 / 1.6 s, blocking time 570 / 340 ms and CLS zero. Both runs warned of a slower-than-expected host CPU. This is mobile simulation.

### Provider checks

Supabase reported 23,066,291 database bytes, zero stored photo bytes, no public home-photos bucket, zero ordinary public tables without RLS and one distinct user in current-month updated sessions. The session count is not a billing MAU measure. Zero scan workers or events. No live Gemini traffic.

## Owner-only field checks

Use consenting participants and fictional examples. Keep private screenshots, real documents, credentials and codes out of GitHub. Do not delete live data. The short family rehearsal does not replace the deferred five-household study.

- **Android.** Install from Chrome on the production domain. Open from the Home screen, enable device alerts for a test home with reminders enabled and arrange a fictional bill due tomorrow before 09:00 IST. Lock the phone. Note arrival time, generic wording, tap destination and inbox entry. If already past 09:00, plan for the next morning's due-date alert.
- **Day 1.** Time unaided manual entry and finding the next due item. Aim for under 60 seconds. Note device, cold/warm loading, first OCR time, errors and help needed.
- **Day 2.** Compare two profiles before and after an Editor changes a fictional amount. Confirm the Viewer can read but cannot edit or scan. Check generic alert, date and calendar import. Note discrepancies only.
- **Day 3.** Try alerts off, inbox, offline reopening, logout and Back. Verify fictional insurance reveal/hide and photo close on app switch. Record missed or duplicate reminders, confusing steps, access failures and private details exposed by category only.
