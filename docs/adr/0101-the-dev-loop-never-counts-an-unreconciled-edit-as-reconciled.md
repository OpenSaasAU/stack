# The dev loop never counts an unreconciled edit as reconciled

Status: accepted

These were comments in `packages/cli/src/commands`, `packages/cli/src/dev` and `packages/cli/tests` until ADR-0088. ADR-0063 (dev reconciles, production migrates) and ADR-0072 (staged promotion) are the background.

## Watching the config

- Saves are debounced 200 ms (`CONFIG_WRITE_SETTLE_MS`). `fs.writeFileSync` truncates then writes, which Linux inotify can deliver as two change events while macOS FSEvents coalesces them. Every save pays this latency.
- The watcher skips a save whose config bytes, and every resolved module's bytes (#1414), match what the loop last generated from (#1260). It compares source bytes, not generated output. A reformat therefore reconciles in full, which is the safe direction, and comparing output would need every generator and plugin `afterGenerate` to be byte-deterministic, which nothing enforces.
- `reconciledModules` is consulted only by that skip. It is not a record of what a generation read, and `db update` never reads it.
- Module bytes are read before generating, for modules already in the graph, so an edit landing during generation or planning still reads as unreconciled. A module reached for the first time has no earlier read and is read afterwards.
- At boot the config is read before generating, and module bytes as soon as generation names them. The boot reconcile can wait indefinitely at a consent prompt, and an edit made meanwhile must not count as reconciled.
- The watcher starts only after the boot generate and reconcile. The queue serialises reconciles against each other, not against startup, so an earlier save would run a second db update against the same database at the same time.
- Any error from a config change was neither a promote nor a park, so its bytes never reached the database or the live bundle. The skip guard is cleared and the next save reconciles.
- `db update` always generates from disk, so a plan id is compared only with what the config wants now. It clears the skip guard so the watcher's next event reconciles rather than skips.
- The watch set moves only once a generation is parked or promoted. A rejected generation must not move the watch onto its module graph while the bundle and database still belong to the previous generation.

## Staging

- Refused staged generations: a half-saved config must not take the loop down.
- The config is read inside that refusal handling, so a config removed or renamed between the watcher event and the read is reported as one the loop cannot stage from, not as a crash.
- `snapshotMigrationRefs` runs before staging, because generation seeds each declared pack's extension space into `migrations/`. A snapshot taken afterwards would restore the post-seed refs.
- The `changedSince` check in `db update` only ever refuses; the plan id is what validates a plan. It catches a save between the start of the request and the apply, over the config and the modules from this request's own load.

## Process lifecycle

- `process.exit` skips `finally` blocks, so the `exit` listener is the only shutdown on that path. It does only synchronous work: kill the app child and remove the files that point other processes at the loop and the database.
- Early signal handlers: Ctrl-C at Prisma's consent prompt is the natural way to decline a destructive plan, and default SIGINT handling would kill the process with PGlite still open.
- The `.opensaas` directory is created before `startDevDatabase`, because PGlite's own mkdir of its data directory is not recursive.
- On Windows with `shell: true` the tracked child is `cmd.exe`, not the `next-server` process behind the `next.cmd` shim. `child.kill()` would stop only the wrapper and orphan the app, so the tree is killed with `taskkill /t` from the wrapper pid.
- `kill()` clears the restarting flag first. Otherwise a restart the child has not answered yet makes the pending exit respawn the app instead of resolving `run()`, and the loop never reaches shutdown.

## The control channel

- The control token file is written with flag `wx` (`O_CREAT|O_EXCL`) and mode `0600`. `mode` applies only to a file the call creates, and `writeFileSync` follows symlinks, so exclusive creation is what guarantees `0600` over a pre-created world-readable file and defeats a planted symlink. A stale file is removed first and the write retried, which keeps that guarantee.
- An exchange without a result line may have left a schema change half applied. Reporting it as "no loop listening" would send the user to start a second loop.
- The stdio MCP server writes its status to stderr, because stdout carries the JSON-RPC stream.

## generate

- `generateCommand` throws rather than exiting so a caller with something to keep alive (the dev loop) can catch it and run its cleanup (#1223). The CLI action in `src/index.ts` maps it to exit 1.
- Declared extension packs are resolved before `prisma.config.ts` and the Contract module are written. Both import the packs' subpaths, and a refusal after the writes would leave an unresolvable import.
- When staging, the root `prisma.config.ts` is written into staging, not in place, because its extension import list is contract-derived. Promotion moves it with the rest.
- Emitting after `afterGenerate` makes a plugin's rewrite of the Contract module what `contract.json`, `contract.d.ts` and the agreement gate describe (#1134). Emitting first would commit artifacts that disagree with `contract.ts`.
- The relation-graph gate makes a divergence a build error rather than a Prisma rejection at query time.

## Tests

- The dev tests create their temp directory under `fs.realpathSync(os.tmpdir())`, because watched-module paths come back canonical and macOS `tmpdir` sits behind the `/var` to `/private/var` symlink.
- A probe spawned with `spawnSync` passes its own timeout. Vitest's test timeout cannot interrupt `spawnSync`, so a probe that never exits would hang the worker instead of failing the test.
- The bundle typecheck runs with `skipLibCheck`. It proves the bundle compiles against `contract.d.ts`'s types, and never checks the `.d.ts` itself.
- Contract equivalence cases have a 30 s timeout. Each evaluates the rendered module through jiti, and the first pays jiti's cold start, which stalled past Vitest's 5 s default under coverage on CI (#1291). A case measured about 80 ms locally and 260 ms under coverage, so 30 s is scheduling headroom that still fails well short of the 300 s tsc tests.
- The Dev database load test keeps `CONCURRENCY` above 1 so cycles interleave on the shared PGlite session, and low enough that a round's last worker stays inside the 20 s `connectionTimeoutMillis` of the single-connection pool (ADR-0097). Raising it turns a busy runner red without testing more; add load through `ROUNDS`.
- A child killed by a signal reports `exitCode` null and carries `signalCode`, and `close` will not fire again, so an "already exited" check reads both.
- `afterAll` stops loops and leaked `db update` children concurrently. Two sequential 5 s waits approach Vitest's 10 s `hookTimeout` in exactly the failure case the cleanup exists for.
- The staged-reconcile test waits for the loop's "Database updated and the new contract promoted." line, not for the app, because `prisma.config.ts` lands last and only that line says the whole set is in place.
- A save of identical bytes reproduces what truncate-then-write looks like to inotify. A save that changes nothing must reconcile nothing, or the second event promotes over the stamp.
- The #1226 test (a config edit that declares a pack for the first time alongside a destructive change must not leave the seeded pack without refs) runs the loop over the Database escape against a second PGlite with vector loaded, because PGlite loads extensions only at construction.

## Checked by

From [rule-coverage.md](rule-coverage.md).

- An edit landing during generation or planning still reads as unreconciled: `packages/cli/src/commands/dev.test.ts`
- A refused staged generation leaves the app on its current contract: `packages/cli/tests/staged-reconcile.test.ts`
- The SIGINT and SIGTERM handlers are registered before the Dev database starts: `packages/cli/src/commands/dev.test.ts`
- The control token file is written with mode `0600`: `packages/cli/src/dev/control.test.ts`
- An exchange that ends without a result line is reported as the loop going away mid-exchange: `packages/cli/src/dev/control.test.ts`
- `generateCommand` reports a refusal by throwing `GenerationFailedError` and never calls `process.exit`: `packages/cli/src/commands/generate.test.ts`
- `prisma contract emit` runs after plugin `afterGenerate` hooks: `packages/cli/tests/after-generate-ordering.test.ts`
- The last generate gate compares the emitted contract's relation graph with the config's: `packages/core/src/contract/fixtures.test.ts`
