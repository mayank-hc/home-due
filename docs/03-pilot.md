# HomeDue household pilot · Wave 1

**Hold wider rollout.** [Issue #10](https://github.com/mayank-hc/home-due/issues/10) covers validation. No households were recruited or observed. The owner deferred observations. This report separates engineering checks from the [Stage 1 outcomes](01-understand.md). The PR now includes Home and account settings. Production still runs W1.9.

## Release checklist

- [x] Production revision 26ba9c1 serves the W1.9 scanner. Both synthetic files produced INR 1,250.50 due 25 Dec 2030 with a simulated session using the live assets. The owner previously verified preview editing, persistence and Viewer restrictions.
- [x] Run the [isolated recovery and deletion drills](03-recovery.md). Test existing restrictions, preserve a second home and check the photo purge queue. No real records were deleted.
- [x] Review aggregate scheduled job results, storage limits, scan activity and application logging. See the snapshot below.
- [ ] Require both clean GitHub Actions runs and the preview deployment on the revision being released. Check lint, typecheck, Vitest, production build, phone-sized Chromium, clean Supabase migrations, pgTAP and all three concurrency scripts. Block on any failure.
- [ ] Reconfirm fresh signup verification, password recovery and a family invitation with authorized test inboxes. Check destination host, expiration, one-time use and removal. Earlier owner checks covered production account recovery and preview invitations. No new live mail was sent in this drill.
- [ ] Recheck signed-in production insurance reveal and photo upload, refresh, view and removal using fictional data. Those production checks were parked. Test a revoked session, a shared device after logout and the installed app on a phone. Confirm no private lock-screen content or cached private responses.
- [ ] Resolve deletion and retention gaps below. Rehearse hosted backup recovery with separate keys and object bytes. Confirm owner recovery access before admitting real households.
- [ ] Check Vercel usage and redacted runtime errors, Resend send limits and failures, Supabase bandwidth and Auth usage. Confirm current headroom before invitations and weekly thereafter. Investigate at 80% of any limit. Pause nonessential traffic before exhaustion and keep paid upgrades disabled.
- [ ] Obtain owner approval and each participant's consent before the five-household trial. Keep Gemini off. Reassess rollout against observed outcomes.

## Production snapshot

Read-only aggregate checks on 23 Dec 2026 at approximately 10:21 IST. The preceding 24-hour query found the following retained records. Counts do not establish a full day of uptime or successful end-device delivery.

| Scheduled job | Runs | Failed |
| --- | ---: | ---: |
| Daily rollover | 1 | 0 |
| Push | 822 | 0 |
| Photo cleanup | 80 | 0 |

All three were active. Retained HTTP errors and overdue photo purges were zero. No Auth audit entries were available in that window. The source review found no console or logger calls in src. This does not verify provider log redaction. Browser dashboard access was unavailable for the provider checks above.

Database size was 22,976,179 bytes against the plan's 500 MB planning allowance. The private bucket held zero bytes. Photo reservations including purge debt were zero against 20 MB per home and 800 MB overall. No ordinary public table lacked RLS. There were zero scan workers and events. Local OCR remains unlimited. The cloud budget is zero.

## Follow-up on PR #20

The owner verified manual entry and discovery within 60 seconds, Editor changes in both profiles, Viewer restrictions and inbox and calendar access with alerts off. This is one preview rehearsal. The five-household study remains deferred.

### Ownership and account deletion

The existing database enforces one Owner per home. Under **Home and account settings**, an Owner can hand over to a verified existing member by selecting their address and typing the current home name. The former Owner becomes an Editor. Pending invitations are revoked. The new Owner can remove the former Owner. Check the recipient carefully before confirming.

Only the Owner can permanently delete a home. Exact home name confirmation is checked by both the UI and database for the selected home ID. Household records, access and photo metadata disappear in the transaction. Object deletion uses the purge queue, with immediate cleanup when the deployment has a storage credential and a ten-minute scheduled retry. Pending uploads can wait 15 minutes. Check purge debt before claiming physical removal. Downloads and calendar copies outside HomeDue cannot be recalled.

Account deletion requires typing the signed-in email. Hand over or delete every owned home first. Shared items and finished photos stay with each current Owner, including items authored before membership removal. Creator and uploader references now identify the custodian after deletion. Pending uploads, invitations to or from the account and its memberships are removed. Auth session and push records cascade. Identifying scan rows are rolled into totals on erasure. Do not use real accounts for rehearsal.

### Daily retention

| Job | Time IST | Behaviour |
| --- | --- | --- |
| homedue-expire-invites | 01:40 | Remove invitation rows 30 days after expiry, including previously accepted or revoked rows. Access already expires at the invitation deadline. |
| homedue-scan-totals | 01:50 | Move events into private totals after 90 days from settlement or dispatch for abandoned requests. Remove old per-user counter months once entirely outside the window. |

The tally trigger runs once per deleted event, in the same transaction, including account cascades. Totals group by IST month, environment, model and outcome. They contain counts, sums of known token usage and cost, plus an incomplete-usage count. They have no user, home or request IDs. Unknown dispatch outcomes remain distinct. Gemini is off.

### Browser checks on the preview

1. Use only disposable verified test accounts and a uniquely named fictional home. Preview and production share account and household data. Deleting an account affects both. If you have no disposable account, cancel before final account confirmation.
2. Create a bill, invite a second tester and wait for acceptance. Have the Editor add another bill. Confirm that the Editor has no transfer or home deletion control.
3. As Owner open **Home and account settings → Delete account**. Check that the home is listed as blocking deletion. Cancel. Open **Transfer ownership**, choose the member and check that a wrong name disables confirmation. Type the correct home name and confirm.
4. Refresh both sessions. Check the new Owner controls and former Owner's Editor access. Delete the former Owner's disposable account with the exact email. Verify sign-out and denied subsequent login. The new Owner should still see the bill.
5. As new Owner select **Delete home**. Try a wrong name, cancel, then repeat with the exact name. Refresh. Confirm only the test home disappeared. Exercise transfer and account deletion separately from real household data.

### Production privacy recheck

Anonymous requests on the live domain returned 401 for the home list, policy reveal and photo open. Session status returned no email. Scan status returned disabled. All five responses were private and no-store. The deployed service worker matched the reviewed file, which caches only the offline page and uses generic notification text. In fresh Chromium, Cache Storage held only /offline.html. Disconnecting the browser and reloading displayed the generic offline page. No signed-in result is inferred from these checks.

### Recovery and automation evidence

[Push CI](https://github.com/mayank-hc/home-due/actions/runs/51256480427) and [PR CI](https://github.com/mayank-hc/home-due/actions/runs/51256490061) passed for ea87b1f on 23 Dec 2026. Both used clean hosted runners. The [recovery drill](03-recovery.md) restored encrypted pg_dump data and a private JPEG on the runner's disposable Supabase instance, checked the authorized amount and compared the exact bytes, then replayed deletion. The separate policy recovery drill exercised correct and incorrect test keys. All 68 pgTAP assertions passed, including both cron registrations and actual self-deletion from the synthetic Auth table. Aged fixtures demonstrated threshold handling, incomplete token counts, retry safety and accounting on deletion.

A managed Supabase recovery rehearsal remains outstanding. The shared production project is unsuitable as a restore target. The signed-in photo, insurance, scanner, notification delivery, revocation and device checks remain unconfirmed for production. Preview observations and anonymous requests cannot establish those outcomes.

## Initial findings before remediation

The following findings describe the original W1.9 assessment. The changes above address the code gaps on the draft branch.

**Deletion.** Direct home deletion is denied to all client roles. W1.9 has no owner-facing deletion workflow. The synthetic administrative cascade removed only the target home and enqueued a photo purge. A Viewer without dependent records could be deleted. A home creator and an Editor who authored an item were blocked by foreign keys. Invitations also reference their creator. Decide how to transfer or close owned homes and preserve shared records without retaining departed account identifiers. Require explicit ownership checks, revocation, verified physical purge and a deletion replay record before promising erasure. Do not delete shared items to work around these constraints.

**Retention and recovery.** No invitations expired over 30 days ago, inbox entries older than 30 days or scan events older than 90 days were present. The original migrations cleaned up old notifications. The follow-up adds invitation and scan retention with aged-data tests. Keep cloud usage off. Test key retrieval, hosted Auth and Storage recovery separately. Preview shares production data and uses distinct encryption keys. Use only fictional data in dedicated test homes and clean up within the same environment.

## Browser rehearsal and Stage 1 report

Use two separate browser profiles and a fictional test home with the necessary roles. Do not collect passwords, addresses, codes, screenshots, policy numbers or files. Stop if anyone sees another home's data. For a timed trial, read only the task, start on the dashboard and give no hints. Record assistance separately.

| Task | Expected result | Evidence so far |
| --- | --- | --- |
| Enter a bill manually and find what is due next | At least four of five households finish both steps in under 60 seconds unaided | Manual entry tested. No timed observations |
| Two members independently read the next renewal and scheduled total. An Editor changes the premium. Refresh both profiles and try editing as Viewer | Both report the same renewal and revised total. Viewer has no edit controls. Cover is excluded from spend | Role and money tests plus earlier preview checks. Independent household comparison pending |
| Complete a yearly renewal and refresh twice. Leave an unrelated overdue bill open | One next occurrence and the overdue bill stays visible | Automated rollover and retry tests. Do not trigger production cron manually |
| Scan the fictional [bill](03-bill-scanning.md), cancel, then add a bill manually | Local OCR leaves quota untouched. In isolated CI only, ten cloud dispatches succeed, the eleventh is refused and a second member retains an allowance | Synthetic quota race and provider tests. Live Gemini intentionally disabled |
| Turn device alerts off, open an existing reminder, export its calendar file and remove the test member as Owner. Refresh their session | Correct all-day date, inbox available without push, no further home access after removal | Earlier preview checks and access tests. Combined household trial pending |

**Observation record.** Zero of five households observed. Leave results unscored until consent and testing. Keep only nonidentifying trial codes in a restricted worksheet outside Git. For each trial record elapsed seconds, assistance, agreement before and after editing, recurrence, calendar date, removal denial and any failed step. Use “unrun” when a prerequisite is missing. Publish aggregate counts only. Pause immediately on a privacy failure and repeat affected tasks after remediation.
