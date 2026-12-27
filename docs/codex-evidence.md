# HomeDue evidence log

Append an entry each stage with the model and effort, rationale, work, checks, project owner decisions and unresolved questions. Preserve earlier entries.

## Stage 1 · Understand

**Model and reasoning effort.** Codex based on GPT-6, using the session's configured reasoning effort. The exact effort setting was unavailable. I kept the session settings because the work involved synthesising household experiences, checking permissions and cost limits, and documenting open questions without writing app code.

**Project owner decisions**

- Start with a public GitHub repository and documentation only. Build for Indian households using a phone-installable web app.
- Track bills, appliance warranties, service cycles, family document expiries and automatically recurring yearly renewals.
- Verify email addresses, block disposable addresses, limit AI bill scanning to 10 scans per user per month and keep manual entry unlimited.
- Provide in-app and browser reminders and an add-to-calendar option. Exclude WhatsApp and SMTP.
- Make the creator Owner with email invitations. Viewers have read-only access. Editors can add and edit items and cannot remove members or delete the home.
- Share upcoming renewals, monthly spend and all insurance fields with every home member.

**Work and checks.** Verified the active GitHub account with gh, created the public repository, reinitialised the existing empty Git repository and connected origin. Used main and chose a GitHub noreply address for the commit because no Git author was configured. Wrote [the Stage 1 brief](01-understand.md) using three linked public accounts. These are secondary sources, without direct interviews. Documented pilot checks, cost controls, privacy risks and scope. No app code or personal document samples were added.

**Still open.** The pilot targets, proposed exclusions and safeguards are suggestions. Confirm spend calculations, reminder and rollover rules, item deletion rights, scan accounting, the total AI budget and data retention in later stages.

## Stage 2 · Plan

**Model and reasoning effort.** Codex based on GPT-6. High reasoning was requested for architecture, access boundaries and cost controls. The session did not expose the configured effort or a control to change it, so I cannot confirm high was active.

**Project owner direction.** Keep the pilot on free tiers, plan three waves, enforce access in the database, log scan usage and costs and impose a hard monthly ceiling. Create labelled Wave 1 issues. Wait for explicit approval before implementation.

**Planning decisions.** Chose Next.js with TypeScript, Supabase Auth, Postgres, Storage and Cron, Vercel Hobby for personal use, HTTPS mail via Resend and Web Push. Proposed local OCR with optional GPT-6 Luna extraction disabled at a US$0 cap. Separate occurrences preserve history. Database reservations protect the per-user counter and global budget under concurrency.

**Work and verification.** Read Stage 1, reviewed provider documentation linked in [the plan](02-plan.md), defined the data model, permissions, risks, release sequence and milestone checks, and wrote [contributor rules](../AGENTS.md). Created [ten wave-1 issues](https://github.com/mayank-hc/home-due/issues?q=is%3Aissue%20label%3Awave-1) with gh. No app code, deployments, live mail, model calls for scanning or runtime tests.

**Awaiting owner decisions.** Confirm sender domain availability, free local OCR versus a paid ceiling, whether dispatched failures count, Owner-only deletion, attachment and retention defaults, scheduled versus paid totals, reminder timing and recurrence defaults. Confirm household subscriptions as the Wave 2 meaning. No build approval yet.

## Stage 2 · Decisions

**Model and effort.** Codex based on GPT-6. Effort setting unavailable. Checked provider documentation because free-tier handling and email delivery affect privacy and cost.

**Owner decisions.** Replace the previous AI provider with server-only Gemini Flash after local Tesseract fails to find an amount or due date. Interpret the old provider name in the counting rule as Gemini. Count each dispatch including failures, ten per user across homes per IST month. Use Resend custom SMTP on homedue.hostingcultures.com after DNS confirmation. Keep Vercel Hobby and daily database work for reminders.

Confirmed Owner-only deletion, separate scheduled and paid amounts, 09:00 IST reminders at 7, 1 and 0 days plus 30 for insurance and documents, completion-based service intervals and anchored annual renewals. Only receipt and warranty photos may be stored. ID records contain number, expiry and note. Subscriptions mean household expenses.

**Constraints and approval.** Updated the plan with free Gemini privacy restrictions and pause limitations. The owner authorised only the first build milestone, including signup previously listed separately in issue 2. Live mail awaits verified DNS.

## Stage 3 · Milestone 1 · Setup and verified signup

**Model and effort.** Codex based on GPT-6. Configured effort unavailable. Tested the database boundary separately from the UI to avoid relying on client validation.

**Owner decisions and setup.** Owner confirmed DNS verification and authorised the signed-in Home Due project. Verified the three Resend records, applied the SQL migration, enabled the Before User Created hook and checked Confirm email. Kept eight-digit OTPs, set a 15-minute expiry and a ten-character password minimum. Used only the project URL and publishable key in ignored .env.local.

**Work and checks.** Built the installable signup shell, confirmation and resend screens, local Supabase configuration, generated list of 121,569 domains and CI checks. Production build, type checking, lint, embedded PostgreSQL tests and mocked mobile Chromium signup passed. Checked the production offline fallback. The initial database fixture was itself disposable and the initial browser alert locator matched Next.js too. Corrected both tests before rerunning.

**Initial setup.** Chrome blocked the first CSV upload. The owner handled the import and entered the SMTP password directly in Supabase. See [the test guide](03-signup.md).

### W1.1 · Hosted verification

The owner completed SMTP setup and CSV import and authorised one test inbox. Confirmed the exact hosted count of 121,569 records and enabled Resend SMTP settings. Saved the HomeDue confirmation subject and numeric code template. A read-only call to the deployed function returned 403 for a mixed-case disposable subdomain and accepted an ordinary domain. No message was sent to the disposable address.

The production preview submitted a real signup with a generated password. Supabase created an unconfirmed user and Resend marked the verification message delivered. Updated the self-test instructions for fresh inbox aliases. The test address, password and code are excluded from this log.

**Result on 21 December 2026.** The owner entered the code. HomeDue displayed “Email verified”. Supabase Auth showed confirmation sent at 22:50 and both Confirmed and Last signed in at 22:56, as displayed in the dashboard. This completed the live signup test. The app signs out after verification.

**Scope and limits.** The owner authorised closing [milestone 1](https://github.com/mayank-hc/home-due/issues/1) after verified signup. Local Docker was unavailable for pgTAP. No physical iPhone or Android installation was tested. Persistent sign-in and recovery remain under [issue 2](https://github.com/mayank-hc/home-due/issues/2). Work stops here.

**CI follow-up.** The first Actions run passed lint, types, build, embedded PostgreSQL and browser checks. The local Supabase runner could not assume the managed Auth role. Changed the pgTAP test to inspect Auth grants and its read policy directly, retaining the domain and anonymous-access assertions. No production grants changed.

**Merge.** Reviewed [PR #11](https://github.com/mayank-hc/home-due/pull/11) including Auth, database permissions, cache scope and tracked configuration. GitHub Actions passed after retrying a runner port conflict. Merged to main at 3cfd26f and verified the local and remote main commits matched before branching.

## Stage 3 · Milestone 2 · Account access

**Model and reasoning.** Codex based on GPT-6. The configured effort level was not visible. Reviewed Supabase session handling and Next.js cookie guidance, then tested sign-in and recovery separately because a password reset must not leave a normal browser session behind.

**Decisions and scope.** The owner authorised [issue #2](https://github.com/mayank-hc/home-due/issues/2), an existing test account for recovery and production deployment of main. The owner will enter credentials privately. Leave W1.2 unmerged pending confirmation. The earlier custom SMTP decision supersedes the issue’s original HTTPS email hook proposal.

**Implementation.** Added sign-in, session restoration, sign-out on this device and eight-digit password recovery. The server checks origin and confirmed email, stores session cookies with HttpOnly and SameSite protection and keeps recovery credentials in memory for one request. Saved the matching recovery email in Supabase using existing Resend SMTP. See [browser instructions](03-account-access.md).

**Verification.** Local lint, type checking, production build, embedded database tests and three Playwright tests passed. Covered recovery, invalid codes, mismatched passwords, resend, throttling, unconfirmed access, old password rejection, sign-in, reload, sign-out, rejected cross-origin requests and signup. Browser automation used a loopback fake Auth service. Checked the running production build returned an anonymous, uncached session without credentials.

**Deployment.** The owner removed an initial project in the wrong workspace. Imported mayank-hc/home-due into HC on Vercel Hobby with the Next.js preset, NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. No secret values were committed. Confirmed [production](https://home-due.vercel.app) was ready from the merged main commit and verified Vercel’s main branch trigger. Set the Supabase Site URL to https://homedue.hostingcultures.com and allowed the exact root redirect. Added that domain to Vercel production and supplied the assigned CNAME to the owner for DNS setup.

**Live result.** The owner confirmed that password recovery, sign-in, refresh and sign-out all worked on the W1.2 build with the existing test account. After the owner saved DNS, public resolution returned the assigned Vercel CNAME. The [custom domain](https://homedue.hostingcultures.com/) served the main signup page over HTTPS with status 200. The web manifest also returned 200. Vercel built the branch preview separately. [PR #12](https://github.com/mayank-hc/home-due/pull/12) remains a draft for owner review.

**CI.** Both the [push checks](https://github.com/mayank-hc/home-due/actions/runs/50976828309) and [PR checks](https://github.com/mayank-hc/home-due/actions/runs/50976837000) passed for the implementation, including local Supabase and pgTAP on the runner.

## Stage 3 · W1.3 · Family homes

**Model and effort.** Codex based on GPT-6. The reasoning effort setting was unavailable. I focused the review on identity checks, simultaneous invitation acceptance and stale access because these determine which households a verified user can see.

**Release and decisions.** The owner approved [PR #12](https://github.com/mayank-hc/home-due/pull/12) after preview testing. All checks passed before merge. Updated main to 5182d92, checked the Vercel deployment and HTTPS account screens, and received the owner's confirmation that sign-in, sign-out and password recovery worked on [production](https://homedue.hostingcultures.com/). Branched from updated main for [issue #3](https://github.com/mayank-hc/home-due/issues/3) only. The owner approved applying the schema to the existing Supabase project and added the Resend credential. Checked its presence for Preview and Production without recording its value.

**Implementation.** Added atomic home and Owner creation, home switching, email invitations, explicit verified acceptance, role changes, revocation and removal. The dashboard refreshes on focus and on demand. Added server-side SMTP, a 48-hour lifetime, single-use token hashes and keyed recipient digests with masked hints. Chose a ten-invitations-per-Owner rolling hourly limit to protect shared mail capacity. Tested the migration locally before applying it in the hosted SQL editor and confirmed all four new tables have RLS enabled. Record this manual application before using automated migration deployment against that project.

**Verification.** Local lint, type checking, production build, three Vitest tests and five Playwright tests passed. Checked authorization and isolation in embedded PostgreSQL, SMTP handling with a fake sender and role changes with two simulated browser sessions. Docker was unavailable locally. CI runs Supabase pgTAP and a two-connection acceptance race against disposable data. Live family mail delivery remains for the [browser check](03-family-homes.md). No family email was sent. Leave the PR unmerged pending owner confirmation.

## Stage 3 · W1.4 · Manual due dates

**Model and effort.** Codex based on GPT-6. The exact reasoning setting was unavailable. I focused on database permissions, stale edits and paise conversion because a shared home needs consistent records when members update the same item.

**Release.** The owner confirmed home creation, invitation delivery and acceptance, role changes and removal on the preview. The actual invitation link destination was unspecified. After CI passed I merged [PR #13](https://github.com/mayank-hc/home-due/pull/13) and fast-forwarded main to 1f12cc0. Verified Vercel deployment success for that commit, HTTPS 200 on [production](https://homedue.hostingcultures.com/) and the new household route's expected 401 response to an anonymous list request. I did not repeat the owner's signed-in tests on production.

**Scope and decisions.** The owner approved [issue #4](https://github.com/mayank-hc/home-due/issues/4) on a separate branch with a draft PR. Added all five categories, first occurrences, independent schedules, optional rupee amounts, completion with optional payment, and Owner-only deletion. Both tables deny direct client access. Scoped functions check verified membership and reject stale versions. Applied the tested additive migration in the existing hosted Supabase SQL editor and verified RLS on both tables. Reconcile manual SQL applications before future CLI deployment. No new credentials. The form accepts dates and shared labels, with a warning to omit private identifiers. Full insurance details and totals remain W1.5, automatic rollover W1.6.

**Checks.** Local lint, types, production build, Vitest and mobile Playwright passed. After memory pressure running simultaneous database suites, limited Vitest to one worker. Tested dates, integer paise, denied direct writes, wrong homes, conflicting versions, first-occurrence rollback and service independence. The browser test uses synthetic Auth and PostgREST transport with actual application routes and embedded PostgreSQL, covering 11 manual entries across all roles. Docker unavailable locally. Added pgTAP and a two-connection edit race for CI. [Browser steps](03-manual-items.md) cover live preview testing. Await owner confirmation before merge.

## Stage 3 · W1.5 · Household dashboard and insurance

**Model and effort.** Codex based on GPT-6. The exact reasoning setting was unavailable. I focused on permission checks at reveal time, protecting private fields across homes and keeping scheduled and paid totals independent across the IST month boundary.

**Release.** The owner confirmed W1.4 preview creation, editing, completion with a different payment, independent service schedules, role restrictions and Owner-only deletion. Both CI runs and Vercel were green before I merged [PR #14](https://github.com/mayank-hc/home-due/pull/14) and fast-forwarded main to 48f982a. Vercel reported success for the merge. [Production](https://homedue.hostingcultures.com/) served HTTPS 200 and its deployed page bundle included Save item and Mark done. No live household was changed for this check.

**Scope and choices.** [Issue #5](https://github.com/mayank-hc/home-due/issues/5) only. Added overdue, upcoming and completed groups, separate IST monthly scheduled and paid totals, missing amount counts and insurance details. Only premiums count towards scheduled spend. A separate read checks live membership and item version under RLS before server-side decryption. Policy numbers and covered names are masked until requested. Empty protected edit fields retain their values. The new insurance save function prevents date-only saves on an older database.

**Checks.** Local lint, type checking, build, eight Vitest tests and six Playwright tests passed using synthetic users, embedded Postgres and temporary encryption keys. Covered two members, removed access, duplicate creates, ₹5 lakh cover versus ₹71,000 premium, missing amounts, IST month changes, field binding and Viewer reveal. Docker was unavailable locally, so the full Supabase pgTAP run is in CI. See [browser test instructions](03-insurance-dashboard.md).

**Pending.** Asked the owner about applying the migration to the existing project and configuring a server-only preview key. Keep preview and production keys separate and remove fictional preview records before release. Do not merge without confirmation.

## Stage 3 · W1.6 · Rollover and personal reminders

**Model and effort.** Codex based on GPT-6. The exact effort setting was unavailable. I focused on calendar boundaries, concurrent jobs, personal read state and compatibility with the shared database.

**Release.** The owner confirmed W1.5 preview cover, totals, reveal and hide, overdue and upcoming groups and Viewer access. Replaced the Production-only Vercel key and verified a Windows user-protected backup outside Git. Repeated counts on the linked Supabase project found zero insurance records and zero items, so zero records were deleted. With CI green, marked [PR #15](https://github.com/mayank-hc/home-due/pull/15) ready, merged it and updated main to 8161141. Vercel reported success and the production domain served the insurance controls over HTTPS. The owner deferred the signed-in production save and reveal check.

**Scope.** [Issue #6](https://github.com/mayank-hc/home-due/issues/6) only. The owner approved the tested migration and daily cron. Owner opt-in isolates preview homes. Added fixed-date rollover, completion-based service dates, estimates, earlier overdue dates, latest schedule edits, personal reminders, catch-up and read status. [Browser checks and operating notes](03-rollover.md) cover the preview. Decide how to enable existing homes before release. Wait for approval to merge.

**Checks.** Local lint, type checking, production build, nine Vitest tests and six Playwright tests passed. Embedded Postgres covered IST boundaries, leap dates, short months, missed runs, duplicate completion, service dates, permissions and rescheduling. Corrected a test that expected an expired 30-day reminder to remain. Docker was unavailable locally. Supabase pgTAP, cron registration and overlapping worker sessions run in CI.

## Stage 3 · W1.7 · Browser notifications and calendar exports

**Model and effort.** Codex based on GPT-6. I couldn’t see the exact reasoning setting. I focused on private lock-screen content, stale delivery attempts, membership changes and all-day dates across calendar clients.

**Release.** The owner confirmed W1.6 on preview. Both CI runs and Vercel passed before I marked [PR #16](https://github.com/mayank-hc/home-due/pull/16) ready and merged it. Main fast-forwarded to f32a941. Vercel reported success and the production domain returned HTTP 200 with the rollover and inbox controls in its bundle. Owner opt-in remains in place. The W1.6 hosted daily job was registered at 09:00 IST and passed a rollback-only check.

**Scope.** [Issue #7](https://github.com/mayank-hc/home-due/issues/7) only. Added device opt-in and removal, encrypted registrations, short-lived worker tickets, leases and bounded retries, generic service worker alerts and per-occurrence calendar downloads. Preview dispatch is manual and scoped to the signed-in member. Production uses a cron check for pending deliveries. See [browser steps](03-push-calendar.md).

**Checks.** Lint, type checking, production build, twelve Vitest tests across two runs and six Playwright tests passed. Tests covered denied permission, calendar file parsing and download, generic notification text, expiry, retries, stale leases and removal during dispatch. Local Docker was unavailable, so CI runs the Supabase tests. No real push provider was used in tests.

**Hosted setup.** Both GitHub CI runs, including Supabase pgTAP, passed on the feature commit. The owner approved separate Web Push credentials and the hosted migrations. Applied both SQL files in one transaction. A rollback-only dispatch check confirmed the active every-minute cron, the worker function, zero devices and zero tickets. No notification was sent. Vercel confirmed two write-only PUSH_CONFIG entries, one for Production and one restricted to the milestone preview branch. Backups are encrypted for the current Windows account outside the repository. The production worker route will ship only after merge.

**Pending.** Physical iOS and Android delivery and importing into two calendar apps remain unverified. Wait for the owner before merging [PR #17](https://github.com/mayank-hc/home-due/pull/17).

## Stage 3 · W1.8 · Private receipt and warranty photos

**Model and effort.** Codex based on GPT-6. The precise reasoning effort setting was unavailable. I focused on separating member authorization from storage credentials, bounding image decoding and keeping deleted objects inaccessible during retries.

**Release.** The owner confirmed private alerts, inbox access with alerts disabled and correct all-day calendar import on the W1.7 preview. Both CI runs and Vercel passed before I marked [PR #17](https://github.com/mayank-hc/home-due/pull/17) ready, merged it and updated main to c415f4a. After deployment succeeded the production domain returned HTTP 200 with the opt-in control and push service worker. The worker rejected an unauthenticated POST with 403. Production phone delivery was not independently exercised.

**Scope.** [Issue #8](https://github.com/mayank-hc/home-due/issues/8) only. The owner authorized separate server-only Supabase keys for the trusted preview branch and Production and approved applying the bucket, policies and cleanup migration after CI. Added per-occurrence JPEG and PNG uploads, metadata stripping, private member reads, Owner-only removal, quota reservations, abandonment handling and retryable cleanup. Users must confirm the photo type. The app cannot identify a mislabelled ID by visual content. See [browser steps and operations](03-attachments.md).

**Checks.** Local lint, type checking, production build, fourteen Vitest tests and six browser tests passed with synthetic files and accounts. Covered decoded dimensions, malformed content, EXIF removal, denied roles, guessed identifiers, removal during a read, quota, orphan cleanup and retries. The browser scenario uses real routes, an embedded database and simulated Storage. Docker was unavailable locally. CI runs pgTAP against Supabase including direct object denial. Keep the PR unmerged until owner confirmation.

**Hosted verification.** Both CI runs and the Vercel deployment passed on b1229f0. I applied the tested migrations together and verified a private 2,000,000-byte bucket, the restrictive Storage policy and the active ten-minute cleanup schedule. Supabase and Vercel confirmed separate server credentials scoped to Production and the trusted W1.8 preview branch. Upload and removal with a real signed-in account remain for preview testing. The cleanup route will be live on the production domain after merge.

**Production alerts.** The scheduled push check succeeded. An authenticated empty-queue request from Supabase to the production worker returned HTTP 204 without timing out. Ticket RLS remained enabled. There were zero production devices at the check, so the owner must opt in on the live domain separately from preview. No notification was sent.

## Stage 3 · W1.9 · Local bill scanning (#9)

**Model and reasoning.** Codex based on GPT-6. The exact reasoning effort setting was unavailable. I focused on document privacy, safe draft review and simultaneous requests against shared limits.

**Release.** The owner confirmed W1.8 preview uploads, viewing, role restrictions, file checks, metadata removal and deletion. Before merging I checked the shared database and found zero attachment records, stored home photos or pending purges. I deleted zero files. After green checks I marked #18 ready, merged and updated main to 35b8f95. Production served the controls and refused an anonymous upload with HTTP 401. The owner parked the signed-in production test.

**Work and decisions.** Added [browser OCR and editable drafts](03-bill-scanning.md) for Owners and Editors. No original file leaves the device. Updated issue #9 to reflect the Gemini decision. The owner parked live Gemini and approved worker tokens only when enabled. No new credentials or provider calls. The optional server path validates reviewed numeric lines, charges once per dispatch across homes, enforces ten per IST month and records usage under a zero paid budget. The owner authorized the additive quota migration only after CI passes. Merge requires confirmation.

**Checks.** Local lint, typecheck, 17 Vitest tests, six Playwright tests and the production build passed. Chromium read a fictional PNG and PDF as INR 1,250.50 due 25 December 2030 without a scan API call. Fake provider coverage includes invalid data, rate limits and failures. Clean Supabase tests and parallel contention checks run in CI because local Docker is unavailable. Live provider behaviour remains untested.

**Hosted verification.** Both GitHub checks and the Vercel preview passed at 737e3f0. The owner requested an additive-only review before applying the quota migration. I linked the CLI to Home Due and verified the prerequisites and absence of name collisions. The hosted project had no CLI migration history, so I executed only 202612260001_scans.sql in its transaction. This does not register migration history. Reconcile history before a future bulk push. The migration created four private tables and two functions with permissions confined to new objects. No existing household rows changed. A read-only administrator transaction confirmed RLS on all four tables, no direct client access, anonymous RPC denial, authenticated RPC permission, the midnight IST month boundary and zero workers or scan events. Gemini remains off. PR #19 remains a draft.

## Stage 3 · W1.10 · Validate the household pilot (#10)

**Model and reasoning.** Codex based on GPT-6. The reasoning effort setting was unavailable. I focused on separating observed production health from simulated user journeys and testing destructive operations in memory.

**Release.** The owner verified W1.9 PNG and PDF recognition, editing, persistence and Viewer restrictions in preview. I marked #19 ready, verified both clean CI runs and Vercel on be2a884, merged and fast-forwarded main to 26ba9c1. In isolated Chromium, the live domain served the real scanner and workers. With the account and household responses simulated, both fictional files yielded INR 1,250.50 due 25 Dec 2030 without a scan request. This check did not save live data. Signed-in confirmation was requested separately.

**Pilot work.** Added the [release checklist and Stage 1 report](03-pilot.md) and [recovery instructions](03-recovery.md). Reviewed aggregate production logs and quotas in read-only transactions. No retained job failures or overdue purges were observed. No live data, keys or accounts were changed. The owner deferred all five household observations. Gemini stays off.

**Verification and gaps.** Local lint, typecheck, 19 Vitest tests, production build and six Chromium tests passed. The two new drills restored an encrypted synthetic database, refused a damaged archive and wrong policy key, replayed a Viewer deletion and verified administrative home deletion with an isolated second home and purge queue. Foreign keys block deletion of a referenced creator. The app lacks a self-service home deletion path. See the report for retention, hosted recovery, provider dashboards and fresh mail checks still open. Use the PR checks for clean checkout, Chromium, build, pgTAP and concurrency results. Local Docker was unavailable. Hold wider rollout. Do not merge or start Wave 2 without owner approval.

### W1.10 follow-up · Deletion and retention on draft #20

**Model and reasoning.** Codex based on GPT-6. No exact reasoning effort setting was visible. I prioritized atomic ownership changes, keeping unrelated shared records intact, recovery of private bytes and distinguishing live evidence from simulated checks.

**Owner decisions and work.** The owner reported preview entry under a minute, synchronized Editor changes, Viewer restrictions and inbox and calendar use with alerts off. The owner requested corrections before merge. Added typed handover and deletion flows with database enforcement, former-owner demotion, invitation revocation, shared record reassignment, purge retries, private usage totals and two daily retention schedules. The migrations add objects without rewriting existing records at installation. See the [pilot report](03-pilot.md) for the timing and browser steps.

**Verification.** Local lint, typecheck, 21 Vitest tests, production build and six Chromium tests passed. Both clean GitHub runs and Vercel passed on ea87b1f. CI reported 68 pgTAP checks, the concurrency scripts and a successful encrypted synthetic data and photo restore with deletion replay. Production anonymous access and cache checks passed. The live service worker matched the reviewed generic notification code. Browser controls could not access an authenticated session. No production customer content was used in recovery. The isolated managed restore, signed-in results and shared migration approval remain outstanding. No merge authorized.

### W1.10 follow-up · Shared migrations and hosted recovery

**Model and reasoning.** Codex based on GPT-6. The exact effort setting was unavailable. The priority was isolating recovery from the live project, confirming installation scope and verifying data integrity independently of deployment status.

**Owner approval and outcome.** The owner confirmed the Free organization and explicitly included triggers, grants and schedules. Applied only the two CI-tested additive SQL files to the shared database. Verified new objects, RLS, role grants and active jobs. The preview is ready for disposable aliases. Signed-in production checks remain with the owner.

**Drill.** The CI archive was ephemeral. Created a fresh encrypted synthetic backup and restored it into home-due-recovery in Tokyo. The [pilot record](03-pilot.md) covers the missing blocklist seed, transient SQL timeout, role checks, private JPEG equality and delayed removal verification. Supabase confirmed temporary project deletion and the original project remained linked and healthy. No live records were used for the rehearsal. No merge authorized.

## Stage 4 · Wave 1 testing

**Model and reasoning.** Codex based on GPT-6. This session did not expose a selectable or verifiable reasoning-effort setting. I used a lighter, checklist-driven approach to repeat suites and collect timings because those steps are deterministic. I used deeper review for severity, privacy races, job timing and fixes because recorded successes alone could hide missing coverage. These are workflow choices. No model-setting change is claimed.

**Owner direction.** Test Wave 1 only. The owner confirmed the W1.10 preview transfer and deletion paths, signed-in production photo upload, bill recognition and alerts. Keep all live household records unchanged. No new keys, accounts or Wave 2 work. Wait for confirmation before merging.

**Results.** See [Stage 4 test plan and results](04-test.md). Reran clean CI on main with 68 pgTAP checks plus the restore and race scripts. Local lint, typecheck, 21 Vitest tests, production build and six baseline browser tests passed. Reproduced #21 and #23 against the live client with synthetic data. Both new tests failed on the baseline and passed after the fixes. All eight Playwright tests passed on the branch. Logged low-severity #22 without a performance change. Checked aggregate cron and quota data, anonymous cache and privacy behavior, mobile Lighthouse, axe and Windows key-backup usability. Identified unobserved early slots and first-run checks separately from failures.

### Stage 4 resumed · 27 December 2026

Codex based on GPT-6. Effort setting unavailable. Used routine checks for CI and dashboard totals and closer review for keyboard focus, missing schedule slots and performance confounders. The owner authorized read-only dashboard checks and requested no live household changes or merge.

Pushed the saved #25 focus fix and Enter/Escape regression to [draft PR #24](https://github.com/mayank-hc/home-due/pull/24). Both [push](https://github.com/mayank-hc/home-due/actions/runs/52067512543) and [PR](https://github.com/mayank-hc/home-due/actions/runs/52067516350) CI passed on 29f75e2 with 21 unit, eight browser and 68 database checks plus restoration and concurrency tests. Vercel deployed the preview.

The protected HomeDue sign-in page passed automated axe checks. Lighthouse flagged extensions and slow mobile timings, so retain low issue #22 for physical-device testing. Verified 1,587 scheduled successes across a complete day. Vercel, Supabase and Resend were below 80% of measured limits. See [measurements](04-test.md) and [remaining rollout checks](03-pilot.md), including independent key custody, runtime redaction, phone and family trials. No new keys, accounts, live writes or Wave 2 work.

### Stage 4 · Release and error checks · 27 December 2026

Codex based on GPT-6. The effort setting was unavailable. Used routine verification for CI and the deployment, then closer review to distinguish correlated provider events from an empty log view.

The owner confirmed all three preview fixes, independent password-manager custody of the production encryption key and recovery details, and approval to merge #24. Marked it ready, verified both workflows and Vercel, merged the tested head and fast-forwarded main to 757eb3e. Main CI passed. Replayed both photo regressions and keyboard dismissal against production assets using synthetic responses and blocking live API calls.

Matched three failed preview sign-ins to Vercel request details and Supabase Auth and gateway events. No email or fictional policy, amount or photo-path markers appeared. The [test record](04-test.md) explains the sampled routes and limits. No redaction defect was reproduced, so no app fix was required. No live household writes. Keep [#22](https://github.com/mayank-hc/home-due/issues/22) open for Android and await the three-day family notes. Stage 5 and Wave 2 remain on hold.

### Stage 4 · Signed-in checks · 27 December 2026

Codex based on GPT-6, effort setting unavailable. Used routine checks for the merge and reviewed route ordering against provider events to determine which failures actually reached Supabase. Both CI workflows and Vercel passed before the approved PR #26 merge at e3ba226. Updated main. The owner signed into the disposable preview session. Created a fictional home and bill for the requested tests. The [signed-in test record](04-test.md) distinguishes the authenticated insurance failure from the earlier photo configuration check. No production keys were copied or broadened.
