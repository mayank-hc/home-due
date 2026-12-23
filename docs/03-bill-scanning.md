# W1.9 · Scan a bill

## Preview check

1. Sign in as an Owner or Editor. Choose Scan bill. Use a fictional, clear PNG, JPEG or PDF with separate lines for “Biller: Sample Utility”, “Electricity bill”, “Amount due: INR 1,250.50” and “Due date: 25/12/2030”.
2. Allow time for the first English language download from this deployment. Expect 1250.50 and 2030-12-25. In browser network tools check that successful recognition makes no request to /api/scan or photo storage.
3. Choose Review and edit. Correct the title and amount. Cancel and confirm nothing was saved. Repeat, save and refresh to verify the edited bill. The source file is never attached. Only an Owner can delete the test bill.
4. Try a receipt with no due date. Supply it manually. Try a file over 8 MB and confirm manual entry remains available. A Viewer has no scan control.

## Boundaries

English OCR runs on-device, including rasterized PDFs up to five pages. Clear labels work best. Conflicting values, handwriting and unlabelled text can need correction. Keep IDs, insurance and warranty documents out of this flow. Local recognition and manual entry have no scan quota.

Gemini is parked. No key, worker or billing is required for local recognition. If separately approved later, verify an isolated unbilled project against [pricing](https://ai.google.dev/gemini-api/docs/pricing) and [data terms](https://ai.google.dev/gemini-api/terms) before enabling [Flash](https://ai.google.dev/gemini-api/docs/models/gemini-3.8-flash). Configure server-only GEMINI_API_KEY, GEMINI_FREE_ONLY set to confirmed-unbilled and independent random 32-byte hexadecimal SCAN_WORKER_TOKEN values per deployment environment. Store only SHA-256 digests and the same approved shared monthly free request ceiling in private worker rows. Remove worker rows to disable dispatch.

Only explicitly reviewed, reconstructed numeric amount or date candidates are eligible when local parsing fails. Never send PDFs, pixels, biller names or raw OCR. A missing label requires manual entry. The server validates the JSON result. Usage events retain counts and outcomes. Unknown token counts remain null. A rejected or timed-out provider call consumes a slot. There are no automatic retries. A crash after the database charge may consume a slot even before network delivery.

CI uses a fake provider, pgTAP and independent Postgres sessions for concurrency. Run scripts/test-scan-race.sh only in disposable CI. Never run fixture scripts against a shared database.
