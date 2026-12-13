# The e2e harness shares one database per example

Status: accepted

These were comments in `e2e/` and `playwright.config.ts` until ADR-0088.

**Each example under e2e gets one database, shared by every spec, retry and worker, and specs isolate themselves by data rather than by reset.**

## Ordering

Playwright starts every `webServer` before `globalSetup`. So:

- each `webServer` runs under `opensaas dev`, which starts and reconciles the database before the app boots; global setup does not reconcile
- variables an app needs at boot are asserted in the config, before any server starts (`e2e/utils/required-env.ts`); defaults written in global setup would arrive too late
- global setup only appends missing variables to `examples/starter-auth/.env`, since a contributor's file may hold real secrets, and never writes `DATABASE_URL`

## Databases

- e2e uses the same URL lookup as the app and never injects a connection. A local Dev database's data directory is deleted before the run, because specs use fixed accounts.
- On the Postgres leg, each example gets its own database derived from the connection string, honouring `DIRECT_DATABASE_URL` first as the app does.
- PGlite creates its data directory non-recursively, so `.opensaas/` is created first.
- A fresh-database server in dev mode needs `DATABASE_URL`, because `next dev` finds the Dev database only through the project's state file, which the shared server holds.

## Specs

- Fixtures carry per-attempt unique slugs, and assertions are scoped by search or to the table, because data from other specs and earlier retries is present.
- The user list caps at 50 rows and the suite signs up many users, so specs resolve the current user's id from `/api/auth/get-session` and open the item directly.
- A spec awaits the server action's POST response, never `networkidle`, which can settle before the request starts.
- A spec waits for a modal to be hidden before a role-based count; a modal hides the page from the accessibility tree and the count would pass vacuously.
- The bulk-action report is located by `data-slot="selection-status"`, because the Delete button's spinner also has `role="status"`.

## Servers

- `json-demo` runs under `next dev`, because the dev bundler catches client-graph defects a production build ships (#2215). `tiptap-demo` runs `next start`.
- The readiness probe hits `/admin`, because `tiptap-demo` has no root page.
