# HomeDue recovery drill

Use this guide with the [pilot release checklist](03-pilot.md). The hosted preview and production share one database. Neither is a recovery sandbox.

## Repeat the safe drill

Use a clean checkout with Node 24 and npm. Run `npm ci` and `npx vitest run tests/pilot.test.ts`. No linked database, production credentials or Docker are needed. Inspect both results. The test uses in-memory PGlite with synthetic Auth records and fixture-only keys. No archive or key is written to disk.

1. Create a home with three roles and an encrypted fictional policy. Capture a database snapshot, encrypt the archive separately and delete a Viewer after the snapshot.
2. Reject a damaged archive. Open the intact snapshot in a fresh instance. Replay the deletion twice before allowing access. Confirm the Viewer and membership are gone.
3. Reject the wrong policy key. Recover the original fixture key, then read the policy as the surviving Editor. Verify the due date and premium.
4. In a separate test, deny direct home deletion by each role. Verify that deleting referenced users fails. Remove only the synthetic target home as the database administrator. Confirm memberships, invitations, items, occurrences and attachment metadata disappear, one purge task remains, the former Editor can be deleted and the other home survives.

A passing drill covers database behaviour. It does not recover hosted Auth, deliver mail, restore stored image bytes, retrieve real keys from a password manager or prove that a purge worker deleted a file.

## Restore private photo bytes and rows in CI

After pgTAP and before concurrency fixtures, GitHub Actions runs `scripts/test-pilot-restore.mjs` on a disposable hosted runner. It requires an empty set of fixture tables and uses the runner's local Supabase container and loopback Storage API. It never uses the linked database. Keep the runner free of production secrets.

The job creates a synthetic Auth record, household and bill, uploads a private JPEG and stores its metadata. It encrypts a scoped data-only pg_dump and the downloaded bytes separately in memory. It then exercises the deletion functions, checks purge debt, removes the object and confirms it cannot be downloaded. After restoring both, it checks authorized bill access, amount, object path and exact bytes. Finally it replays the deletion and checks the fixture tables are empty. The script acknowledges the synthetic purge directly after removing the file. Production relies on the cleanup worker.

A green run proves the synthetic recovery path in CI. It does not restore a managed Supabase snapshot, test the owner's production key backup or demonstrate recovery of live sessions. Do not run this script against a hosted customer database.

## Hosted rehearsal follow-up

See the [hosted drill results](03-pilot.md). For a new rehearsal, verify an empty target with its own project ID and no live callback jobs. Restore the disposable-domain seed before testing role access. The fixture uses the blocklist sentinel. A real recovery needs the full reviewed list. After a timeout check for committed data before retrying. Check both attachment metadata and private Storage. A privileged read may still return bytes immediately after removal. Retry verification and investigate persistent access. Record the result and verify the project name and ID before authorized teardown.

## Before accepting live pilot data

- Agree on acceptable data loss and downtime with the owner. Record a recovery contact, snapshot frequency and expiry. Keep an owner-controlled encrypted copy outside the project. Test readability before depending on it.
- Inventory the release commit, schema, Auth configuration, roles, RLS, functions, cron jobs, bucket rules and object inventory. Back up database data and private object bytes together at a consistent cutoff. Include the encryption versions required by every retained policy. Keep key backups separately in the owner's password manager. Do not put secrets, exports, object paths or customer data in Git, issues or support chat.
- Maintain a restricted deletion and revocation record independent of backups. Include time, scope and minimal opaque identifiers. Without a reliable record, keep a restored copy isolated until reconciliation. Do not reinstate revoked access from a snapshot.
- Demonstrate recovery using synthetic data in an isolated environment with outbound mail, push, AI and scheduled production callbacks blocked. A hosted rehearsal needs separate authorization before provisioning resources. Never use a shared preview for this step.

## Incident procedure

1. Pause writes and dispatchers, record the affected interval and preserve the last consistent state. For a UI-only regression, redeploy the last known compatible app revision after checking schema compatibility. A Vercel rollback cannot undo database writes.
2. Confirm the target is isolated and empty. Verify archive integrity, release and key versions. Stop on any mismatch. Rebuild required extensions, roles and schema before importing data in dependency order. Restore private objects and check their inventory against attachment metadata. Reconcile migration history before any bulk CLI push. The shared installation has SQL applied outside CLI history.
3. Replay later deletions, removals and invite revocations while access is closed. Reconcile pending purges and remove orphaned objects. Invalidate stale sessions and delivery tickets. Check that invalidated devices and expired invitations cannot regain access. Never disable foreign keys to force an account deletion.
4. Compare aggregate counts, IST totals, unread reminders and upcoming dates with the cutoff. Verify policy reveal with the correct environment key, denial to removed members and private photo access. Review overdue schedules before resuming workers to prevent duplicate reminders. Confirm email delivery using an authorized test inbox.
5. Record elapsed recovery time, unrecovered interval and discrepancies. Obtain owner approval before reconnecting traffic. Resume workers one at a time and check job results, authentication, errors and delivery counts. If validation fails, keep the restored environment isolated and retain the prior good copy. Expire temporary copies and credentials under the agreed retention policy.
