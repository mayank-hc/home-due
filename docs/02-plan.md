# HomeDue · Stage 2 plan

[Stage 1](01-understand.md) defines household needs. These decisions supersede the original SMTP exclusion and scanning proposal. Vercel Hobby is approved for the current personal pilot. Stage 3 starts with project setup and verified signup only.

## Stack and free limits

| Choice | Reason and boundary |
| --- | --- |
| Next.js App Router, React, strict TypeScript, CSS Modules | One project for phone screens and server routes. Use a web manifest and a small service worker for installation, push and an offline notice. Private data requires a connection. |
| [Vercel Hobby](https://vercel.com/pricing) | Host previews and the personal pilot on the included domain. Reassess eligibility before commercial use. Keep previews isolated from production credentials. |
| [Supabase Free](https://supabase.com/pricing) | Auth, Postgres and private Storage share an identity and permission model. Plan around 500 MB database, 1 GB files, 50,000 monthly active users and possible pause after a week of inactivity. A paused project can miss reminders. |
| [Supabase Cron](https://supabase.com/docs/guides/cron) and Web Push | Postgres owns the reminder schedule. A small authenticated worker sends notifications, without a separate queue subscription. |
| [Supabase Auth](https://supabase.com/docs/guides/auth/auth-smtp) and [Resend SMTP](https://resend.com/docs/send-with-supabase-smtp) | Use homedue.hostingcultures.com for verification and future invitations. Wait for owner confirmation of DNS before live mail. Share the [free quota](https://resend.com/docs/knowledge-base/account-quotas-and-limits) across both flows. |
| [Tesseract.js](https://github.com/naptha/tesseract.js) and [Gemini 3.8 Flash](https://ai.google.dev/gemini-api/docs/models/gemini-3.8-flash) | Local OCR first. Stable gemini-3.8-flash accepts images and PDFs and supports structured output. Recheck availability at W1.9. Free project only, $0 paid ceiling. |
| npm, Vitest, pgTAP, Playwright, GitHub Actions | One lockfile, quick domain tests, real database policy tests and phone-sized end-to-end tests using synthetic data. |

Review quota dashboards weekly during the pilot, including bandwidth and function invocations. At 80% investigate usage, reduce nonessential jobs and pause new uploads before exhausting storage. Never auto-upgrade. Manual entry has no product quota. Free infrastructure has finite capacity and no guaranteed reminder delivery.

## Architecture

~~~mermaid
flowchart TD
  P[Installed PWA] -->|HTTPS session| N[Next.js on Vercel]
  P -->|Local OCR and ICS export| D[Device]
  N -->|Sign in and verify| A[Supabase Auth]
  A -->|Verification SMTP| E[Resend SMTP]
  N -->|Future invitations via same SMTP| E
  N -->|User JWT and restricted functions| B[(Postgres with RLS)]
  N -->|Authorised file stream| S[Private Storage]
  B -->|Cron and queued work| W[Authenticated push worker]
  W -->|Web Push| P
  N -.->|Missing amount or due date and safe input| O[Gemini Flash]
~~~

Next.js verifies the session on each request and passes the user's identity to Postgres. Server routes handle sensitive fields, invitations, files and scanning. The push worker is a protected Next.js route invoked by Cron over HTTPS. Keep scheduled work in short batches. Clients refresh on open, focus and mutation, with a manual refresh for other members' changes.

## Wave 1 data model

Use UUID keys unless indicated, creation timestamps and update timestamps for mutable records. Use calendar dates in Asia/Kolkata, UTC instants for events, integer paise for INR and integer nano-USD for API accounting. Child references include home_id and parent ID in a composite foreign key wherever applicable. Index membership by user, open occurrences by home and date, and pending jobs by retry time.

| Table | Key fields and invariants |
| --- | --- |
| auth.users (managed) | id, email, email_confirmed_at. Auth owns credentials and verification. No public email directory. |
| homes | id, name, timezone, created_by, deletion_requested_at. Default Asia/Kolkata. |
| members | (home_id, user_id), role, joined_at. Exactly one Owner per active home, other roles Editor or Viewer. |
| invitations | id, home_id, email_hmac, role, token_hash, invited_by, expires_at, accepted_at, revoked_at. One pending invitation per address and home. |
| blocked_domains | domain (key), source, refreshed_at, active. Private, versioned imports with reviewed corrections. |
| items | id, home_id, kind (bill, warranty, service, document, insurance), title, subject, interval_count, interval_unit, anchor_date, basis, created_by, version. Null interval means one-off. |
| occurrences | id, home_id, item_id, sequence, due_on, amount_paise nullable, status (open, done, skipped), completed_at, paid_on, paid_paise, confirmed_at. Unique item and sequence. Overdue is derived. |
| insurance_details | (home_id, item_id), insurer, policy_ciphertext, covered_people_ciphertext, key_version, cover_paise. Insurance only. Premium and renewal date come from the relevant occurrence's amount and due date. |
| document_details | (home_id, item_id), encrypted_number, encrypted_note, key_version. Expiry is the occurrence date. No original ID files. |
| attachments | id, home_id, item_id, object_key unique, media_type, bytes, uploaded_by, state, purge_after. Private bytes in managed storage.objects, separate from metadata. |
| notifications | id, home_id, occurrence_id, user_id, due_snapshot, offset_days, deliver_at, read_at. Delete obsolete entries on rescheduling or completion. Unique recipient, occurrence, due snapshot and offset. |
| push_subscriptions | id, user_id, endpoint_hash unique, encrypted_endpoint_and_keys, revoked_at. One registration per browser profile. |
| push_deliveries | (notification_id, subscription_id), state, attempts, lease_until, retry_at, last_error_code. Match recipient and device owner. |
| scan_months | (user_id, month_ist), used. At most ten dispatches across homes. |
| ai_months | month_ist, used, cap, spent. Shared pilot counter with zero monetary cap. |
| scan_workers | environment, token_hash, free_limit. No entries at installation. |
| scan_events | (user_id, request_key), home_id, month_ist, environment, state, model, price_version, cost, input_tokens, cached_tokens, output_tokens, started_at, settled_at. No bill contents. |

Managed Auth and Storage internals stay provider-owned. Dashboard totals, upcoming items and overdue lists are queries under caller permissions. Do not duplicate balances or insurance premiums.

## Database permissions

Enable [row level security](https://supabase.com/docs/guides/database/postgres/row-level-security) on every app table, with default deny, minimal grants and both existing-row and proposed-row checks. Reject anonymous and unverified callers. Derive identity from auth.uid() and current membership from the database on every request. Never trust a role supplied by the client or cached in a token.

| Resource | Viewer | Editor | Owner |
| --- | --- | --- | --- |
| Home, roster, dashboard, full insurance, items and occurrences | Read | Read | Read |
| Items, occurrence history and insurance | Read only | Add, edit, complete | Add, edit, complete, delete |
| Attachments | Open | Open, add | Open, add, remove |
| Home settings and deletion | Denied | Denied | Rename or delete |
| Invitations and membership | No management | No management | Invite, revoke, change Editor/Viewer roles, remove non-Owners |
| Scan into this home | Denied | Own quota | Own quota |
| Inbox, push devices, calendar export | Own only | Own only | Own only |

- Any verified account can create a new home through a transaction inserting both home and Owner. Enforce a unique Owner index and disallow direct changes to owner rows. Reject deletion of an Owner account with active homes until resolved. Protect home IDs, creators and role fields from edits.
- Use narrowly scoped database functions for membership changes, invite acceptance, maintenance and budget mutations. Revoke public execution, pin search paths and check the caller explicitly for privileged functions. Use invoker views. No generic service-role client for user requests.
- Only workers create reminders or mutate delivery state. Members can mark their own entries read, register or revoke their devices and see their remaining scans. Require live membership for inbox reads. Budget, raw logs, blocklist writes and delivery credentials are private. Clients cannot modify counters or send arbitrary push.
- Removal immediately blocks new reads, downloads and writes. Cancel pending deliveries and recheck membership at dispatch. Previously downloaded files, calendar entries and already sent messages cannot be recalled.

## Signup and family access

1. Require email and password with Supabase confirmation enabled. Normalise domains to lowercase ASCII using IDNA, trim whitespace and reject malformed addresses. Match exact domains and parent domains at label boundaries against a maintained disposable-domain list. Review the source licence and changes before importing weekly. Use the last good list if refresh fails, block new signups if none exists and offer manual review. Lists cannot catch every new domain.
2. Enforce in the Before User Created database hook, including direct Auth API signups. Repeat checks for invitations, email changes and verified access. Require a confirmed current address from Auth before granting database access, including after address changes. Test hook availability on Free before launch.
3. Configure custom SMTP only after DNS confirmation. Use smtp.resend.com, port 465 with TLS, username resend, a sending-only Resend API key in Supabase SMTP settings and HomeDue <no-reply@homedue.hostingcultures.com>. Disable link tracking, restrict redirects, rate-limit resends and never log codes.
4. Show the Owner exactly what will be shared. Send a single-use random invite via the same Resend SMTP sender, store only its hash and a keyed digest of the normalised address. Expire after 48 hours. Require explicit acceptance by the matching verified account. Lock and consume the invite and insert membership together. Link previews must never accept an invitation.

## Bill scanning and free-tier limits

1. Only Owners and Editors may scan bills or receipts. Render PDFs locally page by page and run Tesseract.js on images first. If both amount and due date are found, stop locally even if other fields are missing. Local OCR and manual entry are unlimited.
2. If either field is missing, offer Gemini only for a confirmed bill or receipt. Never forward ID documents, policies, warranty photos or ambiguous files. [Google's free service terms](https://ai.google.dev/gemini-api/terms) prohibit personal, confidential or sensitive inputs. W1.9 keeps files local. Only reconstructed unresolved amount or date lines can be reviewed, approved and revalidated server-side. Otherwise use manual entry. Gemini is parked.
3. Only a server route holding GEMINI_API_KEY in its environment may call gemini-3.8-flash. Enforce input and token limits. Treat document text as untrusted. Require JSON with amount (INR decimal string), due_date (YYYY-MM-DD), biller and bill_type (strings). Allow null for unknowns. Validate, convert to paise and require review before saving. Never infer a receipt's due date from its purchase date.
4. Verify membership and charge both counters once under a transaction lock immediately before dispatch. Reject reused request keys. Every sent request counts including errors, timeouts and 429s. A crash between debit and network send can consume one slot. No automatic retries. Recheck month at dispatch. Reset by month key at midnight Asia/Kolkata on the first.
5. Use a dedicated free project without billing. No paid fallback. Disable cloud calls if free status is uncertain. Record token counts from usage metadata, zero cost on free calls and null for unavailable usage. Retain no payloads. On rate limits preserve the draft, honour Retry-After and show “Try again later or enter it by hand.”

## Dates, totals and reminders

- **Dashboard.** Show scheduled spend for the IST calendar month as the sum of known non-skipped amounts due, including completed ones once. Show paid separately by payment date. Never add the two totals together. Count missing amounts separately. Group rupees in Indian notation. Exclude insurance cover. For example, a ₹71,000 renewal paid in March for April contributes to March paid and April scheduled.
- **Recurrence.** Create the first occurrence with its item. On completion or when the scheduled date passes, whichever comes first, generate one successor for fixed schedules. Lock the item and enforce unique sequence numbers. Catch up missed periods in bounded batches. Preserve overdue rows. Future amounts are estimates until confirmed. Never extend actual insurance coverage or mark a bill paid automatically.
- **Anchors.** Fixed monthly and yearly dates use the original anchor, clamping to the last valid day and restoring it later. A 29 February renewal falls on 28 February in ordinary years. Services default to actual completion plus interval. A late service stays overdue until done. Warranty and document expiries default to one-off.
- **Inbox.** Run Supabase Cron daily at 03:30 UTC to query due rows and write a job result even on quiet days. This is useful daily database activity. It cannot guarantee protection against free project pauses. Monitor missed runs and catch up on resume. Schedule at 09:00 IST, 7 days, 1 day and on the due date, with an extra 30-day alert for insurance and documents. For new items or outages send just the latest applicable reminder. Cancel obsolete jobs when dates change or items close. Restore the current inbox on sign-in and surface overdue items independently of jobs.
- **Push.** Request permission only on a user action. Use Web Push with VAPID, one delivery per device and a stable notification tag. Retry transient failures with bounded backoff, revoke expired endpoints and show generic text on the lock screen. [iOS/iPadOS 16.4+](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) requires a Home Screen web app. In-app reminders remain available if permission is denied.
- **Calendar.** Provide an all-day .ics file per occurrence with stable opaque UID, local date, next-day exclusive end and generic title. Export is a snapshot. Date changes require a new export and calendar apps may retain duplicates.

## Privacy and recovery

- Use TLS, secure cookie handling, origin checks for mutations and a restrictive content security policy. Keep secrets in server environment settings. Never cache authenticated pages, API responses or files in the service worker. Clear session state on logout and home switch.
- Encrypt policy numbers and covered names server-side with a maintained authenticated encryption library, unique nonces and a versioned key outside Postgres. Bind ciphertext to home, item and field. Decrypt only after a fresh RLS-authorised read. Recheck access for every reveal. Mask by default with full details available to all members. This protects database copies, not a compromised application server.
- Allow optional receipt and warranty JPEG/PNG images only, up to 2 MB each and 20 MB per home initially. Check decoded size, re-encode safely, remove EXIF and use random paths. Keep [Storage private with RLS](https://supabase.com/docs/guides/storage/security/access-control). Deny direct client object operations. Stream through a restricted server handler after checking metadata and membership under the caller's JWT. Never accept an arbitrary object path or publish a reusable link.
- Discard OCR input and drafts after review or cancellation. Keep personal data out of Gemini Free. Exclude payloads, document numbers, tokens, endpoints and invite URLs from logs, analytics and error reports.
- Retain saved data until deletion. Immediately hide deleted records, purge underlying objects within 24 hours with retries and flag overdue cleanup. Retain metering metadata for 90 days, then aggregate without user identifiers after settlement. Delete expired invitations and old inbox entries after 30 days. Document provider retention separately. Before pilot, test encrypted owner-controlled backups and restore, including key recovery and reapplying deletions.

## Wave 1 · build order and test plan

Work in order. A milestone closes only when its working result and checks are recorded. Use local Supabase, synthetic Indian bills and separate users in two homes. No paid API requests in tests.

| Issue | Working result | How to verify |
| --- | --- | --- |
| [W1.1 Install the phone app](https://github.com/mayank-hc/home-due/issues/1) | Ship a responsive Next.js shell, manifest, icons, offline notice and a CI check on a preview with synthetic data. | Run lint, type checks and a production build. Install on Android and iPhone, reload offline and inspect caches for private data. |
| [W1.2 Verified account access](https://github.com/mayank-hc/home-due/issues/2) | Build on W1.1 signup, email confirmation and the disposable-domain hook. Support persistent verified sign-in, device sign-out and password recovery by email code using Resend SMTP. | Check unconfirmed access, wrong passwords, bad codes, resend, session refresh, sign-out, origin validation and recovery isolation. |
| [W1.3 Create a home and invite family](https://github.com/mayank-hc/home-due/issues/3) | Create an Owner atomically, invite a Viewer or Editor by email, show a shared empty home and let the Owner change roles or remove a member. | Use pgTAP and two browser sessions for wrong addresses, replay, expiry, concurrent acceptance, stale sessions, cross-home reads, self-promotion and last-Owner protection. |
| [W1.4 Track household due dates manually](https://github.com/mayank-hc/home-due/issues/4) | Add, view, edit, complete and delete dated items under the role rules. Support each category with an initial occurrence and independent service schedules. | Run Playwright as all roles. Try direct database writes, mismatched home IDs and concurrent edits. Enter more than ten items with scanning off. |
| [W1.5 Share insurance and monthly totals](https://github.com/mayank-hc/home-due/issues/5) | Display all six insurance fields, upcoming and overdue dates and the monthly INR total. Refresh on focus and after changes. | Compare two members and an outsider. Test ₹5 lakh cover versus ₹71,000 premium, missing amounts, month boundaries, duplicate submissions and unauthorised decryption. |
| [W1.6 Automate recurrence and in-app reminders](https://github.com/mayank-hc/home-due/issues/6) | Generate next occurrences and personal inbox entries. Support read state, catch-up and rescheduling without losing overdue dates. | Freeze the clock across 31 January, 29 February and IST midnight. Replay missed and concurrent jobs, complete early and check that only one successor exists. |
| [W1.7 Deliver Web Push and calendar exports](https://github.com/mayank-hc/home-due/issues/7) | Enable device opt-in, generic alerts and one-time all-day calendar downloads. Keep the inbox usable without notification permission. | Test on installed iOS and Android, deny permission, expire a device, remove a member mid-queue and import the file into two calendars. Check dates and privacy. |
| [W1.8 Protect optional attachments](https://github.com/mayank-hc/home-due/issues/8) | Attach a private receipt or warranty image, open it as a member and remove it as Owner. Include storage ceilings and cleanup. | Test direct Storage access, malicious file types, oversize images, guessed paths, removal during download, deletion retries and abandoned uploads. |
| [W1.9 Scan bills within a shared budget](https://github.com/mayank-hc/home-due/issues/9) | Offer local text recognition and editable drafts. Add a server-only Gemini fallback with transactional limits, metering and review before save. | Use fixtures and a fake provider. Race 11 requests across homes, reject unsafe documents, replay keys, simulate timeouts and test IST reset. Assert no paid calls or cloud requests on successful OCR. |
| [W1.10 Validate the household pilot](https://github.com/mayank-hc/home-due/issues/10) | Deliver a release checklist, recovery instructions and a pilot report against the Stage 1 outcomes. Keep live rollout subject to working email and privacy checks. | Run full CI from a clean checkout, restore synthetic data, inspect logs and quotas, test account and home deletion, then observe five consenting households. Record failures and unrun tests explicitly. |

## Later milestones

| Milestone | Result | Acceptance test |
| --- | --- | --- |
| W2.1 Subscriptions | Track Netflix, broadband and gym plans, trials and cancellation dates. | Cancel a trial and confirm future charges disappear while history remains. |
| W2.2 Spend view | Filter scheduled and paid history by category and month. | Reconcile to Wave 1 totals across month boundaries and unknown amounts. |
| W2.3 Service contacts | Link home-scoped technicians to appliances. | Reuse one contact across two items and reject cross-home access. |
| W2.4 Emergency card | Show selected contacts and policy references after login. | Test opt-in fields, removed users and absence of lock-screen data. |
| W3.1 Appliance service suggestions | Offer editable intervals based on appliance records. | Verify dismissal and acceptance without changing unrelated dates. |
| W3.2 Monthly summary | Show an in-app household recap. | Replay month close and reconcile once against the spend view. |
| W3.3 AI cost dashboard | Give the project operator aggregate token, cost and reservation reporting. | Reconcile mock invoices and uncertain costs. Deny household roles access to platform data. |

## Release boundary

[W1.9](03-bill-scanning.md) is live with Gemini disabled. Approval extends through [W1.10](03-pilot.md) on a separate branch. Wait for explicit confirmation before merging it or starting later milestones. Five household observations are deferred. Keep wider rollout on hold pending the [release checks](03-pilot.md) and [recovery rehearsal](03-recovery.md). Owner-only deletion, separate scheduled and paid totals, reminder timings, renewal anchors and photo restrictions above are confirmed.

W1.10 adds an explicit ownership handover to an existing member. The former Owner becomes an Editor and pending invitations are revoked. Require the exact home name for handover or home deletion. Require the signed-in email for account deletion and resolve ownership of every home first. Shared items and photos stay under the current Owner. Keep the private scan totals without user identifiers and run daily invitation expiry and scan aggregation as described in the [pilot report](03-pilot.md).

W1.8 uses a private bucket, authorized server downloads and separate Supabase server credentials for the trusted preview branch and Production. Photo storage stops at 800 MB across homes. Pending and unpurged bytes count toward the limits. Only bill and service receipts and warranty photos are eligible.

The W1.7 production worker uses short-lived database tickets and a fixed HTTPS URL. Preview users can manually dispatch their own pending preview alerts. Device records are deleted on revocation, with pending deliveries removed by cascade. Keep setup and keys separate across environments.

W1.3 uses a private database key for invitation email digests and stores a masked hint (first character and domain) for pending invitations. Direct table access is denied. Scoped database functions check the verified account and current membership on each request. The initial sending limit is ten invitations per Owner per rolling hour across homes, including revoked invitations. This is separate from scanning limits.
