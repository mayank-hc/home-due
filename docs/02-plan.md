# HomeDue · Stage 2 plan

[Stage 1](01-understand.md) defines the household needs. This is a proposal for a personal, non-commercial pilot. Implementation waits for approval. The first useful release should let a family track everything manually even when email delivery, push or scanning is unavailable to an already signed-in member.

## Stack and free limits

| Choice | Reason and boundary |
| --- | --- |
| Next.js App Router, React, strict TypeScript, CSS Modules | One project for phone screens and server routes. Use a web manifest and a small service worker for installation, push and an offline notice. Private data requires a connection. |
| [Vercel Hobby](https://vercel.com/pricing) | Host previews and the personal pilot on the included domain. Reassess eligibility before commercial use. Keep previews isolated from production credentials. |
| [Supabase Free](https://supabase.com/pricing) | Auth, Postgres and private Storage share an identity and permission model. Plan around 500 MB database, 1 GB files, 50,000 monthly active users and possible pause after a week of inactivity. A paused project can miss reminders. |
| [Supabase Cron](https://supabase.com/docs/guides/cron) and Web Push | Postgres owns the reminder schedule. A small authenticated worker sends notifications, without a separate queue subscription. |
| [Supabase Auth hooks](https://supabase.com/docs/guides/auth/auth-hooks) and [Resend Free](https://resend.com/docs/knowledge-base/account-quotas-and-limits) | Send account and invitation mail over HTTPS only. Share 100 emails/day and 3,000/month across flows. [Resend requires a verified domain](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain) beyond self-testing. Use an existing domain or keep delivery in test mode until available. |
| [Tesseract.js](https://github.com/naptha/tesseract.js) and optional [OpenAI GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna) | Run text recognition on the phone for free. The low-cost model supports structured extraction if spending is approved. Default monthly API limit **US$0**, with no live key. |
| npm, Vitest, pgTAP, Playwright, GitHub Actions | One lockfile, quick domain tests, real database policy tests and phone-sized end-to-end tests using synthetic data. |

Review quota dashboards weekly during the pilot, including bandwidth and function invocations. At 80% investigate usage, reduce nonessential jobs and pause new uploads before exhausting storage. Never auto-upgrade. Manual entry has no product quota. Free infrastructure has finite capacity and no guaranteed reminder delivery.

## Architecture

~~~mermaid
flowchart TD
  P[Installed PWA] -->|HTTPS session| N[Next.js on Vercel]
  P -->|Local OCR and ICS export| D[Device]
  N -->|Sign in and verify| A[Supabase Auth]
  A -->|Signed email hook| N
  N -->|Account and invite mail| E[Resend HTTPS]
  N -->|User JWT and restricted functions| B[(Postgres with RLS)]
  N -->|Authorised file stream| S[Private Storage]
  B -->|Cron and queued work| W[Authenticated push worker]
  W -->|Web Push| P
  N -.->|Approved budget and consent| O[OpenAI]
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
| attachments | id, home_id, item_id, object_key unique, media_type, bytes, uploaded_by, state, purge_after. Private bytes in managed storage.objects, separate from metadata. |
| notifications | id, home_id, occurrence_id, user_id, due_snapshot, offset_days, deliver_at, read_at, cancelled_at. Unique recipient, occurrence, due snapshot and offset. |
| push_subscriptions | id, user_id, endpoint_hash unique, encrypted_endpoint_and_keys, revoked_at. One registration per browser profile. |
| push_deliveries | (notification_id, subscription_id), state, attempts, lease_until, retry_at, last_error_code. Match recipient and device owner. |
| scan_months | (user_id, month_ist), held, used. Nonnegative counts with held + used at most 10. Shared across homes. |
| ai_months | month_ist (key), cap, reserved, spent. One global budget per month. Missing configuration disables calls. |
| scan_events | id, user_id, home_id, month_ist, request_key, state, model, price_version, max_cost, input_tokens, cached_tokens, output_tokens, cost, provider_request_id, started_at, settled_at. Unique user and request key. No bill contents. |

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
3. Verify signatures and freshness on the Send Email hook. Send confirmation and recovery via Resend HTTPS. Restrict redirect origins, rate-limit by address and IP, use generic responses and never log codes. No SMTP, WhatsApp or reminder email.
4. Show the Owner exactly what will be shared. Send a single-use random invite by HTTPS email, store only its hash and a keyed digest of the normalised address. Expire after 48 hours. Require explicit acceptance by the matching verified account. Lock and consume the invite and insert membership together. Link previews must never accept an invitation.

## Scanning and the hard spending limit

**Free path.** An Owner or Editor chooses a bill image. Decode and crop on the device, strip metadata and run local OCR in a worker. Parse likely issuer, rupee amount and date into an editable draft. This path makes no AI API request and consumes no cloud allowance. If recognition fails, keep the manual form available. Show the distinction in the UI.

**Optional AI path.** Only after budget approval, show what text would leave the device, remove identifiers locally and require consent. Send bounded, redacted OCR text only. Never send identity documents, policies or raw images. Treat text as untrusted data, disable tools, validate structured output and flag uncertain or ambiguous dates. Require review before saving through the normal item permissions. No automatic attachment.

1. Validate session, role, payload size and idempotency key. Use database time for the IST month. Pin the model and price schedule. Bound the complete input including schema and instructions, set a maximum output including reasoning and disable automatic SDK retries. Fail closed if pricing or the token bound is unknown.
2. In one transaction lock the global month then the user month in that order, creating rows safely. Replays return existing status. Refuse if held + used is 10 or spent + reserved + worst-case request cost exceeds cap. Otherwise reserve one slot and the rounded-up worst cost and insert a scan event. No provider call before commit.
3. A single worker claims the request once. Release a proven pre-dispatch failure. At dispatch turn held into used. A dispatched failure counts toward ten. Never retry an ambiguous dispatch. Reject stale reservations across a month boundary and reserve anew before sending. Attribute usage to dispatch month.
4. Settle once against returned usage, charging cached and uncached input and output at their respective rates. Replace the reservation with actual cost atomically. Keep unknown costs fully reserved through reconciliation. Record unknown tokens as null. A response arriving after removal must not expose results. Stop all calls on accounting anomalies.
5. Use a dedicated server key and project, with no other callers. The hard cap covers HomeDue requests, excluding unrelated account usage, taxes and exchange rates. At $0 omit the key and reject every cloud call. Provider alerts are secondary. No user override or paid fallback.

**Example for review.** At [listed Luna rates](https://developers.openai.com/api/docs/models/gpt-6-luna) of $0.10 per million input and $0.50 per million output tokens, 2,000 ordinary input and 300 output tokens cost $0.00035. Reserve at the highest applicable rate including any cache writes, rounding up. Recheck rates and availability before enabling. No budget has been authorised.

## Dates, totals and reminders

- **Dashboard.** Show scheduled spend for the IST calendar month as the sum of known non-skipped amounts due, including completed ones once. Show paid separately by payment date. Never add the two totals together. Count missing amounts separately. Group rupees in Indian notation. Exclude insurance cover. For example, a ₹71,000 renewal paid in March for April contributes to March paid and April scheduled.
- **Recurrence.** Create the first occurrence with its item. On completion or when the scheduled date passes, whichever comes first, generate one successor for fixed schedules. Lock the item and enforce unique sequence numbers. Catch up missed periods in bounded batches. Preserve overdue rows. Future amounts are estimates until confirmed. Never extend actual insurance coverage or mark a bill paid automatically.
- **Anchors.** Fixed monthly and yearly dates use the original anchor, clamping to the last valid day and restoring it later. A 29 February renewal falls on 28 February in ordinary years. Services default to actual completion plus interval. A late service stays overdue until done. Warranty and document expiries default to one-off.
- **Inbox.** Cron checks every 15 minutes for due work. Schedule at 09:00 IST, 7 days, 1 day and on the due date, with an extra 30-day alert for insurance and documents. For new items or outages send just the latest applicable reminder. Cancel obsolete jobs when dates change or items close. Restore the current inbox on sign-in and surface overdue items independently of jobs.
- **Push.** Request permission only on a user action. Use Web Push with VAPID, one delivery per device and a stable notification tag. Retry transient failures with bounded backoff, revoke expired endpoints and show generic text on the lock screen. [iOS/iPadOS 16.4+](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) requires a Home Screen web app. In-app reminders remain available if permission is denied.
- **Calendar.** Provide an all-day .ics file per occurrence with stable opaque UID, local date, next-day exclusive end and generic title. Export is a snapshot. Date changes require a new export and calendar apps may retain duplicates.

## Privacy and recovery

- Use TLS, secure cookie handling, origin checks for mutations and a restrictive content security policy. Keep secrets in server environment settings. Never cache authenticated pages, API responses or files in the service worker. Clear session state on logout and home switch.
- Encrypt policy numbers and covered names server-side with a maintained authenticated encryption library, unique nonces and a versioned key outside Postgres. Bind ciphertext to home, item and field. Decrypt only after a fresh RLS-authorised read. Recheck access for every reveal. Mask by default with full details available to all members. This protects database copies, not a compromised application server.
- Allow optional receipt and warranty JPEG/PNG images only, up to 2 MB each and 20 MB per home initially. Check decoded size, re-encode safely, remove EXIF and use random paths. Keep [Storage private with RLS](https://supabase.com/docs/guides/storage/security/access-control). Deny direct client object operations. Stream through a restricted server handler after checking metadata and membership under the caller's JWT. Never accept an arbitrary object path or publish a reusable link.
- Discard OCR input and drafts after review or cancellation. Disable provider response storage and explain [OpenAI retention](https://platform.openai.com/docs/guides/your-data) before consent. Default abuse monitoring may retain content for up to 30 days. Exclude payloads, policy data, tokens, endpoints and invite URLs from logs, analytics and error reports.
- Retain saved data until deletion. Immediately hide deleted records, purge underlying objects within 24 hours with retries and flag overdue cleanup. Retain metering metadata for 90 days, then aggregate without user identifiers after settlement. Delete expired invitations and old inbox entries after 30 days. Document provider retention separately. Before pilot, test encrypted owner-controlled backups and restore, including key recovery and reapplying deletions.

## Wave 1 · build order and test plan

Work in order. A milestone closes only when its working result and checks are recorded. Use local Supabase, synthetic Indian bills and separate users in two homes. No paid API requests in tests.

| Issue | Working result | How to verify |
| --- | --- | --- |
| [W1.1 Install the phone app](https://github.com/mayank-hc/home-due/issues/1) | Ship a responsive Next.js shell, manifest, icons, offline notice and a CI check on a preview with synthetic data. | Run lint, type checks and a production build. Install on Android and iPhone, reload offline and inspect caches for private data. |
| [W1.2 Verify accounts and reject disposable email](https://github.com/mayank-hc/home-due/issues/2) | Connect Supabase Auth and both hooks. A verified user can sign in, recover access and sign out. Test locally with a captured HTTPS payload before enabling live mail. | Exercise the Auth API directly for blocked subdomains, mixed case, unconfirmed access, expired codes, address changes and forged hooks. Verify delivery to a second inbox when a domain is available. |
| [W1.3 Create a home and invite family](https://github.com/mayank-hc/home-due/issues/3) | Create an Owner atomically, invite a Viewer or Editor by email, show a shared empty home and let the Owner change roles or remove a member. | Use pgTAP and two browser sessions for wrong addresses, replay, expiry, concurrent acceptance, stale sessions, cross-home reads, self-promotion and last-Owner protection. |
| [W1.4 Track household due dates manually](https://github.com/mayank-hc/home-due/issues/4) | Add, view, edit, complete and delete dated items under the role rules. Support each category with an initial occurrence and independent service schedules. | Run Playwright as all roles. Try direct database writes, mismatched home IDs and concurrent edits. Enter more than ten items with scanning off. |
| [W1.5 Share insurance and monthly totals](https://github.com/mayank-hc/home-due/issues/5) | Display all six insurance fields, upcoming and overdue dates and the monthly INR total. Refresh on focus and after changes. | Compare two members and an outsider. Test ₹5 lakh cover versus ₹71,000 premium, missing amounts, month boundaries, duplicate submissions and unauthorised decryption. |
| [W1.6 Automate recurrence and in-app reminders](https://github.com/mayank-hc/home-due/issues/6) | Generate next occurrences and personal inbox entries. Support read state, catch-up and rescheduling without losing overdue dates. | Freeze the clock across 31 January, 29 February and IST midnight. Replay missed and concurrent jobs, complete early and check that only one successor exists. |
| [W1.7 Deliver Web Push and calendar exports](https://github.com/mayank-hc/home-due/issues/7) | Enable device opt-in, generic alerts and one-time all-day calendar downloads. Keep the inbox usable without notification permission. | Test on installed iOS and Android, deny permission, expire a device, remove a member mid-queue and import the file into two calendars. Check dates and privacy. |
| [W1.8 Protect optional attachments](https://github.com/mayank-hc/home-due/issues/8) | Attach a private receipt or warranty image, open it as a member and remove it as Owner. Include storage ceilings and cleanup. | Test direct Storage access, malicious file types, oversize images, guessed paths, removal during download, deletion retries and abandoned uploads. |
| [W1.9 Scan bills within a shared budget](https://github.com/mayank-hc/home-due/issues/9) | Offer local text recognition and editable drafts. Add a disabled-by-default OpenAI adapter with transactional limits, metering and review before save. | Use fixtures and a fake provider. Race 11 requests across homes, race users for the last budget unit, replay keys, simulate timeouts and test IST reset. Assert zero paid calls at $0. |
| [W1.10 Validate the household pilot](https://github.com/mayank-hc/home-due/issues/10) | Deliver a release checklist, recovery instructions and a pilot report against the Stage 1 outcomes. Keep live rollout subject to working email and privacy checks. | Run full CI from a clean checkout, restore synthetic data, inspect logs and quotas, test account and home deletion, then observe five consenting households. Record failures and unrun tests explicitly. |

## Later milestones

| Milestone | Result | Acceptance test |
| --- | --- | --- |
| W2.1 Subscriptions | Track household recurring plans, trials and cancellation dates. | Cancel a trial and confirm future charges disappear while history remains. |
| W2.2 Spend view | Filter scheduled and paid history by category and month. | Reconcile to Wave 1 totals across month boundaries and unknown amounts. |
| W2.3 Service contacts | Link home-scoped technicians to appliances. | Reuse one contact across two items and reject cross-home access. |
| W2.4 Emergency card | Show selected contacts and policy references after login. | Test opt-in fields, removed users and absence of lock-screen data. |
| W3.1 Appliance service suggestions | Offer editable intervals based on appliance records. | Verify dismissal and acceptance without changing unrelated dates. |
| W3.2 Monthly summary | Show an in-app household recap. | Replay month close and reconcile once against the spend view. |
| W3.3 AI cost dashboard | Give the project operator aggregate token, cost and reservation reporting. | Reconcile mock invoices and uncertain costs. Deny household roles access to platform data. |

## Owner decisions before implementation

Confirm the email domain, local versus paid scanning and failure counting, role and retention defaults, monthly totals, recurrence and reminder timing above. Confirm that subscriptions means household recurring expenses. Selling HomeDue plans would require a separate hosting and billing review.
