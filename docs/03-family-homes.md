# W1.3 browser check

Use the trusted branch preview linked from the PR. Production still runs W1.2. The preview uses the existing Supabase database and real Resend delivery. Use a harmless home name and only email addresses you control. The home will persist. Deleting a home is outside this milestone.

1. Sign in with your verified account. Enter a home name and choose **Create home**. Check the Owner label, one family member and no due dates. Reload to check persistence.
2. Invite a second address you control as **Viewer**. A plus alias is fine if your provider supports it. Check the masked pending address, role and expiry. Do not forward the link.
3. Open the link in a separate browser profile. If Vercel prompts for preview access, authenticate to Vercel first and reopen the original link in that profile. Sign in to HomeDue as the invited address. If necessary create and verify that account first, then sign in. The invitation requires an explicit **Accept invitation** click. Opening it as the Owner should fail on acceptance without consuming it.
4. Accept as the invited user. Check the same home name and empty due dates, Viewer role and absence of management buttons. Reopen the link and try accepting again. It should be unavailable. Dismiss it.
5. Refresh the Owner window, change Viewer to Editor, then refresh the guest window. Check the Editor label. Remove the guest as Owner and confirm. Refresh as guest and check the home has disappeared.
6. Optionally invite the address again as Editor, revoke before acceptance and check that the new link fails.

## Local mail

The file `.env.local` sits beside `package.json` and is excluded from Git. You can skip it when using Vercel. Only to send real invitations from local development, add a line starting with `RESEND_API_KEY=` followed by a sending-only credential scoped to homedue.hostingcultures.com from [Resend API keys](https://resend.com/api-keys). Restart the development server. Never put the value in a public variable, chat, test fixture or commit.

CI uses synthetic data and fake SMTP. The invitation link carries a 48-hour token in the URL fragment. The server sends it only to the selected email and checks the matching verified account on acceptance. If delivery fails, refresh and revoke any remaining pending invitation before retrying.
