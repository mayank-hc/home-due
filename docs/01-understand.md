# HomeDue · Stage 1

## The problem

An electricity bill lands in one person's inbox. The RO technician writes the next visit on a sticker. A parent's insurance renewal sits in a PDF on someone else's phone. When the person who usually handles these is away, the family has to reconstruct what is due, what it will cost and whether anyone has already dealt with it.

HomeDue should let any household member open one screen on a phone and answer three questions. What needs attention next? How much are we spending this month? Where are the details I need to act?

## Three household personas

These are based on first-person public accounts from Indian communities. The circumstances are self-reported. The proposed uses of HomeDue are hypotheses to test with households. No interviews have been conducted.

### 1. The adult child managing parents' health insurance

One [policyholder](https://www.reddit.com/r/personalfinanceindia/comments/1d0ws5d) described buying cover for their parents early in their career. Years later, the annual premium had risen to ₹71,000 for ₹5 lakh of base cover. They wanted time to review the policy without losing benefits.

**Biggest pain.** A large yearly expense is easy to overlook in a monthly budget. Reviewing it takes more than a reminder on the last day.

**Useful outcome.** Before renewal, a parent and their adult child can independently find the insurer, policy number, covered people, cover amount, premium and date. The premium appears once in the relevant month's budget.

### 2. The driver who missed a pollution certificate expiry

A [car owner](https://www.reddit.com/r/CarsIndia/comments/1u7ayhu/confusing_pucc_related_message_received/) checked their Pollution Under Control (PUC) certificate after receiving a message and discovered it had already expired. They were unsure what the notice required.

**Biggest pain.** A date that rarely comes up is easy to forget. A late alert leaves the driver scrambling to understand what happened.

**Useful outcome.** The driver can see PUC expiry alongside car service and insurance, add the date to a calendar and enter the new certificate's expiry after renewal.

### 3. The household member organising water purifier maintenance

In a [discussion of RO maintenance](https://www.reddit.com/r/ApplianceGuideIndia/comments/1xf3j9b/which_water_purifier_to_buy/), a user described a two-year maintenance contract with twice-yearly visits and yearly filter changes.

**Biggest pain.** One appliance has three different schedules. A service visit can easily be mistaken for a filter replacement.

**Useful outcome.** A family member records today's visit. The next service advances while the filter date and contract expiry stay unchanged.

## What belongs in the first release

- **Phone access.** An installable web app with a shared dashboard for upcoming renewals, overdue items and monthly spend in rupees. Use unambiguous dates such as 5 Jan 2027.
- **Accounts.** Require email verification and block temporary or disposable email domains. Apply the same rules to invitees.
- **Tracking.** Support bills and due dates, appliance warranties, AC servicing, RO filters, pest control, car service, passports, driving licences, PUC and insurance. Keep separate dates for distinct obligations on the same asset.
- **Renewals.** Roll yearly schedules forward automatically. Keep an unpaid or unconfirmed occurrence visible. Advancing a date must never imply that a payment went through or that coverage was extended.
- **Entry.** Allow unlimited manual entries. Offer up to 10 AI bill scans per user per month across all homes. Let the user check extracted amounts and dates before saving.
- **Reminders.** Show reminders in the app, offer browser notifications with permission and let people add an item to their calendar. Keep in-app reminders available when notifications are off.
- **Insurance.** Everyone in a home can see the full policy number, insurer, cover amount, premium, renewal date and who is covered. Distinguish the premium from the cover amount when calculating spend.

### Sharing a home

The creator becomes Owner and invites family members by email. All roles see the same dashboard and full insurance details.

| Action | Owner | Editor | Viewer |
| --- | --- | --- | --- |
| View home and insurance details | Yes | Yes | Yes |
| Add and edit items | Yes | Yes | No |
| Invite people and assign roles | Yes | No | No |
| Remove members or delete the home | Yes | No | No |

Item deletion is a separate decision. Until clarified, assume only the Owner can delete an item.

### Outside the first release

WhatsApp and SMTP are excluded. Proposed exclusions also include collecting payments, purchasing or renewing policies on someone's behalf, booking technicians, syncing calendars both ways, storing original identity documents and building separate native apps.

## What success looks like

Use these as proposed pilot checks. No results have been measured yet.

1. In a trial with five households, at least four can enter a bill manually and find the next due item in under a minute without help.
2. Two family members independently identify the same upcoming renewal and monthly total. An Editor updates the premium and both see the change. A Viewer cannot change it.
3. A yearly item produces exactly one next occurrence even after a retry. An overdue occurrence remains visible until resolved.
4. After ten scans, an eleventh attempt makes no paid AI request. Manual entry still works and another member retains their own allowance.
5. With browser notifications disabled, a member can still find the reminder and add it to a calendar. A removed member loses access to home data.

## Constraints and risks

| Constraint or failure | Proposed response |
| --- | --- |
| A solo project can exhaust free hosting, database, authentication or scheduled job quotas. | Estimate usage per active home, monitor limits and flag failed reminder jobs. Check provider limits before choosing a stack. |
| Ten scans per person still leaves total cost exposed as signups grow. | Enforce the quota on the server, reserve capacity before calling AI, bound file size and retries, and set a project-wide spending ceiling. Pause scanning at the ceiling and keep manual entry available. |
| Bills and policy numbers expose personal information. Even a Viewer gets full details. | Warn the Owner before inviting. Bind acceptance to the verified address, check membership on every request and revoke access on removal. Encrypt stored data and connections. Keep sensitive details out of notifications, calendars, logs, analytics and public fixtures. |
| A scan may expose a document to a provider or misread a date. | Explain processing before upload, review provider retention, minimise what is sent and discard originals after extraction. Require confirmation before scheduling. |
| Verification and invitations need email delivery without SMTP. Domain lists can reject legitimate users or miss new disposable domains. | Evaluate managed authentication and HTTPS email APIs for account messages only. Test invite delivery and provide a way to report mistaken blocks. |
| Phone permissions or missed background jobs can prevent alerts. | Show overdue items on launch, test on target phones and avoid promising guaranteed delivery. |
| Duplicate entries or rollover can inflate spend or hide a missed renewal. | Track each occurrence once, distinguish paid from due and test month ends, leap days and simultaneous edits. |

## Decisions for the next stage

- Does monthly spend mean paid amounts, scheduled amounts, or both shown separately? How should missing amounts appear?
- When should reminders start, and should service intervals run from the scheduled date or actual completion? How should 29 February roll over?
- What monthly AI budget is acceptable? Should failed scans count, and should quotas reset on the first of each month in India time?
- Can Editors delete items? What retention and deletion controls do families expect for extracted data?
