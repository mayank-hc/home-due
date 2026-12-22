# W1.6 · Rollover and personal reminders

Use a separate test home with fictional data. Preview and production share Supabase. Enabling rollover applies to everyone in that home and persists across sessions. The previous app shows only the first date. Avoid insurance tests across environments because their encryption keys differ.

1. In the preview sign in as Owner, create a test home and choose **Enable rollover**. Editors and Viewers cannot enable it.
2. Add a bill due yesterday, ₹500, repeating every month. Look for yesterday under Overdue, next month under Upcoming with a ₹500 estimate, and a due date alert under My reminders. Reload twice. Each date should appear once.
3. Choose **Mark read** and refresh. Your read state persists. A second member still sees an unread reminder. A Viewer can mark their own reminder read.
4. Mark the overdue bill done with ₹475 paid today. Its alert disappears. Confirm the existing next date stays single. Complete that date early to see one more month, then edit the latest date to change the schedule. Earlier dates retain their payments. Title, category and policy details belong to the series.
5. Add a service due yesterday repeating every three months. It stays overdue until marked done. Its next date is three months from today in IST.
6. Add a one-time document due in 29 days. Check the 30-day alert. Move its expiry 60 days out and check that the old reminder disappears. Delete the fictional series as Owner to clear all its dates and payments.

## Operations

Apply the two ordered migrations after insurance. Only Owners can turn on rollover for a home. Keep this gate during preview and review activation for existing homes before release. A daily pg_cron job named `homedue-daily` calls the private worker at 03:30 UTC. Check `cron.job_run_details` for failures and `homedue_private.daily_runs` for successful runs including quiet days. The dashboard also catches up on open. Each pass adds at most 36 dates per series. Very old schedules may take several passes. Reminders expire after 30 days. Overdue items remain until completed or deleted. No actual payments, renewals, browser push or calendar events are initiated.
