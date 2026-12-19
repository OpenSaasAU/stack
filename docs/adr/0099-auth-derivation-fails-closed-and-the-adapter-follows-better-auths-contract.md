# Auth derivation fails closed and the adapter follows better-auth's contract

Status: accepted

These were comments in `packages/auth/src` and `packages/auth/tests` until ADR-0088. ADR-0033, ADR-0034, ADR-0036, ADR-0060 and ADR-0073 are the background, and `packages/auth/CLAUDE.md` describes the behaviour. This record keeps the reasons a simplification would lose.

## A seeded deny cannot be loosened by accident

- `fieldAccess` override keys: under a plain spread, `{ update: undefined }` would overwrite a seeded `DENY_READ` or `DENY_WRITE`, and the engine reads `undefined` as allow.
- The credential `read` refusal checks key presence, not `undefined`. Otherwise the gap would move to the merge above.
- A `credentialFields` or `fieldAccess` entry on an id-referencing field throws. That field derives to a `relationship()`, so a deny keyed on its scalar name would never apply. The #1222 scalar fallback (a key not ending in `Id`) is the exception, because it stays a scalar.
- A `credentialFields` entry naming a field the derived model does not declare would never fire. An entry for a model the app does not derive (a plugin it does not use) is a silent no-op.
- A read-denied credential field would render as an always-empty admin column, so the default columns read the same declared flag (#1018).
- `getContext` refuses a session key holding `undefined` (#1397), so a `sessionFields` entry that resolves to `undefined` is omitted rather than passed through. Passing it would make every signed-in session fail.

## The adapter

- The root adapter instance reads its lane from the same `AsyncLocalStorage` store as the transaction-bound instance, not from a closed-over Unsafe surface. `databaseHooks` reach the root instance through `AuthContext.adapter`, which better-auth never swaps, so a hook querying during sign-up used the outer lane and hung on the Dev database's single connection (#1252).
- LIKE and ILIKE patterns: Prisma's `fns` has no `like` and no `not` on Postgres, so case-sensitive patterns and negated insensitive ones go through `fns.raw`, and binding is what keeps that path free of injection.
- The pattern binds as `pg/text` whatever the column type: Postgres compares the pattern as text, and the raw builder needs the codec named when it cannot infer one.
- Empty insensitive `in` and `not_in`: `or()` with no arguments is not FALSE.
- The adapter sets `supportsDates: false`. Prisma's timestamptz codec decodes to a string (read at 8.0.0-rc.8), so better-auth's factory converts between string and `Date`, which keeps better-auth's contract that it hands out `Date` objects.
- better-auth `json` and array fields derive to `text()` columns, so the factory serialises them, not the database.
- better-auth carries int8 values as JS numbers, but Prisma's `pg/int8` codec accepts only `bigint`. Narrowing every int8 column, not only those better-auth declares `bigint`, would corrupt an app's own value above `Number.MAX_SAFE_INTEGER`.
- Row keys the better-auth field mapping does not resolve (an app's `extendUserList` additions) pass through under their own names instead of failing the read.
- A model is looked up by its namespace coordinate first and its flat alias second, because Prisma keeps a flat alias only for names unique across the contract.

## Derivation

- `db.timestamps` always emits both columns, so only a model declaring both `createdAt` and `updatedAt` uses it. A plugin table with only `createdAt` derives it as an ordinary column. Dropping it crashed better-auth's writes. See the amendment to ADR-0034.
- `isNullable` is set from better-auth's `required` flag, not left to builder defaults, because `timestamp()` infers nullability from whether it has a `now()` default. `db.map` is set only when the column name differs from the field key.
- Email case: better-auth lowercases the email it looks up, so a mixed-case stored value would be unreachable.
- A relationship field indexes its foreign key when `isIndexed` is omitted, unlike a scalar, so suppressing a derived index sets `isIndexed: false` explicitly. Otherwise it collides with the app's named `db.indexes` entry.
- A partial `db.indexes` entry (one with `where`) claims no column, so the derived global constraint stays. This extends ADR-0035's per-column suppression.
- Id-referencing keys not ending in `Id`: the relation would need the name of its own foreign-key column, which contract derivation refuses as a self-collision (#1222, #1236).
- A `fields` remap onto another field's default key is refused at generate time. better-auth's `getDefaultFieldName` resolves a column by direct hit on field keys first, so the remap would resolve to the wrong field's attributes and skip the `BigInt` widening (#1545).
- A multi-schema contract needs every namespace declared and every model outside the default namespace to name one, so the auth schemas are merged into `db.schemas` (always with `public`) and lists without `db.schema` default to `public`.

## Server

- Not `updateAge: 0`: better-auth reads it as refresh on every request.
- `createAuth` passes `config` and the context through on every attempt rather than memoising `Promise.resolve(context)`. That would pin the retryable `rawOpensaasContext` into a settled promise and reproduce #1377 one layer up.
- Clearing the rejected auth instance promise stops a boot that races the database from poisoning every later request. The ADR-0014 amendment covers the generated client and `rawOpensaasContext`, not this promise.

## Conformance and drift tests

- The in-process database has one connection, so two transactions run serially and cannot overlap. The lost-race test therefore uses a double whose SELECT finds a row and whose DELETE claims none.
- better-auth's not-found probes hardcode id `"100000"` unless `generateId` is `"uuid"`, and Postgres rejects that against a uuid column. The conformance harness disables those probes for that reason.
- Fixtures mint ids through `customIdGenerator`, not `advanced.database.generateId`. The latter would test a configuration no shipped app can have, and a different branch of better-auth's `initGetIdField`.
- Under `generateId: "uuid"`, better-auth drops a caller-supplied id. The shipped config does not set it, so a plugin or `databaseHooks` create that supplies its own id keeps it, and a test pins that.
- `deriveAuthLists` takes no options, and `additionalFields` reaches `getAuthTables` only through options, so the harness turns the suite's `additionalFields` into a plugin schema to get those columns generated.
- The harness rebuilds the database only when the resolved tables differ, because the upstream suites call `modifyBetterAuthOptions(options, false)` for changes that must keep inserted rows.
- The issuer-scoped account test has no entry. better-auth 1.7.0 added a required `account.issuer` (#986) and 1.7.4 reverted it (better-auth#11153), committing to an unchanged core schema for v1. The derived list tracks the revert (#1596).
- Sign-up atomicity is tested with a CHECK constraint added after the schema is applied, so the account INSERT fails at the database. Stubbing the outer adapter would not work, because better-auth reaches the transaction-bound adapter through its own `AsyncLocalStorage`.
- The `databaseHooks` transaction test bounds its timeout under the 10 s `connectionTimeoutMillis`, so a #1252 regression reports as a test timeout.
- The drift test (#988) compares column name, index, uniqueness, presence, requiredness, references, scalar type and static defaults against `getAuthTables`. Fields the stack adds, constraint names (#921) and `returned: false` are out of scope.
- Only static defaults on modelled types are compared: a function default is applied at write time, and an unmodelled type that falls back to `text()` cannot carry its default. An unset `fieldName` means the column is the field key, because plugin schema fields are merged verbatim.
- The MCP plugin's `clientId` and `resourceId` reference `oauthClient.clientId` and `oauthResource.identifier`, not an id, so they stay scalar columns and are compared as scalars.

## Test harness

- Type tests of an overloaded export wrap each call shape in its own function and read `typeof wrapper`, because `ReturnType` and `Parameters` resolve against the last overload only.
- The #1397 test asserts absence with `hasOwnProperty`. `toEqual` treats a key holding `undefined` as absent, so switching to it would make the test vacuous.
- The plain-Node anchor lives in `packages/auth` because `examples/starter-auth` does not build (#1178). Its scratch project sits inside the package so Node resolution reaches its `node_modules`, and outside `node_modules` so type stripping applies. `@opensaas/stack-auth` is linked in because a package does not resolve itself.
- The anchor's child is spawned asynchronously, because the Dev database is served by this process's event loop and `spawnSync` would starve it. The probe calls `process.exit`, because the resolved context's open connection would keep its event loop alive.
- The anchor's hook timeout exceeds the sum of both children's SIGKILL timers. If the hook timed out first, `probe.output`, the only diagnostic, would never be assigned.
- Generated test projects run in sequence (ADR-0070), because the client registry key and the working directory are process-wide. `close()` restores cwd even after a failure, since the state-file lookup is cwd-relative, and it unpublishes the client as well as closing it, since the next project would otherwise adopt the closed client.

## Checked by

From [rule-coverage.md](rule-coverage.md).

- An auth `fieldAccess` override key is copied only when it is a function, so a seeded deny can be replaced but never unset: `packages/auth/tests/derive-auth-lists.test.ts`
- `read` on a credential field is refused when `'read' in access`, including an explicit `undefined`: `packages/auth/tests/derive-auth-lists.test.ts`
- A `credentialFields` entry on an id-referencing field throws: `packages/auth/tests/derive-auth-lists.test.ts`
- A `credentialFields` entry naming a field the derived model does not declare throws: `packages/auth/tests/derive-auth-lists.test.ts`
- A read-denied credential field is left out of the admin's default table columns: `packages/auth/tests/derive-auth-lists.test.ts`
- A LIKE or ILIKE pattern is always a bound parameter, never template text: `packages/auth/tests/adapter-behaviour.test.ts`
- An empty insensitive `in` or `not_in` falls back to the lanes' own `in([])` and `notIn([])`: `packages/auth/tests/adapter-behaviour.test.ts`
- Only columns better-auth declares `bigint` are widened and narrowed: `packages/auth/tests/adapter-behaviour.test.ts`
- The derived email field lowercases on write: `packages/auth/tests/user-email-lowercase.test.ts`
- An id-referencing field whose key does not end in `Id` stays a scalar: `packages/auth/tests/derive-auth-lists.test.ts`
- Session refresh is turned off with `disableSessionRefresh`, not `updateAge: 0`: `packages/auth/tests/server.test.ts`
- The memoised auth instance promise is cleared on rejection: `packages/auth/tests/server.test.ts`
- The derived auth lists track better-auth's tables with no issuer-scoped account column: `packages/auth/tests/generated-fk-shape.test.ts`
- better-auth's not-found probes are rerun with a well-formed uuid: `packages/auth/tests/adapter-behaviour.test.ts`
