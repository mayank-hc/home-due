# HomeDue contributor rules

Read [the brief](docs/01-understand.md), [the plan](docs/02-plan.md) and the latest [evidence](docs/codex-evidence.md) before changing behaviour. Stage 3 approval currently extends through W1.5 and deploying main to Vercel Hobby. Wait for owner confirmation before merging W1.5. Treat unresolved choices as proposals.

## Project layout after approval

- src/app for Next.js routes, layouts and route handlers. Keep routes thin.
- src/features for household features and src/components for shared accessible UI.
- src/lib for pure date, money and validation helpers. src/server for server-only auth, data access, encryption and provider adapters.
- public for static icons, manifest assets and service worker. Never put user files here.
- supabase/migrations for ordered schema and policy changes, supabase/tests for pgTAP, tests/e2e for Playwright. Co-locate unit tests with source. Keep docs in docs/.

## Engineering

Use strict TypeScript, named exports except framework conventions, small functions and explicit domain types. Prefer semantic HTML, keyboard navigation, visible focus and phone-first CSS Modules. Use ESLint and Prettier and commit package-lock.json. Use integer paise and IST calendar dates. Validate external input on the server. Keep migrations additive where possible and test from a clean database.

Enforce membership and permissions in Postgres with RLS. Test denied actions directly. Never use a privileged key to avoid a failing policy. Keep user data out of logs, fixtures, issues and caches. Use Resend custom SMTP only for authentication and invitations. No WhatsApp, paid API calls or paid upgrades without approval. Keep manual entry unlimited.

## Local workflow

These are the W1.1 command contracts. Use Node 24 and the Supabase CLI pinned by the lockfile. Use npm and Docker for local Supabase.

1. Run `npm ci` after the initial lockfile exists. Copy placeholder-only `.env.example` to `.env.local` and set local values only.
2. Run `npm run domains` before `npx supabase start` and `npx supabase db reset --local` on a disposable local database to apply migrations and synthetic seeds. Reset destroys local data. Never reset a linked or shared database.
3. Run `npm run dev` and open http://localhost:3000. Use `npm run build` and `npm start` for production-mode checks.
4. Run `npm run lint`, `npm run typecheck`, `npm test` (Vitest once), `npx supabase test db`, `npx playwright install`, `npm run test:e2e` and `npm run build` before merging app changes. CI must use fake mail, push and AI providers. Record skipped checks and reasons.
5. For documentation-only work check links, issue references, staged files and `git diff --cached --check`. Never report a planned check as passed.

## Secrets and Git

- Before creating any local environment file, add `.env` and `.env.*` to .gitignore with only `!.env.example` exempted. Verify with `git check-ignore .env .env.local`. Never commit secrets, database dumps, keys or real household records. Inspect staged changes. Rotate exposed credentials immediately.
- Never expose private values via NEXT_PUBLIC_, client bundles, browser logs or untrusted preview builds. Use deployment secret settings. Keep production and test credentials separate.
- Branch from updated main as `codex/<issue>-<short-topic>`. Keep commits focused. Use `Stage N: Title` for stage commits and `W1.3: Short action` for milestone commits. Reference the issue in the body or draft PR. Follow explicit user instructions for direct pushes. Never force-push shared history.
- Update docs/codex-evidence.md in **every stage** with the actual model, visible reasoning effort or explicit uncertainty, rationale, changes, tests, project owner decisions and open questions. Update the plan when decisions change. Do not treat proposals as approved.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
