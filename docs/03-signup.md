# Stage 3 · W1.1 verified signup

W1.1 ends at **Email verified**. It uses a short-lived, in-memory Supabase client and signs out after verification. In [W1.2](03-account-access.md), choose **Create account** from the sign-in screen to open this flow.

## Hosted setup

1. Use the free Home Due Supabase project. For a fresh database only, run [the migration](../supabase/migrations/202612210001_signup.sql) once in SQL Editor. The initial hosted setup uses the dashboard, so reconcile migration history before a future CLI push. Do not run the migration twice.
2. After `npm ci`, run `npm run domains`. In Table Editor open public.blocked_domains and import the generated supabase/domains.csv into the empty table. Confirm 121,569 rows for this lockfile. The input comes from [disposable-email-domains](https://github.com/ivolo/disposable-email-domains), including wildcard roots. Review weekly for stale entries. Only trust a complete import. The hook refuses signup without the sentinel domain. The generated SQL seed replaces the list and is for disposable local databases only.
3. In Authentication → Auth Hooks, enable Before User Created with Postgres, public, check_signup_domain. Under Sign In / Providers enable email signup and Confirm email. Set a ten-character password minimum, eight-digit email OTP and 900 seconds expiry.
4. Under Authentication → Emails → SMTP Settings use HomeDue, no-reply@homedue.hostingcultures.com, smtp.resend.com, port 465 and username resend. Enter the [Resend sending key](https://resend.com/api-keys) only in the SMTP password field. Save. Then open Emails → Confirm sign up. Set the subject to “Verify your HomeDue email” and replace the body with [this HTML](../supabase/templates/confirmation.html). The template must include `{{ .Token }}` to send the numeric code.
5. Get the project URL and **publishable** key from the Supabase project overview. Place them in ignored .env.local using [.env.example](../.env.example) as the guide. Do not put secret keys, SMTP passwords or database credentials in client settings. No Gemini key is needed.

## Test on this computer

For the running preview, open [HomeDue on this computer](http://127.0.0.1:3010/). If the server has stopped, use Node 24 and npm in the project folder and run `npm run dev -- --hostname 127.0.0.1 --port 3010`. Restart after environment changes.

Use a fresh address each time. For Gmail, add a unique tag before the @, such as `yourname+homedue2@gmail.com`. This creates a separate HomeDue account while email arrives in your normal inbox. The original test account uses a generated password. For your own account choose a password you can keep.

- Confirm that a password under ten characters fails locally. After checking the hook is active, try a synthetic address under mailinator.com using a throwaway test password. Expect a permanent email warning and no email or account.
- Click **Send verification code**. Leave that tab open. Check Authentication → Users for the unconfirmed account. Look for **Verify your HomeDue email** from no-reply@homedue.hostingcultures.com. Enter the eight digits in HomeDue within 15 minutes and press **Verify email**. Expect **Email verified** and a confirmation timestamp in Supabase. To check resend, wait for the cooldown and use the newest code. Never share passwords or codes.
- Install the PWA from an HTTPS preview or localhost in a supported browser. Run `npm run build` and `npm start` for production mode. Load once online, then reload offline. Expect an offline message. Only that static page is cached.
- For repeatable offline checks run `npm test` for the embedded PostgreSQL hook tests and `npm run test:e2e` for simulated Auth responses in Chromium. Install the browser with `npx playwright install chromium --only-shell`. Run `npm run lint` and `npm run typecheck` too. The browser tests use a loopback test endpoint and no real inbox.
- For the full local Supabase stack use Docker, `npm run domains`, `npx supabase start` and `npx supabase test db`. Use local project values and the local inbox URL printed by the CLI for a separate local test. Do not reset hosted data.
