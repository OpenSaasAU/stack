# Dev database and dev loop

Read this before you change `packages/core/src/db`, `packages/core/src/testing`, `packages/cli/src/dev`, or the `dev` and `db update` commands. How an app uses the loop is in the root `CLAUDE.md`. The rules and what checks each one are in [rule-coverage.md](../adr/rule-coverage.md), under this page's path.

## Dev reconciles, production migrates

- PostgreSQL is the only provider. `db.provider` stays a config key with one accepted value.
- Dev applies the config with `prisma db update` and keeps no history. Production applies the committed `migrations/`, because a schema change there has to be reviewed first.
- `opensaas dev` runs the Dev database itself, in its own process, so a new clone needs no Docker and no Postgres install.
- A pooled and a direct URL are an environment convention. The generator writes neither into a file.
- CI uses a real Postgres, as production does. The nightly cold-clone job is the one that starts the Dev database.
- A maintainer checks a production deploy by hand. A CI deploy would need hosting secrets.

## Finding the database

- `resolveDatabaseUrl()` is the one lookup, and it says where the URL came from. A URL in the environment wins (`DIRECT_DATABASE_URL`, then `DATABASE_URL`), then the running loop's state file, then an error that names both. A deploy that forgot the variable must fail, not start a database.
- The app gets blank database variables, not the Dev database's URL. With a URL it would look like a real Postgres and lose the settings below. Blank, not removed, or Next fills them from `.env`.
- Under `NODE_ENV=production` only an absolute state file path counts. A lookup from the working directory makes a bundler trace the whole project.
- Env files are read in Next's order. A URL from any file but `.env` is used with a warning, because the loop then changes that database.

## One session

- Every connection to the Dev database shares one Postgres session. So the app and the test harness each use a pool of one. A second connection corrupts prepared statements and transactions.
- That pool waits 20 seconds for its connection. `pg`'s default waits forever.
- The first-use contract check is off, for the Dev database only. The loop has just checked the contract, and under an early Prisma 8 the check deadlocked a request that opened with a transaction.
- Spawn the Prisma CLI async. A `spawnSync` blocks the event loop that serves the database.

## Starting and stopping it

- One process may open the data directory, so a lock file in it names the owner by pid and start time. A pid alone can be reused after a reboot.
- Read `/proc/<pid>/stat` from the last `)`, because a program's name may hold one. Run `ps` with `LC_ALL=C`, because its date is parsed as English.
- Read, judge and replace the lock only while holding the `.claiming` directory beside it, with no `await` between. Without that turn, two starts over a crashed loop's lock both took it. A start that was killed mid-turn leaves the directory, and the error says to delete it: clearing it automatically would bring the race back.
- Release removes the lock only if this process still owns it.
- Register `pglite.close()` before waiting for it to be ready, so a failed start still closes it.
- PGlite loads extensions only when it starts. The loop and the harness each map a pack to its PGlite extension, so a new pack needs adding to both.

## Following the config

- Start watching only after the boot reconcile. An earlier save would run a second `db update` at the same time.
- Wait 200 ms for a save to settle. One write can arrive as two events.
- Skip a save only when the config and every module it imports have the bytes last generated from. Read those bytes before generating, so an edit made meanwhile still counts as new.
- Any failure clears that record, so saving again retries.
- Move the set of watched files only once a generation is applied or held back.

## Applying a change

- Generate into staging, plan, apply, then move the files into place. The app never loads a contract the database lacks.
- Snapshot the migration refs before staging, because generating writes into `migrations/`. A later snapshot would restore the wrong refs.
- Hold back a plan that loses data or widens access. The app stops with the choices, because it has already loaded the edited config. `--yes` does not agree to data loss.
- `db update` needs the running loop, and always plans from the files on disk. The plan id covers the operations, the SQL, the data lost and the access opened, so an old id cannot approve a new plan.
- Restart the app after a drop or a rename. Its cached client would still query the old column.

## Shutting down

- Install the signal handlers before the Dev database starts. Ctrl-C is how people refuse a plan, and the default would kill the process with the database open.
- `process.exit` skips `finally`, so the `exit` listener stops the app and removes the state and control files.
- `generateCommand` refuses by throwing, never by exiting. The loop has a database to close.
- On Windows, stop the app with `taskkill /t`. The child we hold is only the shell around it.
- Create the control token file with flag `wx` and mode `0600`. `mode` does nothing to a file that exists, and a plain write follows a planted symlink.
- Report an exchange that ends early as the loop stopping, not as no loop running. The change may be half applied.
- `opensaas mcp start` writes its status to stderr. Stdout carries the protocol.

## Tests

- Test the engine through `context.db` against a real Postgres from `createTestContext`. A fake of the surface drifts from the real one.
- Core has no test-only way past the secured surface. A second way in is a hole, whatever it is called.
- The harness always installs the tripwire, so a lost origin stamp fails a test and not a login.
- PGlite's packages are optional peers, reached only by dynamic `import()`. A production install carries none of them. Look for a missing one anywhere in the error's cause chain, because loaders wrap the error.
- PGlite runs one transaction at a time, so lock contention needs `DATABASE_URL`.

## Replaces

The full text of each record is in Git history:

- [ADR-0003](https://github.com/OpenSaasAU/stack/blob/343fff740a1738f81331997564752f39a9d23434/docs/adr/0003-deployment-uses-postgres-and-prisma-migrate.md): the provider, and dev against production
- [ADR-0057](https://github.com/OpenSaasAU/stack/blob/343fff740a1738f81331997564752f39a9d23434/docs/adr/0057-engine-tests-run-against-an-in-process-postgres-through-the-clients-construction-options.md): how engine tests run
- [ADR-0063](https://github.com/OpenSaasAU/stack/blob/343fff740a1738f81331997564752f39a9d23434/docs/adr/0063-the-dev-database-is-a-stack-run-in-process-postgres-shared-with-the-test-harness.md): the Dev database and the loop
- [ADR-0097](https://github.com/OpenSaasAU/stack/blob/343fff740a1738f81331997564752f39a9d23434/docs/adr/0097-dev-database-and-test-harness-constraints.md): Dev database and test harness details
- [ADR-0101](https://github.com/OpenSaasAU/stack/blob/343fff740a1738f81331997564752f39a9d23434/docs/adr/0101-the-dev-loop-never-counts-an-unreconciled-edit-as-reconciled.md): dev loop details
