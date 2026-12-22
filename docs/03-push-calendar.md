# W1.7 · Device alerts and calendar

## Browser walkthrough

1. Use a test home with rollover enabled. Choose an open item and select **Add to calendar**. Import the file into two calendar apps. Expect one private, all-day **HomeDue reminder** on the displayed date. No bill title, policy, amount or home name should appear. Changing the date requires another export. Remove outdated entries in your calendar.
2. Choose **Enable device alerts**. Decline permission once. Check that My reminders and Mark read still work. Reset site permissions in browser settings.
3. On Android use Chrome. On iPhone or iPad install HomeDue with Add to Home Screen and launch from that icon. Allow notifications on each device. Alerts apply to the signed-in account across its enabled homes. The browser may require its own OS permission.
4. After opting in, add a fictional bill due tomorrow after 9 am IST, or due today before 9 am IST. Leave its new reminder unread. On preview choose **Send pending preview alerts**. Production dispatch runs automatically. Check for generic text on the lock screen. Tap the alert to open HomeDue. Repeating the send should not duplicate a successful delivery.
5. Choose **Turn off device alerts** or sign out. Add another item from a second device. Confirm the first device no longer receives alerts. Previously delivered notifications and imported files cannot be recalled.

## Deployment

- Apply `202612240001_push.sql` then `202612240002_push_cron.sql` after W1.6. The first migration registers verified devices and queues deliveries for fresh notifications. The second uses pg_net and pg_cron. No service role key is needed.
- Configure **PUSH_CONFIG** as server-only JSON in Vercel. Generate separate values for the trusted preview branch and Production. Use the installed web-push package’s generateVAPIDKeys() for publicKey and privateKey, plus 32 random bytes encoded as 64 hex characters for encryptionKey. Keep values in a password manager. Redeploy the relevant branch after changing settings. Rotation requires device registration again. Only the public VAPID key reaches the browser.
- The production cron checks every minute and calls the fixed production URL only for queued work using a random ticket valid for 90 seconds. Up to ten devices are leased per invocation. The worker checks current membership, date and unread status again before sending. Failed transient deliveries retry after 5, 15 and 60 minutes. Expired devices are removed. A stable notification tag reduces duplicate alerts after interrupted sends. Push delivery depends on the device and provider.
- Preview uses an authenticated manual send for the current user’s preview devices. This keeps the production worker independent of preview protection. Existing reminders are not replayed when a new device joins. Alerts older than 24 hours stay in the inbox only. Check cron.job_run_details and aggregate delivery states without copying endpoints, tickets or personal information into logs.
