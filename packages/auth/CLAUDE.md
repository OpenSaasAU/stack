# @opensaas/stack-auth

better-auth for an OpenSaaS app: the Auth lists, sessions, sign-in forms and MCP sign-in. `authPlugin()` is the only configuration entry point.

## Where to look

| Task touches                                                      | Read                                                                                             |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Every `authPlugin` option, the forms, `createAuth` and its limits | `docs/content/reference/auth.md`                                                                 |
| Setting auth up, or adopting an existing better-auth database     | `docs/content/how-to/authentication.md`                                                          |
| MCP sign-in                                                       | `docs/content/how-to/mcp.md`                                                                     |
| How better-auth's tables become lists                             | `docs/topics/sign-in.md`                                                                         |
| Access, credential fields and `input: false` fields               | `docs/content/how-to/authentication.md`, `docs/topics/access-rules.md`, `docs/topics/sign-in.md` |
| The Auth adapter                                                  | `docs/topics/sign-in.md`                                                                         |

## Map of `src/`

- `config/derive-auth-lists.ts`: turns better-auth's own table definitions into lists. `config/plugin.ts`: the plugin.
- `adapter/`: better-auth's database adapter, over the Unsafe surface.
- `server/`: `createAuth`, `buildBetterAuthOptions`, `getSessionFromAuth`.
- `ui/`: the forms. `mcp/`: the session provider for core's MCP handler.

## Rules

### Lists

- **Derive, never transcribe.** Types, nullability, indexes and foreign keys come from better-auth's `getAuthTables`. Fix a wrong column in the derivation.
- **Auth lists ship closed.** An app opens them with `authPlugin({ access })`, keyed by better-auth's model name. A better-auth plugin's table has no such option: the app declares the list itself.
- **A credential field is read-denied whatever the list's access says.** A new better-auth plugin with a live secret adds it to `CREDENTIAL_FIELDS`. `credentialFields` only adds, and `fieldAccess` can never reopen a credential's `read`.
- **A field better-auth marks `input: false` is write-denied**, so `role` with `admin()` cannot be set by its owner. An app reopens it with `fieldAccess`.
- **A field an access rule reads needs its own write rule.** An "update your own row" rule covers every column, so an unguarded `role`, `plan` or `organisationId` lets a user promote themselves.
- **Ids are text**: `'uuid7'` or `'cuid2'`, never `'int autoincrement'`, because the adapter treats an id as a string.
- **The app's `User` may not be the Auth identity.** With a renamed user model the plugin leaves `User` alone, so read the list key from the config.

### Sessions

- `sessionFields` describes a flat projection of better-auth's session. `actor` is reserved, and an app with procedures must include `userId`.
- `getSessionFromAuth` is the only implementation of that projection.
- Pass the projected fields to `getContext(session)`, or call `getContext()` when there is no session. Never `getContext({ session })`.
- `Session` is typed by module augmentation in the app, not generated.
- MCP's client id comes from the token's `azp`, which a claims callback cannot set. Refuse a token without one.

### Building the instance

- `createAuth` returns a proxy and builds on first use. It awaits the config and context again after a failure, so a boot that beat the database recovers. Never cache a settled promise.
- `createAuth` and `buildBetterAuthOptions` share one options builder. Add an option there once.
- `betterAuthOptions` refuses `database`, `plugins` and `additionalFields`, because each has its own option.
- `nextCookies()` is always the last plugin, or a session set in a server action is lost.
- better-auth writes through the Auth adapter, so sign-up and `setRole` ignore list access on purpose. The adapter's transactions take no isolation level.

### Forms

- A form takes `'use server'` actions as props and never an `authClient`. Email actions post with `postAuthEndpoint`, because `auth.api.*` skips the rate limiter. `examples/starter-auth` is the worked example.

## Tests

- `tests/adapter-conformance.test.ts` runs better-auth's own suites. A skipped one says why in the file.
- The `*-e2e.test.ts` suites run in CI's own jobs.
