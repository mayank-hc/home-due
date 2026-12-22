# Insurance and monthly totals · W1.5

## Configuration

Apply the insurance migration after the manual item migration. The preview and main use the same Supabase project. The additional columns returned by the item list are backward compatible. Earlier insurance items can still be read without details. Edit one to add the missing fields.

Use a separate 32-byte random key per environment, stored as 64 hexadecimal characters in server-only INSURANCE_KEY_V1. Generate it privately with Node 24 in a local terminal.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Save it in a secure password manager. For a trusted preview, use Vercel → HC → home-due → Settings → Environment Variables → Preview and restrict to the reviewed branch. Redeploy after changes. Use a different value for Production before merging. For local development only, use ignored .env.local and a disposable local database. Never paste keys in chat, source, public variables, screenshots or CI logs. Losing or replacing a key without a migration will prevent reveal.

Use a dedicated test home and fictional policies on preview. The preview key cannot unlock production policies and vice versa. Delete test policies before merge. Avoid editing existing real records on preview.

## Two-window check

1. Sign in as Owner. Record the current Scheduled and Paid totals for the selected home.
2. Choose **Add item** → **Insurance**. Use Sample renewal, a renewal date today in India, premium 71000, insurer Example, cover 500000, policy DEMO-5 and people Fictional family. Save once.
3. Expect Upcoming, ₹5,00,000 cover and ₹71,000 premium. Scheduled increases by ₹71,000. Paid stays unchanged. Policy number and covered names start masked.
4. Select **Reveal details**, check both fields, then hide them. Refresh and verify they remain hidden. Edit the insurer while leaving both protected fields blank. Reveal again to check both values were kept.
5. In another profile, sign in as a Viewer in this home. Refresh and compare totals. Reveal the same policy. Viewers cannot edit. An account outside the home should not see it.
6. Mark the policy done as Owner or Editor with ₹70,000 paid today. Scheduled stays unchanged. Paid increases by ₹70,000. Refresh the other profile to confirm.
7. Add an unpaid bill due yesterday and another due today without an amount. Check Overdue, Upcoming and the missing amount count for this IST month. A future renewal paid today counts only towards paid this month if the renewal falls next month.
8. Delete the test records as Owner. Check the starting totals return.

The list response contains insurer and cover, with premium and renewal date from the occurrence. A separate uncached request checks membership through Postgres RLS before decrypting policy number and covered people. Switching away hides revealed values. Each encrypted field uses AES-256-GCM with a random nonce and authenticated home, item, field and key version. This protects those fields in database copies. Titles, general labels and insurer are shared in plain text, so keep personal numbers out of them.
