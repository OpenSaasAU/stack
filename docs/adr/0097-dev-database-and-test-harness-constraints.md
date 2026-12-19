# Dev database and test harness constraints

Status: accepted

These were comments in `packages/core/src/db/` and `packages/core/src/testing/` until ADR-0088. ADR-0057 and ADR-0063 are the background.

## Known limits of `startDevDatabase`

- The data directory lock is a file inside the directory, so a bare `new PGlite` on it, or a deleted lock, is not caught.
- Stale-pid detection compares process start times approximately: Linux assumes 100 clock ticks per second, and times are compared with 2 seconds of slack because the two readings have different resolution.

## Constraints

- `/proc/<pid>/stat`'s `comm` field may contain `)` or spaces, so fields are split after the last `)`.
- `ps` runs with `LC_ALL=C` and `LANG=C`, because `Date.parse` reads its weekday and month names; a non-English locale would silently disable stale-pid detection.
- Stale-lock replacement is read-then-write. The exclusive create on the next attempt settles two starters racing the same replacement, and release checks ownership so the loser never deletes the winner's lock.
- `pglite.close()` is registered for teardown before awaiting readiness, so a failed start still closes the handle.
- pglite-socket 0.2.x runs a closed socket's rollback on `setImmediate`, and `server.stop()` does not await it. Shutdown yields one turn, then queues behind those rollbacks.
- A hand-built dev-database pool sets `connectionTimeoutMillis` to 20 seconds. Prisma rc.8 applies `poolOptions` only to URL bindings, and pg's default of 0 waits forever on the single connection.

## Test harness

- PGlite loads extensions at construction, so the harness maps known packs (pgvector to `vector`) ahead of time. A pack missing from the map reaches `CREATE EXTENSION` with nothing to install.
- The harness's raw SQL is built only from server-derived identifiers such as table names, never caller input, so it is passed without bind parameters.
- A missing optional module is detected anywhere in the error's cause chain, because loaders, Vitest's included, wrap the original error.
- The testing entry point's dynamic imports let a production install without PGlite, the dev-database module or `pg` still load `@opensaas/stack-core`.

## Checked by

From [rule-coverage.md](rule-coverage.md).

- PGlite, the dev-database module and `pg` are reached only through dynamic `import()` from the testing entry point: `core-no-static-pglite` (pattern)
