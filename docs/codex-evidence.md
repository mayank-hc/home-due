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
