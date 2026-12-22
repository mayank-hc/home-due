# W1.8 · Private receipt and warranty photos

## Test in the preview

Use fictional data. Preview shares Supabase with production. A home does not need rollover enabled to use photos.

1. Sign in as Owner or Editor. Open a bill or service and choose **Receipt photos**, or open a warranty and choose **Warranty photos**. Documents and insurance should have no photo controls.
2. Choose a JPEG or PNG under 2 MB, tick the confirmation and select **Save photo**. Reload and choose **Open photo 1**. Switch tabs and return. The image should be hidden.
3. Try an oversized file or a text file renamed to .jpg. Neither should appear in the list. Never use real IDs or policies for testing.
4. Open the same home as Viewer. Check the photo opens without upload or removal controls. An Editor can upload but cannot remove. Remove the member and check a fresh request fails.
5. As Owner, choose **Remove photo 1** and confirm. Reopen the panel and verify the photo is gone. Delete any remaining test items.

## Operations

- Apply the attachments and photo storage migrations in order after W1.7. Use a separate server-only Supabase secret named PHOTO_STORAGE_KEY in each trusted Vercel scope. Never expose it to the browser. These credentials have project-wide privileges. Only the storage adapter and cleanup worker use them. The normal user session must pass verified membership, role, item and occurrence checks. A server-issued ticket alone grants no household access.
- The private home-photos bucket denies direct browser access. The server decodes a single JPEG or PNG, rejects images over 20 megapixels or 10,000 pixels per side, applies orientation, strips metadata and re-encodes JPEG with a maximum edge of 2,000 pixels. Both input and output must fit 2,000,000 bytes. Content confirmation relies on the uploader. There is no automated ID or policy recognition.
- Reserve stored bytes transactionally. The limits are 20,000,000 bytes per home and 800,000,000 bytes across HomeDue photos, including pending uploads and unpurged objects. Check actual project usage separately. Changing an item's category requires removing attached photos first.
- Explicit removal hides the photo and attempts immediate cleanup. Deleting the parent queues its files. Pending reservations expire after 15 minutes. Every ten minutes Supabase Cron checks for work and issues a single-use ticket for the production cleanup route. Failed leases retry. Check cron.job_run_details and the count of homedue_private.photo_purges older than 24 hours. Investigate warnings and failed calls without logging keys, filenames or user data. The production route becomes available after merge. Until then remove test photos explicitly before deleting their items.
- A member who already received an image may retain a copy. The handler checks access before fetching and again before returning bytes. No persistent download URL is issued.
