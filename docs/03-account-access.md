# Stage 3 · W1.2 account access

## Browser walkthrough

Open [the local Milestone 2 build](http://127.0.0.1:3020/). To restart from this branch, use Node 24, run `npm ci` and `npm run build`, then `npm start -- --hostname 127.0.0.1 --port 3020`. The local environment needs the two public Supabase variables from [.env.example](../.env.example).

1. Use a verified HomeDue account. If you need one, choose **Create account**, complete [email verification](03-signup.md) and return to sign-in.
2. Select **Forgot password?**, enter the verified email and select **Send reset code**. The page gives the same instructions for an unknown address.
3. Find **Reset your HomeDue password** in the inbox. Enter its eight digits within 15 minutes and choose a new password of 10–72 characters. Repeat it and click **Update password**. If necessary, wait for the cooldown and select **Resend code**. Use only the newest code.
4. Expect **Password updated** and a fresh sign-in form. The old password should fail. Sign in with the new one. Expect **You’re signed in** and your verified email. Reload and confirm the same account remains visible.
5. Click **Sign out** and reload. Expect **Welcome back**. Another device’s independent session is outside this sign-out operation. Do not share credentials or codes in chat or logs.

## Deployment and checks

- The server validates the request origin and uses Supabase Auth with HttpOnly, SameSite=Lax cookies, secure on HTTPS. It checks the user with Supabase when restoring a session. Session responses are private and uncached. The recovery client lives for one request and never stores its session in browser cookies.
- Supabase Authentication → Emails → Reset password uses [the recovery template](../supabase/templates/recovery.html). Resend SMTP is configured in Supabase. Only the Supabase project URL and publishable key belong in Vercel for this milestone.
- Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and `npm run test:e2e`. Playwright uses a local fake Auth provider on port 3110 and Next.js on 3109. It exercises the real account handler without using a live inbox. Do not enter real credentials in the test server.
- Live production follows main. Verify this branch locally or in its preview until the owner approves merging. No family, dashboard or document features are included.
