# @opensaas/stack-core

## 0.52.0

No changes in this release.

## 0.51.1

### Patch Changes

- [#3064](https://github.com/OpenSaasAU/stack/pull/3064) [`54bc190`](https://github.com/OpenSaasAU/stack/commit/54bc190492b4e38482d3bd17ac0a8eceeaa57013) Thanks [@borisno2](https://github.com/borisno2)! - Set up each list on `context.db` when it is first used, so a config with many lists reads and writes faster.

## 0.51.0

### Patch Changes

- [#3058](https://github.com/OpenSaasAU/stack/pull/3058) [`771501a`](https://github.com/OpenSaasAU/stack/commit/771501a7196e87d5f9c71bf8b42a5963f8d513ee) Thanks [@borisno2](https://github.com/borisno2)! - More tests for the Unsafe surface's proxy and for `comparePassword`. Nothing changes for apps.

- [#3062](https://github.com/OpenSaasAU/stack/pull/3062) [`1de6cb2`](https://github.com/OpenSaasAU/stack/commit/1de6cb2ee79cdb2f7ad85fc69811812349cbfc38) Thanks [@borisno2](https://github.com/borisno2)! - More tests for how the Unsafe surface recognises a lazy result. Nothing changes for apps.

- [#3061](https://github.com/OpenSaasAU/stack/pull/3061) [`2df6b31`](https://github.com/OpenSaasAU/stack/commit/2df6b31ce933c134763d7ebebdefc1527f902681) Thanks [@borisno2](https://github.com/borisno2)! - Leave automatic `createdAt` and `updatedAt` out of the create and update types when `db.map` renames the list's table.

## 0.50.0

### Minor Changes

- [#3051](https://github.com/OpenSaasAU/stack/pull/3051) [`632e2c5`](https://github.com/OpenSaasAU/stack/commit/632e2c5036977e1830e40054801813d086ee78db) Thanks [@borisno2](https://github.com/borisno2)! - `db.suppliedByHook` lets a create leave out a required field that a hook fills

      account: relationship({
        ref: 'Account',
        db: { isNullable: false, suppliedByHook: true },
      })

  The generated create type, the MCP create tool and the admin's create form no longer ask for the field. The column stays `NOT NULL`, and a create where no `resolveInput` hook fills it is refused by name.

  A required field declared `access: { write: 'hooks' }`, which no caller may send, is now optional in the generated create type too. Run `opensaas generate` to update your types.

- [#3050](https://github.com/OpenSaasAU/stack/pull/3050) [`d44be55`](https://github.com/OpenSaasAU/stack/commit/d44be55625547af7a1c874e8af6039770f4a7cca) Thanks [@borisno2](https://github.com/borisno2)! - A mistake in the calling code now throws `UsageError`

  `ValidationError` covered both a refusal meant for a person and a misuse of `context.db`, such as a filter on an unknown field or deleting a singleton. The second kind is now a `UsageError`, which extends `ValidationError`, so existing `instanceof ValidationError` checks keep working:

      if (error instanceof ValidationError && !(error instanceof UsageError)) {
        return { error: error.errors.join(' ') }
      }
      throw error

  Its `name` is `UsageError`, so code that compares `error.name` with `'ValidationError'` no longer matches these. Messages are unchanged.

- [#3052](https://github.com/OpenSaasAU/stack/pull/3052) [`3c3985e`](https://github.com/OpenSaasAU/stack/commit/3c3985e5d6ce40e90397b3f202b33f4770acec69) Thanks [@borisno2](https://github.com/borisno2)! - `context.transaction` takes an isolation level

      await context.transaction(
        async (tx) => {
          const taken = await tx.db.Reservation.where({ day: { equals: day } }).first()
          if (!taken) await tx.db.Reservation.create({ data: { day } })
        },
        { isolationLevel: 'Serializable' },
      )

  The levels are `'ReadCommitted'`, `'RepeatableRead'` and `'Serializable'`, and leaving the option out changes nothing. Serializable protects only against other Serializable transactions, so ask for it in every writer of the rule, and retry the whole call on `SerializationFailure`. A nested call that asks for a stronger level than the open transaction has throws `TransactionIsolationError`. A procedure's `context.transaction` takes the option too. `.forUpdate()` on the parent row is still the first choice where there is one.

### Patch Changes

- [#3054](https://github.com/OpenSaasAU/stack/pull/3054) [`586cc6f`](https://github.com/OpenSaasAU/stack/commit/586cc6f684cc8caa50f6fbbad29a6dbcf26fc592) Thanks [@borisno2](https://github.com/borisno2)! - Report a `UsageError` thrown in a procedure to `onUnexpectedError`, and keep it a `UsageError` when an upload throws it

- [#3048](https://github.com/OpenSaasAU/stack/pull/3048) [`9bb03f7`](https://github.com/OpenSaasAU/stack/commit/9bb03f785b219711ba631cfdd92bc2d18ea06040) Thanks [@borisno2](https://github.com/borisno2)! - `select()` takes options declared `as const`, so a field and a scenario table can share one constant.
  `checkRoutes` checks a declared route nested more than five relations deep.

- [#3053](https://github.com/OpenSaasAU/stack/pull/3053) [`c3207b6`](https://github.com/OpenSaasAU/stack/commit/c3207b693861b7041ee93111d4a0206d69484dd3) Thanks [@borisno2](https://github.com/borisno2)! - Stop two `opensaas dev` runs that start together after a crash from opening the same Dev database files

## 0.49.0

### Minor Changes

- [#3033](https://github.com/OpenSaasAU/stack/pull/3033) [`0e394fe`](https://github.com/OpenSaasAU/stack/commit/0e394feb98db5f72bb4ccf62344ab6bcdbb1cfdd) Thanks [@borisno2](https://github.com/borisno2)! - The generated MCP tools refuse an argument they do not declare instead of ignoring it

  `list_<list>_query`, `_create`, `_update` and `_delete` now answer an unknown argument with an `isError` result that names it and lists the arguments the tool takes. Before, `limit` in place of `take` returned the default 10 rows with no sign that it was ignored.

  The `where` of the update and delete tools takes `id` alone. Any other key was dropped, so this call updated the row whatever its status. It is now refused and changes nothing:

  ```json
  { "where": { "id": "post-123", "status": "draft" }, "data": { "title": "New" } }
  ```

  **What to check when you upgrade:** a client, script or saved prompt that sends an extra argument to one of these tools now gets an error. Remove the argument, or use the declared one. The advertised input schemas carry `additionalProperties: false`, so a client that caches `tools/list` should fetch it again. Custom tools, plugin tools and procedures are unchanged.

### Patch Changes

- [#3034](https://github.com/OpenSaasAU/stack/pull/3034) [`fc7243c`](https://github.com/OpenSaasAU/stack/commit/fc7243c9ec91d1753bade0b8675118826fadfe55) Thanks [@borisno2](https://github.com/borisno2)! - Errors about a plugin changing a list's MCP settings no longer cite a decision record that has been retired

- [#3039](https://github.com/OpenSaasAU/stack/pull/3039) [`90e52d5`](https://github.com/OpenSaasAU/stack/commit/90e52d5062d9cd580e73714e40d974fc89518b7e) Thanks [@borisno2](https://github.com/borisno2)! - Drop internal record numbers from three database configuration error messages

- [#3030](https://github.com/OpenSaasAU/stack/pull/3030) [`1fd0612`](https://github.com/OpenSaasAU/stack/commit/1fd0612abf3a9651ef5730650bdd23ef5a3b1568) Thanks [@borisno2](https://github.com/borisno2)! - Error messages from `opensaas generate` no longer cite decision records that have been retired, and the generators guide lists every file generate writes

## 0.48.0

### Minor Changes

- [#3020](https://github.com/OpenSaasAU/stack/pull/3020) [`a390dba`](https://github.com/OpenSaasAU/stack/commit/a390dba41bbc6a5e0ad9e5a9840bec8d52e09c8d) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas graph access` says how each person reaches a list

  A `filter` answer now carries `routes`: the lists from the person to the rows, step by step, read from the filter.

  A rule that loads ids from the database shows no route, so declare it beside the rule. It never decides access:

  ```typescript
  import { withRoutes } from '@opensaas/stack-core'

  query: withRoutes(
    async ({ session, context }) => ({ postId: { in: await myPostIds(session, context) } }),
    ({ session }) =>
      session ? [{ post: { some: { authorId: { equals: session.userId } } } }] : [],
  )
  ```

  `checkRoutes(context, 'Comment')` from `@opensaas/stack-core/testing` fails when the declared routes and the real rule disagree.

### Patch Changes

- [#3019](https://github.com/OpenSaasAU/stack/pull/3019) [`ef6fb1d`](https://github.com/OpenSaasAU/stack/commit/ef6fb1d17d43725cbad95fcc30914db8d0f227fd) Thanks [@borisno2](https://github.com/borisno2)! - Correct the access control guide: a field's `read` rule can ask past the session with `elevate(context)`, so it may safely grant when a related row is absent

- [#3003](https://github.com/OpenSaasAU/stack/pull/3003) [`8e74439`](https://github.com/OpenSaasAU/stack/commit/8e744393840fb829fea19ea4614b47218a94931b) Thanks [@borisno2](https://github.com/borisno2)! - Document that removing a row across a junction list deletes the junction row by default, and test seven admin behaviours that had no test

- [#3015](https://github.com/OpenSaasAU/stack/pull/3015) [`59dc97f`](https://github.com/OpenSaasAU/stack/commit/59dc97f961dcb21a9c999c46ba830d4c47cbbf3a) Thanks [@borisno2](https://github.com/borisno2)! - Correct the hooks guide: transaction-boundary hooks run for the one list a write names, since nested writes no longer exist, and a field the caller may not write throws a `ValidationError` instead of answering `null`

- [#3014](https://github.com/OpenSaasAU/stack/pull/3014) [`9ee71c0`](https://github.com/OpenSaasAU/stack/commit/9ee71c076d27333d8fb5b686060dde3ebd6fd22d) Thanks [@borisno2](https://github.com/borisno2)! - Correct the row lock documentation: a row read with `.forUpdate()` carries its current values, so a capacity check can use the locked row

## 0.47.0

### Minor Changes

- [#3001](https://github.com/OpenSaasAU/stack/pull/3001) [`c1dc93f`](https://github.com/OpenSaasAU/stack/commit/c1dc93f2652fea9535305730f64e92ce8d6dec17) Thanks [@borisno2](https://github.com/borisno2)! - A scenario table can name a fact for its readers: `factLabels: { movedTo: 'New stage' }`. The name is part of the fingerprint and is published with the table. A table that names no fact keeps its fingerprint.

## 0.46.0

### Minor Changes

- [#2998](https://github.com/OpenSaasAU/stack/pull/2998) [`6c33784`](https://github.com/OpenSaasAU/stack/commit/6c33784814d8d180bd56b6a790d1d57cd508bb77) Thanks [@borisno2](https://github.com/borisno2)! - Add scenario tables: state a business rule as every combination of who acts and what is true, and run all of them on the app's real code

  `defineScenarios` and `runScenarios` are in `@opensaas/stack-core/scenarios`. A combination that no row covers, or that two rows cover, fails and is named:

  ```typescript
  export const cancelling = defineScenarios({
    name: 'Cancelling a booking',
    action: 'cancels the booking',
    people: ['member', 'signed out'],
    facts: { starts: ['today', 'tomorrow'] },
    outcomes: ['cancelled', 'refused'],
    rows: [
      { when: { person: 'member', starts: 'tomorrow' }, then: 'cancelled' },
      { when: { person: 'member', starts: 'today' }, then: 'refused' },
      { when: { person: 'signed out' }, then: 'refused' },
    ],
  })

  test('cancelling a booking', () =>
    runScenarios(cancelling, async ({ person, starts }) => {
      const after = await cancelAs(person, await bookingStarting(starts))
      return after === null ? 'refused' : 'cancelled'
    }))
  ```

  Two commands work with a store that keeps the tables people accepted:

  - `opensaas graph publish --scenarios '**/*.scenarios.ts' --scenario-results <folder>` sends the tables and how their cases went. Set `OPENSAAS_SCENARIO_RESULTS` to that folder when the tests run. Without the flag, the payload is unchanged.
  - `opensaas scenarios check '**/*.scenarios.ts' --out comment.md --status status.json` asks whether a pull request changes an accepted table, and writes the old and new outcomes with a link to accept them. It reads `OPENSAAS_SCENARIOS_URL` and `OPENSAAS_SCENARIOS_TOKEN`.

  See the [Scenario Tables guide](https://stack.opensaas.au/docs/how-to/scenarios).

## 0.45.0

### Minor Changes

- [#2991](https://github.com/OpenSaasAU/stack/pull/2991) [`70878c5`](https://github.com/OpenSaasAU/stack/commit/70878c545fa461eb9e0ea29428c655b66914c074) Thanks [@borisno2](https://github.com/borisno2)! - Let a `validate` hook give its refusal a code

  `addValidationError` takes an optional `code`, and the `ValidationError` the write throws lists
  every distinct code on `codes`, so server code can tell one refusal from another without matching
  on its message:

  ```typescript
  addValidationError('This term has finished', { code: 'TERM_CLOSED' })

  if (error instanceof ValidationError && error.codes.includes('TERM_CLOSED')) {
    // handle it
  }
  ```

### Patch Changes

- [#2990](https://github.com/OpenSaasAU/stack/pull/2990) [`dc8511c`](https://github.com/OpenSaasAU/stack/commit/dc8511cd757c941df2ff1e5022146fa878dff446) Thanks [@borisno2](https://github.com/borisno2)! - Add `opensaas graph access`, which writes what each kind of person can do on every list, and `opensaas graph publish --access`, which sends it

  List your app's kinds of people in a module, then run the command where `opensaas.config.ts` is. It runs the access rules without a database:

  ```typescript
  import type { AccessPerson } from '@opensaas/stack-cli/graph'

  const people: AccessPerson[] = [
    { name: 'Member', description: 'Signed in', session: { userId: '<me>' } },
    { name: 'Visitor', description: 'Signed out', session: null },
  ]

  export default people
  ```

  ```bash
  opensaas graph access access-people.ts --out access.json
  opensaas graph publish graph.json patterns --access access.json
  ```

  Each answer is `yes`, `no`, a filter, `no rule`, or `needs data` with the reason. Without `--access`, the published body is unchanged.

## 0.44.2

No changes in this release.

## 0.44.1

No changes in this release.

## 0.44.0

### Minor Changes

- [#2841](https://github.com/OpenSaasAU/stack/pull/2841) [`28ff927`](https://github.com/OpenSaasAU/stack/commit/28ff9277f97110193d389d62eeb29111a272838c) Thanks [@borisno2](https://github.com/borisno2)! - 0.44 moves the stack onto Prisma 8's contract-driven ORM. PostgreSQL is the only provider. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

  **Breaking: queries and the config**

  - Reads are composed on `context.db.<List>`, keyed by the config's PascalCase list name, and run by a terminal: `context.db.Post.where({ published: { equals: true } }).orderBy({ title: 'asc' }).all()`. `first()`, `aggregate()` and `nearest()` are the other terminals. The Prisma-style read methods, `defineFragment`, `runQuery` and `runQueryOne` are gone.
  - Writes take the row's identity and scalars: `create({ data })`, `update({ where: { id }, data })`, `delete({ where: { id } })`. An edge is written with `connect` on the field that owns the foreign key, and `null` clears it. There are no nested writes, and a write takes no `select` or `include`.
  - `context.unsafe` replaces `context.prisma` for application-authored SQL. The secured surface has no SQL escape.
  - `context.transaction` keeps access control and hooks, and `.forUpdate()` takes a row lock inside it. It takes no isolation option. A write that throws inside it rolls the whole transaction back, even when your code catches the error.
  - `isUniqueConstraintViolation` and `isSerializationFailure` replace `uniqueConstraintOf`.
  - `db.idField` picks each list's id type and defaults to `uuid7`. Many-to-many is a declared junction list.
  - Removed config: `db.prismaClientConstructor`, `db.extendPrismaSchema`, `db.joinTableNaming`, `session`, `mcp.auth`, `mcp.resource`, and `'cards'` on a relationship's `ui.displayMode`.
  - A custom field returns `getContractField()` and `outputType` in place of `getPrismaType()` and `getTypeScriptType()`. One that spans several columns must supply `assembleColumns()`.

  **Breaking: access rules and hooks**

  - A relation named in an access rule's filter also gets the related list's own `query` rule.
  - A field's `read` rule denies when it reaches for a relation the read did not deliver whole, so a missing relation can no longer make a rule pass.
  - An operation rule that returns `null` or `undefined` denies.
  - A hook's context has no `sudo()` or `withSession()`. Use `elevate(context)`, which stays in the write's transaction.
  - `context.session` is a frozen copy of the session you pass, and `session.actor` is reserved.
  - `password()` fields are refused in `where` and `orderBy`.
  - An array-form `needs` reaches one hop. The object form reaches any depth.
  - `opensaas generate` refuses more configs, each by name: an owner relationship, a session field or a derived field with no access rule, and names or defaults the database would reject.

  **Breaking: MCP and filters**

  - MCP write tools are off until a list enables them in its own `mcp.tools`, and `mcp.defaultTools` takes `read` only.
  - A custom `McpSessionProvider` receives the `Request` and must return the verified `clientId`.
  - `parseFilterQuery`, `serializeFilterQuery` and `buildFilterWhere` work on a `FilterQuery`, whose tokens carry `values`, `negated` and `kind`.

  **New: data and access**

  - `ownedBy: 'author'` on a list scopes its rows to the user they belong to, and `ownRows('author')` is the same filter for a wider rule.
  - A list's `create` rule receives `inputData`, and a field's `evaluateCreateWhenOmitted` runs its rule when a create leaves the field out.
  - `hookContext` lets a write tell its own hooks something. `isSudo(context)`, `context.isTransactionBound` and `context.transactionId` say how a context was built.
  - Per-list `db.indexes` (partial and unique included) and `db.foreignKeys`, plus `db.extensions`, `db.client` and `db.defaults.timestamp`.
  - `db.foreignKeyNaming`, `db.indexNaming`, `db.idDatabaseDefault` and `db.idField: 'cuid'` adopt a Prisma 7 database without renaming its columns, indexes or ids.
  - `orderBy` places empty values with `nulls`, and a singleton has `getOrThrow()`.
  - Typed errors for a value a column cannot hold, a unique or foreign key violation and a serialization failure or deadlock. A blocked delete says which list still points at the row.

  **New: procedures and MCP**

  - Procedures (`@opensaas/stack-core/procedures`) define an application action once, with input, output, access and named failures. `createProcedureHandler` serves them over HTTP, `createProcedureClient` calls them from the browser with types, `createServerCaller` calls them from server actions, and `createMcpHandlers` serves them as tools. `accessOverrides` widens a rule for one procedure.
  - `session.actor` tells a person on the web from an agent acting for one.
  - The MCP handler serves protocol versions up to 2026-07-28, applies per-list `mcp.scopes`, and takes `mcp.instructions` and an `outputSchema` on a custom tool. `mcp: { defaultField: false }` keeps a large field out of default results.

  **New: the admin and testing**

  - `ui.listView.presets` and `ui.listView.rowActions`, `ui.itemView.fieldMode`, `ui.plural`, `ui.hideCreate`, `ui.hideDelete` and `ui.brand`.
  - A `serverAction` call for `update` or `updateRelated` that sends `opened` writes nothing when the stored value has changed since, and answers with `changed`.
  - The `?search=` grammar gains negation, any-of, OR groups, ranges and "is empty".
  - `createTestContext` and `refusedReads` (`@opensaas/stack-core/testing`) run a fully secured context over an in-process database and find access rules that throw.
  - `@opensaas/stack-core/client-safe` holds what a `'use client'` module may import.

  **Prisma**

  - Install `^8.0.1` of `prisma` and of every `@prisma/orm-*` package you list. Prisma refuses to run from two copies.

## 0.44.0-rc.29

### Minor Changes

- [#2978](https://github.com/OpenSaasAU/stack/pull/2978) [`046b18f`](https://github.com/OpenSaasAU/stack/commit/046b18fb9f3f5c6929bf228ce6eec2cdaf5ed6e4) Thanks [@borisno2](https://github.com/borisno2)! - Editing a cell in place in a relationship table no longer overwrites a change someone made since the cell was opened. The table shows both values and asks which to keep, as the item form does.

  A `serverAction` call can opt in too: send what the cell held as `opened`.

  ```typescript
  await context.serverAction({
    listKey: 'Post',
    action: 'updateRelated',
    id,
    field: 'title',
    value: 'New title',
    opened: 'Old title',
  })
  ```

  When the stored value differs, nothing is written and the answer is `{ updated: false, error, changed }`.

### Patch Changes

- [#2973](https://github.com/OpenSaasAU/stack/pull/2973) [`71534ae`](https://github.com/OpenSaasAU/stack/commit/71534ae3360b26838ef1c61b5a69a23c35d7b7e1) Thanks [@borisno2](https://github.com/borisno2)! - Point the package guides at the docs instead of retired decision records

## 0.44.0-rc.28

### Patch Changes

- [#2468](https://github.com/OpenSaasAU/stack/pull/2468) [`94e8358`](https://github.com/OpenSaasAU/stack/commit/94e8358c069e34b96ee2f75e9581029572abbe59) Thanks [@borisno2](https://github.com/borisno2)! - First release candidate of 0.44

## 0.44.0-alpha.27

### Minor Changes

- [#2968](https://github.com/OpenSaasAU/stack/pull/2968) [`c9aa1cb`](https://github.com/OpenSaasAU/stack/commit/c9aa1cb32c04d433b18c9ca74d5de96433cd0fde) Thanks [@borisno2](https://github.com/borisno2)! - Move to Prisma 8.0.1, the first stable Prisma 8

  The stack now accepts any Prisma 8 release from 8.0.1 instead of one exact release candidate. Give `prisma` and every `@prisma/orm-*` entry in your `package.json` the same range, then install:

      "@prisma/orm-postgres": "^8.0.1",
      "prisma": "^8.0.1"

  From 8.0.0-rc.30 there is nothing to generate, migrate or sign. From an earlier release candidate, follow the deploy guide.

## 0.44.0-alpha.26

### Patch Changes

- [#2967](https://github.com/OpenSaasAU/stack/pull/2967) [`c3d393e`](https://github.com/OpenSaasAU/stack/commit/c3d393ef8a6dfe71ac48626ad782d9aebc193879) Thanks [@borisno2](https://github.com/borisno2)! - An MCP tool's advertised `outputSchema` no longer forbids unnamed keys, so adding an output field doesn't break clients holding an older tool list.

## 0.44.0-alpha.25

### Minor Changes

- [#2957](https://github.com/OpenSaasAU/stack/pull/2957) [`f79a850`](https://github.com/OpenSaasAU/stack/commit/f79a8505462edba58cfafbe24097e4c9bb62d083) Thanks [@borisno2](https://github.com/borisno2)! - Render `select({ ui: { displayMode: 'segmented-control' } })` as a segmented control

  It rendered the dropdown before. `relationship`'s `ui.displayMode` no longer accepts `'cards'`, which never did anything: delete it.

- [#2957](https://github.com/OpenSaasAU/stack/pull/2957) [`f79a850`](https://github.com/OpenSaasAU/stack/commit/f79a8505462edba58cfafbe24097e4c9bb62d083) Thanks [@borisno2](https://github.com/borisno2)! - Tell a user whose session ended that they were signed out, instead of "Access denied"

  A form save refused because the session ended now says "You've been signed out. Sign in again to save.", with a link that opens sign-in in a new tab, and keeps what was typed. `AdminUI` links to `basePath`; set `signInHref` when sign-in lives elsewhere:

  ```tsx
  <AdminUI signInHref="/sign-in" {...props} />
  ```

  `context.serverAction` marks such a refusal with `noSession: true`.

- [#2930](https://github.com/OpenSaasAU/stack/pull/2930) [`cb35ddb`](https://github.com/OpenSaasAU/stack/commit/cb35ddb7273e467b19453e447d8c92448e49be3b) Thanks [@borisno2](https://github.com/borisno2)! - The admin form no longer overwrites a change someone else saved while you had the record open. It shows your value beside the saved one for each field you both changed, and you pick which to keep.

  `context.serverAction`'s `update` takes an optional `opened`, the values the form held when it opened, and answers with `changed` instead of writing when one of them is stored differently now. `context.db` and MCP writes are unchanged.

- [#2957](https://github.com/OpenSaasAU/stack/pull/2957) [`f79a850`](https://github.com/OpenSaasAU/stack/commit/f79a8505462edba58cfafbe24097e4c9bb62d083) Thanks [@borisno2](https://github.com/borisno2)! - Say when a bulk or row action changed fewer records than asked

  A bulk delete that removes nothing, or only some rows, now says so and shows as a warning. A `bulkActions` or `rowActions` handler can return `changed` to get the same:

  ```typescript
  handler: async ({ ids, context }) => {
    let changed = 0
    for (const id of ids) {
      if (await context.db.Post.update({ where: { id }, data: { status: 'published' } })) changed++
    }
    return { message: `Published ${changed} of ${ids.length}`, changed }
  }
  ```

- [#2950](https://github.com/OpenSaasAU/stack/pull/2950) [`b2843c6`](https://github.com/OpenSaasAU/stack/commit/b2843c6f93f1dc482e49bd3e3405c8ce92d683c2) Thanks [@borisno2](https://github.com/borisno2)! - Defaults no longer surprise a create, and `where` refuses what the engine refuses

  - **A `defaultValue` is not a caller write.** A session that may not set a field can now create a row that takes the field's default. Sending the field is still refused. `FieldAccess.allowCreateDefault` did this per field and is removed, so delete it where you set it. To run the rule on an omitted field too, keep `evaluateCreateWhenOmitted: true`. MCP create tools follow the same rule.
  - **A nullable `checkbox()` with no `defaultValue` has no default.** `checkbox({ db: { isNullable: true } })` stores `null` when a create leaves it out, not `false`, and the admin shows it as empty. Pass `defaultValue: false` to keep the old behaviour.
  - **`{ kind: 'now' }` and automatic `createdAt` default to `clock_timestamp()`.** Rows created in one transaction get increasing times. With `now()` they all shared the transaction's start time. The next `opensaas db plan` sets the new default on each of these columns and changes no stored value.
  - **`where` no longer accepts a `from_<List>_<field>` back-relation in its type.** The engine always refused it. `include` still takes it. Run `opensaas generate` to pick up the change.

- [#2943](https://github.com/OpenSaasAU/stack/pull/2943) [`b68838d`](https://github.com/OpenSaasAU/stack/commit/b68838dfd9131659461150314ab1210ef40a909f) Thanks [@borisno2](https://github.com/borisno2)! - A list's `create` rule receives `inputData`, so it can compare the new row with the session

  ```typescript
  access: {
    operation: {
      create: ({ session, inputData }) =>
        session?.userId != null && inputData.authorId === session.userId,
    },
  }
  ```

  A to-one relationship is always under its foreign key, whether the caller wrote `authorId` or `author: { connect: { id } }`. The rule runs before defaults and hooks. Existing rules need no change; code that calls `checkCreateAccess` directly must now pass `inputData`.

- [#2961](https://github.com/OpenSaasAU/stack/pull/2961) [`b084c54`](https://github.com/OpenSaasAU/stack/commit/b084c543215556f4a30ff148bd17bad939ff2c3a) Thanks [@borisno2](https://github.com/borisno2)! - Adopt a Prisma 7 database without renaming its columns

  `db.foreignKeyNaming: 'prisma7'` stores each foreign key in a column named after its relationship field, as Prisma 7 did. The default is still `<field>Id`, and your code uses `<field>Id` either way. Use it with `indexNaming`, and skip `opensaas migrate fk-renames`:

      db: {
        provider: 'postgresql',
        foreignKeyNaming: 'prisma7',
        indexNaming: 'prisma7',
      }

  `db.foreignKey.map` may now equal the field's own name, and a scalar column may share a relationship's name. Prisma 8.0.0-rc.30 fixed the include that mixed the two up.

  `idDatabaseDefault: true` in a list's `db` gives its id a database default too. Set it on a junction list over a Prisma 7 many-to-many table, and `opensaas migrate junction-ids` adds the default, so an app still on Prisma 7 can keep linking rows.

- [#2951](https://github.com/OpenSaasAU/stack/pull/2951) [`62d20ac`](https://github.com/OpenSaasAU/stack/commit/62d20ac6a270a19dd6ff397cef34086ba6889827) Thanks [@borisno2](https://github.com/borisno2)! - Elevate inside a hook, tell a write's hooks something, and find access rules that throw

  `elevate(context)` bypasses access for the context a hook or an access rule was handed. It stays in the write's transaction, so it sees uncommitted rows and rolls back with the caller. It replaces `context.sudo()`, which hooks no longer have:

  ```typescript
  import { elevate } from '@opensaas/stack-core'

  validate: async (args) => {
    if (args.operation !== 'delete') return
    const task = await elevate(args.context)
      .db.Task.where({ project: { some: { id: { equals: args.item.id } } } })
      .first()
    if (task !== null) args.addValidationError('This project still has tasks')
  }
  ```

  A list can declare what a write may tell its own hooks. Every hook of that write reads it from `args.hookContext`; it is never stored, and MCP tools refuse it:

  ```typescript
  Enrolment: list({
    hookContext: { dispatchedByCaller: 'boolean' },
    // …
  })

  await context.db.Enrolment.update({ where, data, hookContext: { dispatchedByCaller: true } })
  ```

  A test that calls a hook directly now passes `hookContext: {}`.

  `refusedReads(context)` from `@opensaas/stack-core/testing` reads every list and relation as one session and returns the reads whose access rules throw.

- [#2952](https://github.com/OpenSaasAU/stack/pull/2952) [`59aee91`](https://github.com/OpenSaasAU/stack/commit/59aee91962d009bda1e997a62722589ca0047115) Thanks [@borisno2](https://github.com/borisno2)! - Keep large fields out of default MCP results, and stop denied searches paying for an embedding

  A generated MCP query no longer returns an `embedding()` unless `fields` names it, and the tool description says so. Any field can do the same:

  ```ts
  body: text({ mcp: { defaultField: false } })
  ```

  `nearest()` accepts a function in place of the vector. It runs only once the search is allowed, and `semanticSearch` and the `semantic_search_*` tools now use it:

  ```ts
  await context.db.Article.nearest('contentEmbedding', () => provider.embed(query), { limit: 5 })
  ```

  MCP `take` and `skip` accept whole numbers from 0 and refuse anything else by name. Two lists whose search tools would share a name are refused with both lists named.

- [#2928](https://github.com/OpenSaasAU/stack/pull/2928) [`623ddbc`](https://github.com/OpenSaasAU/stack/commit/623ddbccbb0bf6207386b1c09483fa1a5593536b) Thanks [@borisno2](https://github.com/borisno2)! - Add `ownedBy` to `list()`: name the relationship that says whose row it is, and each user sees and changes only their own.

  ```typescript
  Post: list({
    ownedBy: 'author',
    fields: { title: text(), author: relationship({ ref: 'User.posts' }) },
    access: { operation: { query: () => true } },
  })
  ```

  New rows belong to the signed-in user, and naming someone else is refused. A rule you write replaces that slot only. `ownRows('author')` is the same filter, for a wider rule such as "the author or an admin".

- [#2961](https://github.com/OpenSaasAU/stack/pull/2961) [`b084c54`](https://github.com/OpenSaasAU/stack/commit/b084c543215556f4a30ff148bd17bad939ff2c3a) Thanks [@borisno2](https://github.com/borisno2)! - Move to Prisma ORM 8.0.0-rc.30 and Prisma CLI 8.0.0-rc.46

  Install the matching versions, run `pnpm generate`, and commit the result. Deploy every pending migration with your current release first, then sign each existing database once after `prisma db migrate`:

      prisma db migrate
      prisma db sign --no-advance-ref

  With pgvector, the generated contract now declares the Postgres extension and `migrations/pgvector/` goes away. An app that has migrations adds one line to its first vector migration. The deploy guide has the steps.

  `postgresExtension` on a `db.extensions` entry names the Postgres extension a pack needs, or the schema to install it in.

  A `db.extensions` name may no longer be `autoincrement`, `extension`, `now`, `postgres15`, `postgresDriver` or `sql`, because the generated contract imports those names.

- [#2949](https://github.com/OpenSaasAU/stack/pull/2949) [`c635384`](https://github.com/OpenSaasAU/stack/commit/c63538483f54a0f1a507008973219ed70c267292) Thanks [@borisno2](https://github.com/borisno2)! - A procedure can declare `accessOverrides`, so it can do what its caller generally may not without `sudo()`

  ```typescript
  export const acceptQuote = procedure({
    // ...
    accessOverrides: {
      Invoice: {
        create: ({ session, inputData }) =>
          session?.accountId != null && inputData.accountId === session.accountId,
      },
    },
  })
  ```

  Each rule replaces the list's own for that procedure's `context.db` calls, transactions included. Rules you do not name stay as they are, field access still applies, and hooks keep the normal rules.

- [#2957](https://github.com/OpenSaasAU/stack/pull/2957) [`f79a850`](https://github.com/OpenSaasAU/stack/commit/f79a8505462edba58cfafbe24097e4c9bb62d083) Thanks [@borisno2](https://github.com/borisno2)! - Add `ui.itemView.fieldMode: 'read'`, and leave out related tables a session can never query

  Use it for a field a hook, a default or `ownedBy` fills in. The item page shows its value with no control, and the create form leaves it out:

  ```typescript
  author: relationship({ ref: 'User.posts', ui: { itemView: { fieldMode: 'read' } } })
  ```

  An item page no longer shows a table for a related list whose `query` rule always refuses the session.

- [#2957](https://github.com/OpenSaasAU/stack/pull/2957) [`f79a850`](https://github.com/OpenSaasAU/stack/commit/f79a8505462edba58cfafbe24097e4c9bb62d083) Thanks [@borisno2](https://github.com/borisno2)! - Name what blocks a delete

  A delete refused because other records point at the row now says "This user still has records in Post. Delete or reassign them first." to a session that may query that list, and names no list to any other. An `onDelete: 'restrict'` foreign key no longer reports "The database refused this operation".

- [#2953](https://github.com/OpenSaasAU/stack/pull/2953) [`e2dad4e`](https://github.com/OpenSaasAU/stack/commit/e2dad4e4c1420a680cfae097b47f8bb46db25539) Thanks [@borisno2](https://github.com/borisno2)! - Let a file or image field index its filename

  Before removing a file, a field checks that no other row still uses it, which scans the table. On a large list, give the check an index:

  ```ts
  attachment: file({ storage: 'documents', db: { indexFilename: true } })
  ```

  It works for the JSON column and the Keystone columns, and adds a migration. A custom field can also ask for a GIN index on its own column with `index: 'gin'` in `getContractField`.

- [#2929](https://github.com/OpenSaasAU/stack/pull/2929) [`5f9cf79`](https://github.com/OpenSaasAU/stack/commit/5f9cf7978bdc63464762c91948ecda427ee70c04) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas generate` stops on three access mistakes it can see in the config, and names the list, the field and the fix:

  - a relationship that says whose row it is, which any user could set to someone else
  - a field in `sessionFields` that users can change on their own row
  - a field made from one with a `read` rule, with no `read` rule itself

  A config that generated before can stop here. Add the rule it asks for, or `() => true` where the field is open on purpose.

### Patch Changes

- [#2954](https://github.com/OpenSaasAU/stack/pull/2954) [`76ab8c1`](https://github.com/OpenSaasAU/stack/commit/76ab8c1a4d7dfef5456245a665ade83b01ac0baa) Thanks [@borisno2](https://github.com/borisno2)! - Log one line, not a stack trace, when the admin already explains a duplicate value to the user

- [#2959](https://github.com/OpenSaasAU/stack/pull/2959) [`6c82858`](https://github.com/OpenSaasAU/stack/commit/6c8285811c0accdbc3102c23dc53cfbe902ce480) Thanks [@borisno2](https://github.com/borisno2)! - `db.indexFilename` is refused at generate on a column that is not `jsonb`, and `opensaas dev` prints config warnings when it holds a change back at start.
  A duplicate value names its fields in the log when the database gives no constraint name, and a blocked delete no longer derives the contract each time.

## 0.44.0-alpha.24

### Patch Changes

- [#2915](https://github.com/OpenSaasAU/stack/pull/2915) [`994c6c6`](https://github.com/OpenSaasAU/stack/commit/994c6c6a5d91af5e5089a7557b40869da3f15f11) Thanks [@borisno2](https://github.com/borisno2)! - A list with `db.idField: 'cuid'` now reads, updates and deletes rows whose existing text id is not cuid-shaped, such as better-auth's 32-character ids. They were treated as missing.

- [#2911](https://github.com/OpenSaasAU/stack/pull/2911) [`9d1c8f6`](https://github.com/OpenSaasAU/stack/commit/9d1c8f6637e8708e6130038bce749daff275a52f) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas dev` offers a rename when a change is held back, and the app says why it stopped ([#2879](https://github.com/OpenSaasAU/stack/issues/2879), [#2880](https://github.com/OpenSaasAU/stack/issues/2880))

  Renaming a field used to plan as a drop and an add, and accepting it lost the data. The loop now prints a command that keeps it:

  ```bash
  pnpm db:update --plan <id> --rename Product.stock:Product.quantity
  ```

  While a change is held back, the app answers with those commands in place of unrelated ORM errors.

- [#2878](https://github.com/OpenSaasAU/stack/pull/2878) [`3f6c69b`](https://github.com/OpenSaasAU/stack/commit/3f6c69bd081734bb907eb992d312a317d2b0327f) Thanks [@borisno2](https://github.com/borisno2)! - A relation included inside an `include()` refinement is now present on the related row's type, including beneath a `select()` and when it is reduced to a count.

- [#2878](https://github.com/OpenSaasAU/stack/pull/2878) [`3f6c69b`](https://github.com/OpenSaasAU/stack/commit/3f6c69bd081734bb907eb992d312a317d2b0327f) Thanks [@borisno2](https://github.com/borisno2)! - Generated types keep `null` on nullable `calendarDay()`, `select()` and other overridden fields ([#2874](https://github.com/OpenSaasAU/stack/issues/2874)), and accept writes to columns whose default is an expression, such as `decimal()` ([#2877](https://github.com/OpenSaasAU/stack/issues/2877)).

- [#2906](https://github.com/OpenSaasAU/stack/pull/2906) [`0c5ab54`](https://github.com/OpenSaasAU/stack/commit/0c5ab54dd79d5c4717a98d1242a258106386c3af) Thanks [@borisno2](https://github.com/borisno2)! - An empty optional `integer()`, `decimal()` or `bigInt()` field no longer blocks saving in the admin with "is required", and clearing one stores `null`.

- [#2920](https://github.com/OpenSaasAU/stack/pull/2920) [`8ef8de1`](https://github.com/OpenSaasAU/stack/commit/8ef8de1b202d4e45369c5e35f3dcaed916749415) Thanks [@borisno2](https://github.com/borisno2)! - Logging, spreading or cloning a row with a `password()` field no longer exposes the hash. Converting the value to a string still returns it.

- [#2914](https://github.com/OpenSaasAU/stack/pull/2914) [`1df9c8b`](https://github.com/OpenSaasAU/stack/commit/1df9c8b03a9990b65c7fdc344808b1a818a2fc15) Thanks [@borisno2](https://github.com/borisno2)! - Documentation comments point to the decision records that apply today instead of five that were replaced.

- [#2913](https://github.com/OpenSaasAU/stack/pull/2913) [`1d6964b`](https://github.com/OpenSaasAU/stack/commit/1d6964bc64f7d48b93407fd9bed334091cfa7589) Thanks [@borisno2](https://github.com/borisno2)! - Point package guidance and TSDoc at the docs that now hold each subject instead of the root CLAUDE.md

- [#2921](https://github.com/OpenSaasAU/stack/pull/2921) [`3dc1d5c`](https://github.com/OpenSaasAU/stack/commit/3dc1d5c0c2da61c1a9939233b629cd6cebb99dda) Thanks [@borisno2](https://github.com/borisno2)! - An access rule written inline on a typed list can return `AND`, `OR` and `NOT` filters, and filters on its relationships. Misspelt names are still compile errors.

- [#2878](https://github.com/OpenSaasAU/stack/pull/2878) [`3f6c69b`](https://github.com/OpenSaasAU/stack/commit/3f6c69bd081734bb907eb992d312a317d2b0327f) Thanks [@borisno2](https://github.com/borisno2)! - `.where()` accepts the value a write accepts, so `{ createdAt: { gte: since.toISOString() } }` type-checks.

- [#2862](https://github.com/OpenSaasAU/stack/pull/2862) [`29117cd`](https://github.com/OpenSaasAU/stack/commit/29117cd17812a208d5e8dbfad344098d5061cfb7) Thanks [@borisno2](https://github.com/borisno2)! - A write that fails validation, including in an app's own `validate` hook, now refuses a key the session may not write exactly as it refuses an unknown key. The refusal runs once in the write pipeline.

## 0.44.0-alpha.23

### Minor Changes

- [#2842](https://github.com/OpenSaasAU/stack/pull/2842) [`d5ae6a5`](https://github.com/OpenSaasAU/stack/commit/d5ae6a54d254163f2c2a3ee2b325a2a12b251ce7) Thanks [@borisno2](https://github.com/borisno2)! - `ColumnsFieldConfig` (from `@opensaas/stack-core/extend`) types a multi-column field builder, so leaving out `assembleColumns` or `outputType` is a compile error. `embedding()` uses it:

  ```typescript
  import type { ColumnsFieldConfig, FieldKeys, TypeInfo } from '@opensaas/stack-core/extend'

  export type MoneyField<
    TTypeInfo extends TypeInfo = TypeInfo,
    TKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
  > = ColumnsFieldConfig<TTypeInfo, TKey> & { type: 'money' }
  ```

- [#2838](https://github.com/OpenSaasAU/stack/pull/2838) [`4d8832a`](https://github.com/OpenSaasAU/stack/commit/4d8832a1705a6799a49f3da9f29976b5917e3244) Thanks [@borisno2](https://github.com/borisno2)! - A field's access can set `evaluateCreateWhenOmitted: true` so its `create` rule also runs when a non-sudo create writes the row without that field, and a denial refuses the create. This lets a rule require a field, such as an owner `connect`, rather than only constrain its value:

  ```ts
  user: relationship({
    ref: 'User',
    access: { create: connectsSessionUser, evaluateCreateWhenOmitted: true },
  })
  ```

- [#2835](https://github.com/OpenSaasAU/stack/pull/2835) [`fca3837`](https://github.com/OpenSaasAU/stack/commit/fca3837a2e6527d4fb7d0722642e3162387f64c0) Thanks [@borisno2](https://github.com/borisno2)! - Serve MCP protocol 2026-07-28 beside the handshake-based versions

  `createMcpHandlers` now answers stateless 2026-07-28 requests, which carry their version and client capabilities in `params._meta`, on the same endpoint as `initialize`-based clients. It implements `server/discover`, checks the `MCP-Protocol-Version`, `Mcp-Method` and `Mcp-Name` headers against the body, refuses an unsupported version with `UnsupportedProtocolVersion` listing the supported ones, and adds `resultType` and the server's identity to every result. Legacy `initialize` now negotiates up to `2025-11-25`, and `notifications/initialized` is answered `202`.

  `opensaas mcp`'s local server moves from `@modelcontextprotocol/sdk` 1.x to `@modelcontextprotocol/server` 2.x and serves both eras over stdio.

- [#2834](https://github.com/OpenSaasAU/stack/pull/2834) [`3e21207`](https://github.com/OpenSaasAU/stack/commit/3e212071e7ec90ea2076f9a1dc45aa1c31d8d5d8) Thanks [@borisno2](https://github.com/borisno2)! - Refuse an MCP custom or plugin tool whose Zod `inputSchema` cannot be converted to JSON Schema

  It used to be advertised as taking no arguments. It is now refused when the config is resolved and when the MCP handlers are created, naming the tool and its list or plugin. Pass a JSON Schema object as `inputSchema` for such a tool. The handlers also copy each tool when they are created, so mutating a tool object afterwards changes neither what is listed nor what is called.

- [#2846](https://github.com/OpenSaasAU/stack/pull/2846) [`1ba766a`](https://github.com/OpenSaasAU/stack/commit/1ba766ab578e6a134c68e9b73df041b47f7c9e56) Thanks [@borisno2](https://github.com/borisno2)! - `orderBy` takes a `nulls` placement alongside the direction, so empty values can sort first or last on either direction:

  ```ts
  const posts = await context.db.Post.orderBy({
    publishedAt: { direction: 'desc', nulls: 'last' },
  }).all()
  ```

  A plain `'asc'` or `'desc'` keeps PostgreSQL's default, where `NULL` sorts last ascending and first descending.

- [#2834](https://github.com/OpenSaasAU/stack/pull/2834) [`3e21207`](https://github.com/OpenSaasAU/stack/commit/3e212071e7ec90ea2076f9a1dc45aa1c31d8d5d8) Thanks [@borisno2](https://github.com/borisno2)! - Add `isSudo(context)`, a public way to tell whether a context was elevated with `sudo()`

  It answers on request, `sudo()`, transaction, hook and `afterTransaction` contexts, so a hook no longer has to read `context._isSudo`:

  ```typescript
  import { isSudo } from '@opensaas/stack-core'

  validate: async ({ context, addValidationError }) => {
    if (isSudo(context)) return
    addValidationError('Only a system write may do this')
  }
  ```

- [#2847](https://github.com/OpenSaasAU/stack/pull/2847) [`55f1c14`](https://github.com/OpenSaasAU/stack/commit/55f1c1455512654136c217fb43fd988a73f636e8) Thanks [@borisno2](https://github.com/borisno2)! - Add `ui.itemView.fieldMode: 'hidden'` to every field, which leaves the field off the admin item (edit) page and out of what that page sends the browser

  Use it for a field that is too large or too internal to render, without denying anyone read access to it:

  ```typescript
  fields: {
    nodes: json({ ui: { itemView: { fieldMode: 'hidden' } } }),
  }
  ```

  The value never reaches the browser on the item page. The create form and list tables are unchanged, and `context.db`, MCP and procedures still return the field to every session its `access.read` allows.

- [#2834](https://github.com/OpenSaasAU/stack/pull/2834) [`3e21207`](https://github.com/OpenSaasAU/stack/commit/3e212071e7ec90ea2076f9a1dc45aa1c31d8d5d8) Thanks [@borisno2](https://github.com/borisno2)! - Remove `mcp.auth`, `mcp.resource` and the `McpAuthConfig` type, which nothing read

  The OAuth scopes and resource that take effect are the ones on Better Auth's `mcp()` plugin in `authPlugin({ betterAuthPlugins })` and on `createBetterAuthMcpAdapter`. Delete `auth` and `resource` from your `mcp` config; a config that still sets them is a type error.

- [#2834](https://github.com/OpenSaasAU/stack/pull/2834) [`3e21207`](https://github.com/OpenSaasAU/stack/commit/3e212071e7ec90ea2076f9a1dc45aa1c31d8d5d8) Thanks [@borisno2](https://github.com/borisno2)! - Remove the unused top-level `session` config key and the `SessionConfig` type

  Nothing read it. A session reaches access control through `getContext(session)` or a host (`createServerCaller`, the procedure and MCP handlers). A config that still sets `session` is now a type error: delete the key.

### Patch Changes

- [#2843](https://github.com/OpenSaasAU/stack/pull/2843) [`14a355a`](https://github.com/OpenSaasAU/stack/commit/14a355a8778bfa0b54169e2bbbfc2f5eaebea7d2) Thanks [@borisno2](https://github.com/borisno2)! - Admin no longer reveals field names the session can never read: `ui.itemView` stays on the server, an unreadable relationship's foreign key leaves the edit form, and a denied field, an unknown field, a query-denied list and an unknown list each get the same answer from the admin's actions ([#2503](https://github.com/OpenSaasAU/stack/issues/2503))

- [#2854](https://github.com/OpenSaasAU/stack/pull/2854) [`d1b9388`](https://github.com/OpenSaasAU/stack/commit/d1b9388a743de280d8dbde637e47f7e1ad24d9d0) Thanks [@borisno2](https://github.com/borisno2)! - A type-invalid value for a field the session may not write is now refused as that field, not reported as a validation error. `relationshipOptions` answers a field the session can never read as it answers an unknown one.

- [#2841](https://github.com/OpenSaasAU/stack/pull/2841) [`28ff927`](https://github.com/OpenSaasAU/stack/commit/28ff9277f97110193d389d62eeb29111a272838c) Thanks [@borisno2](https://github.com/borisno2)! - A snake_case list key's refusal suggests its PascalCase spelling (`blog_post` → `BlogPost`), and a relationship `ref` naming a field the target list lacks is refused by name at generate time.

- [#2842](https://github.com/OpenSaasAU/stack/pull/2842) [`d5ae6a5`](https://github.com/OpenSaasAU/stack/commit/d5ae6a54d254163f2c2a3ee2b325a2a12b251ce7) Thanks [@borisno2](https://github.com/borisno2)! - The engine calls hooks, `resolveOutput` and field rules through their declared argument types, with no casts. Behaviour is unchanged.

- [#2842](https://github.com/OpenSaasAU/stack/pull/2842) [`d5ae6a5`](https://github.com/OpenSaasAU/stack/commit/d5ae6a54d254163f2c2a3ee2b325a2a12b251ce7) Thanks [@borisno2](https://github.com/borisno2)! - The admin, storage's reference check and the type generator read foreign-key names, part columns and singleton status from the List member resolver, and a list with no `fields` no longer throws while its members are walked.

- [#2835](https://github.com/OpenSaasAU/stack/pull/2835) [`fca3837`](https://github.com/OpenSaasAU/stack/commit/fca3837a2e6527d4fb7d0722642e3162387f64c0) Thanks [@borisno2](https://github.com/borisno2)! - The MCP handler rethrows a framework's control flow (`redirect()`, `notFound()`, or anything `isFrameworkControlFlow` recognises) to the host instead of logging it and answering 500.

- [#2838](https://github.com/OpenSaasAU/stack/pull/2838) [`4d8832a`](https://github.com/OpenSaasAU/stack/commit/4d8832a1705a6799a49f3da9f29976b5917e3244) Thanks [@borisno2](https://github.com/borisno2)! - An MCP query one level down a relation can now select a junction row's foreign-key columns (`projectId`), so the far side of a link is reachable; a foreign key whose relationship field denies the session stays refused.

- [#2838](https://github.com/OpenSaasAU/stack/pull/2838) [`4d8832a`](https://github.com/OpenSaasAU/stack/commit/4d8832a1705a6799a49f3da9f29976b5917e3244) Thanks [@borisno2](https://github.com/borisno2)! - MCP query tools accept `{ not: { equals: value } }` and `{ not: { in: [...] } }` in a `where`, alongside the flat `{ not: value }`.

- [#2834](https://github.com/OpenSaasAU/stack/pull/2834) [`3e21207`](https://github.com/OpenSaasAU/stack/commit/3e212071e7ec90ea2076f9a1dc45aa1c31d8d5d8) Thanks [@borisno2](https://github.com/borisno2)! - MCP create and update tools no longer advertise virtual fields, so an agent can't set a field the write ignores; naming one is refused like an unknown field.

- [#1522](https://github.com/OpenSaasAU/stack/pull/1522) [`c322241`](https://github.com/OpenSaasAU/stack/commit/c322241a7a8a293ce6824df13dcb9765cd9479a2) Thanks [@borisno2](https://github.com/borisno2)! - Published tarballs drop source maps and test fixtures and include `CHANGELOG.md`, and the storage packages declare their MIT license.

- [#2837](https://github.com/OpenSaasAU/stack/pull/2837) [`e79f276`](https://github.com/OpenSaasAU/stack/commit/e79f276d2a5ea8a49e70c018a84cd8af5fd5c231) Thanks [@borisno2](https://github.com/borisno2)! - A to-one relationship filter no longer fails the list when the session cannot read the related list's label field: the label text degrades to free text, and `#id` and empty filters still work.

- [#2837](https://github.com/OpenSaasAU/stack/pull/2837) [`e79f276`](https://github.com/OpenSaasAU/stack/commit/e79f276d2a5ea8a49e70c018a84cd8af5fd5c231) Thanks [@borisno2](https://github.com/borisno2)! - `context.serverAction` answers malformed input with `Access denied` instead of throwing, and a bulk delete or bulk action takes at most `BULK_ACTION_ID_LIMIT` (1,000) string ids.

- [#2841](https://github.com/OpenSaasAU/stack/pull/2841) [`28ff927`](https://github.com/OpenSaasAU/stack/commit/28ff9277f97110193d389d62eeb29111a272838c) Thanks [@borisno2](https://github.com/borisno2)! - `next build` with Turbopack no longer warns that the Dev database state-file lookup traces the whole project.

- [#2837](https://github.com/OpenSaasAU/stack/pull/2837) [`e79f276`](https://github.com/OpenSaasAU/stack/commit/e79f276d2a5ea8a49e70c018a84cd8af5fd5c231) Thanks [@borisno2](https://github.com/borisno2)! - `TransactionRolledBackError` now says whether a failed write or a nested `transaction()` callback's own throw rolled the transaction back, and carries that as `origin`.

- [#2853](https://github.com/OpenSaasAU/stack/pull/2853) [`5ed1a88`](https://github.com/OpenSaasAU/stack/commit/5ed1a8852b7951d54356f9add16971b6ba9382de) Thanks [@borisno2](https://github.com/borisno2)! - The admin UI reads foreign-key ownership, including the `invalid` reason, from core's list-member resolver instead of deciding it itself ([#2850](https://github.com/OpenSaasAU/stack/issues/2850))

- [#2834](https://github.com/OpenSaasAU/stack/pull/2834) [`3e21207`](https://github.com/OpenSaasAU/stack/commit/3e212071e7ec90ea2076f9a1dc45aa1c31d8d5d8) Thanks [@borisno2](https://github.com/borisno2)! - Exhaustive list-member switches now throw on an unknown member kind instead of returning it, and a computed field named in `db.indexes` is refused as storing no column.

## 0.44.0-alpha.22

### Minor Changes

- [#2826](https://github.com/OpenSaasAU/stack/pull/2826) [`33c1093`](https://github.com/OpenSaasAU/stack/commit/33c1093acb5ca098d840c72a607070864b310927) Thanks [@borisno2](https://github.com/borisno2)! - Upgrade to Prisma ORM 8.0.0-rc.29 and the `prisma` CLI 8.0.0-rc.45

  A `decimal` field without a precision still reads and writes decimal text, as every other `decimal` field does, rather than the `BigNumber` that Prisma's bare `Decimal` now uses.

  To upgrade an app:

  1. Before upgrading, deploy every pending migration with the release you are on.
  2. Pin every `@prisma/orm-*` package to `8.0.0-rc.29` and `prisma` to `8.0.0-rc.45`, then run `pnpm generate` to re-emit `prisma/contract.d.ts`.
  3. With pgvector (`ragPlugin` or `db.extensions`), the pack's contract space has a new hash. Delete `migrations/pgvector/` and the snapshot under `migrations/snapshots/` that its old `refs/head.json` named, then run `pnpm generate` to write them again. In the first deploy on the new release, sign each existing database once before `prisma db migrate`, as the "Upgrading to Prisma 8.0.0-rc.29" section of the deploy guide shows.
  4. Code on `context.unsafe.orm` calls `updateFirst()` and `deleteFirst()` where it called `update()` and `delete()` on a collection. Scripts that read `prisma ... --json` read one envelope from stdout (`.result`, `.error`) rather than the last line's `.envelope`.

## 0.44.0-alpha.21

### Patch Changes

- [#2816](https://github.com/OpenSaasAU/stack/pull/2816) [`8fab29b`](https://github.com/OpenSaasAU/stack/commit/8fab29b54390c7d7feb55fc8995aea8ff7f6d705) Thanks [@borisno2](https://github.com/borisno2)! - Document that MCP `customTools` handlers have no `transaction`; writes that must succeed together belong in a Procedure exposed with `expose: ['mcp']`.

## 0.44.0-alpha.20

No changes in this release.

## 0.44.0-alpha.19

No changes in this release.

## 0.44.0-alpha.18

No changes in this release.

## 0.44.0-alpha.17

### Minor Changes

- [#2785](https://github.com/OpenSaasAU/stack/pull/2785) [`f711bba`](https://github.com/OpenSaasAU/stack/commit/f711bba3550d867e6f9ff4e67ed6e5b66d0f37a9) Thanks [@borisno2](https://github.com/borisno2)! - Add `resolveForeignKeyOwnership` to `@opensaas/stack-core/client-safe`: a non-throwing answer of `owner`, `inverse` or `invalid` (with a reason) for a relationship field. `shouldHaveForeignKey` is built on it and keeps its contract.

- [#2765](https://github.com/OpenSaasAU/stack/pull/2765) [`f951d47`](https://github.com/OpenSaasAU/stack/commit/f951d47d15e7c1cf2473cccba027b7a07287c758) Thanks [@borisno2](https://github.com/borisno2)! - MCP custom and plugin tools can declare an optional `outputSchema` (Zod or JSON Schema). It is advertised in `tools/list`, and the result is returned as `structuredContent` beside the JSON text block. A Zod schema is checked first, and a result that fails it is answered as a tool error.

  ```ts
  customTools: [
    {
      name: 'summarise',
      description: '…',
      inputSchema,
      outputSchema: z.object({ summary: z.string() }),
      handler,
    },
  ]
  ```

  Generated `list_<list>_<operation>` tools declare no `outputSchema`, so their output stays text-only.

- [#2782](https://github.com/OpenSaasAU/stack/pull/2782) [`db988a3`](https://github.com/OpenSaasAU/stack/commit/db988a3da38019316a22e6547d4a857371e8eef0) Thanks [@borisno2](https://github.com/borisno2)! - `Plugin` takes an optional `dataType` (a `TypeDescriptor`) declaring the type of its `setPluginData` data, e.g. `dataType: "import('@my-org/plugin').MyData"`.

### Patch Changes

- [#2784](https://github.com/OpenSaasAU/stack/pull/2784) [`cdceca1`](https://github.com/OpenSaasAU/stack/commit/cdceca1a26f9d62929eda5908e66aee8fcbeb5c2) Thanks [@borisno2](https://github.com/borisno2)! - `OperationAccess` now defaults its item type to `Record<string, unknown>` instead of `any`, matching `AccessControl`.

## 0.44.0-alpha.16

### Minor Changes

- [#2729](https://github.com/OpenSaasAU/stack/pull/2729) [`44c4411`](https://github.com/OpenSaasAU/stack/commit/44c4411bf4401b422f191fff8792ad4a3a3d7ad6) Thanks [@borisno2](https://github.com/borisno2)! - Add `mcp.instructions`, returned as `instructions` in the MCP `initialize` result so a connecting agent knows how to use the server.

  ```ts
  config({ mcp: { enabled: true, instructions: 'Call list tools before writing.' } })
  ```

## 0.44.0-alpha.15

### Minor Changes

- [#2713](https://github.com/OpenSaasAU/stack/pull/2713) [`6bf2a0d`](https://github.com/OpenSaasAU/stack/commit/6bf2a0d2028cb0380988413d0bff6d2bb5a974cf) Thanks [@borisno2](https://github.com/borisno2)! - Contexts report their transaction state publicly: `context.isTransactionBound` is true inside `context.transaction()` and in a write's hook context, and `context.transactionId` is an opaque `TransactionId` comparable with `===` (a nested `transaction()` joins the outer one and reports the same id).

  ```ts
  if (context.isTransactionBound) throw new Error('refusing to run inside a transaction')
  if (grant.transactionId !== context.transactionId) throw new Error('grant issued elsewhere')
  ```

- [#2727](https://github.com/OpenSaasAU/stack/pull/2727) [`075866f`](https://github.com/OpenSaasAU/stack/commit/075866fea981164feef7f436e4f4fdf0223ec832) Thanks [@borisno2](https://github.com/borisno2)! - The MCP handler negotiates its protocol version (`2025-06-18`, `2025-03-26` or `2024-11-05`, answering an unknown request with the newest) and procedure tools now advertise an `outputSchema` for the result envelope and return it as `structuredContent` alongside the text content.

- [#2749](https://github.com/OpenSaasAU/stack/pull/2749) [`9d2bbea`](https://github.com/OpenSaasAU/stack/commit/9d2bbea702e54f45e547189be13a616e503c65d6) Thanks [@borisno2](https://github.com/borisno2)! - Add opt-in CORS to `createProcedureHandler`

  A page on another origin can now call procedures with the typed client. Pass `cors: true` and list the page's origin in `allowedOrigins`, mount the handler for `OPTIONS` as well as `POST`, and give the client the host's absolute URL with `credentials: 'include'`:

  ```typescript
  export const handleProcedureRequest = createProcedureHandler({
    procedures,
    getContext,
    getSession: (request) => getSessionFromHeaders(request.headers),
    allowedOrigins: ['https://app.example.com'],
    cors: true,
  })

  // app/api/procedures/[name]/route.ts
  export const POST = handleProcedureRequest
  export const OPTIONS = handleProcedureRequest

  // on https://app.example.com
  const call = createProcedureClient<typeof procedures>({
    baseUrl: 'https://api.example.com/api/procedures',
    credentials: 'include',
  })
  ```

  With `cors: true`, a preflight from a listed origin for a procedure exposed to `'web'` is answered 204 with `Access-Control-Allow-Methods: POST` and `Access-Control-Allow-Headers: content-type`, and every answer to a listed origin carries `Access-Control-Allow-Origin`, `Access-Control-Allow-Credentials: true` and `Vary: Origin`. Any other origin, or none, is answered exactly as before, and unknown or unexposed names stay 404. `cors` is off by default, and with it off the host behaves as it did.

### Patch Changes

- [#2745](https://github.com/OpenSaasAU/stack/pull/2745) [`63d8d90`](https://github.com/OpenSaasAU/stack/commit/63d8d909261f72cd2963bcfe25bdd1565c592a6f) Thanks [@borisno2](https://github.com/borisno2)! - Fix `extendList` replacing a list's `mcp.tools`, `mcp.scopes` and `mcp.customTools` whole: they now merge per key, and a plugin changing a key the list already sets throws (ADR-0103).

- [#2746](https://github.com/OpenSaasAU/stack/pull/2746) [`f194b5d`](https://github.com/OpenSaasAU/stack/commit/f194b5db0f47da501e1323beb680628083b6d131) Thanks [@borisno2](https://github.com/borisno2)! - A procedure's database error other than a unique violation or a serialization failure is now `INTERNAL` (500) and redacted instead of `CONFLICT` (409). It is still reported to `onUnexpectedError` with the procedure's name.

- [#2747](https://github.com/OpenSaasAU/stack/pull/2747) [`8a706d0`](https://github.com/OpenSaasAU/stack/commit/8a706d0c6ab28c19c9f4c4121fe2fbde457dbdda) Thanks [@borisno2](https://github.com/borisno2)! - Procedure hosts and the MCP handler serve a snapshot of the registry and plugin tools taken at creation; the typed client never rejects or follows a redirect.

- [#2752](https://github.com/OpenSaasAU/stack/pull/2752) [`b2aae65`](https://github.com/OpenSaasAU/stack/commit/b2aae652f937eab5cccf33153275ccc0fe0f49b0) Thanks [@borisno2](https://github.com/borisno2)! - `createMcpHandlers` snapshots list `mcp.customTools` at creation, so a custom tool added to the config later is neither listed nor callable; the name checks run on that snapshot.

## 0.44.0-alpha.14

### Minor Changes

- [#2701](https://github.com/OpenSaasAU/stack/pull/2701) [`4689429`](https://github.com/OpenSaasAU/stack/commit/468942978af8cff1465b80032ee6b66968ca60de) Thanks [@borisno2](https://github.com/borisno2)! - Narrow `FieldAccess` `create` and `update` slots to their own single-operation args, so a field `update` rule sees `item` as present with no `item!`. `FieldAccessRuleArgs<'read' | 'update'>` is exported for shared helpers.

- [#2712](https://github.com/OpenSaasAU/stack/pull/2712) [`789cafc`](https://github.com/OpenSaasAU/stack/commit/789cafcabfe8c96b6a2727f7283773d2a3134330) Thanks [@borisno2](https://github.com/borisno2)! - Add `getOrThrow()` to singleton lists: same arguments as `get()`, typed non-null, and throws the exported `SingletonRowUnavailableError` where `get()` would answer `null`.

  ```ts
  const settings = await context.db.Settings.getOrThrow()
  ```

### Patch Changes

- [#2710](https://github.com/OpenSaasAU/stack/pull/2710) [`1da91aa`](https://github.com/OpenSaasAU/stack/commit/1da91aa8ba2f2b514c5b7c62dc89555b73797a60) Thanks [@borisno2](https://github.com/borisno2)! - MCP query tools: a refused `where` entry now names the unrecognised key and, on a relation, gives the `some` and foreign-key spellings that work; the advertised `where` description includes a relation example.

- [#2700](https://github.com/OpenSaasAU/stack/pull/2700) [`1ed7a39`](https://github.com/OpenSaasAU/stack/commit/1ed7a39aabda4975647d8f4e1547188d3c47bd9b) Thanks [@borisno2](https://github.com/borisno2)! - A self-referential relationship picker no longer offers the row being edited as its own target. `ui.labelField` is now documented for lists without a `name` or `title` field.

## 0.44.0-alpha.13

No changes in this release.

## 0.44.0-alpha.12

No changes in this release.

## 0.44.0-alpha.11

No changes in this release.

## 0.44.0-alpha.10

### Minor Changes

- [#2555](https://github.com/OpenSaasAU/stack/pull/2555) [`a420d28`](https://github.com/OpenSaasAU/stack/commit/a420d28916d32a52e489b862d87de76fc95fe6ac) Thanks [@dependabot](https://github.com/apps/dependabot)! - Upgrade to Prisma ORM 8.0.0-rc.28 and the `prisma` CLI 8.0.0-rc.40

  The generated contract module now lists the capabilities it requires (`requiredCapabilities: [...postgres15, ...postgresDriver]`), and an include of a list with more than 50 columns now returns its rows instead of failing with `ColumnLimitExceeded`.

  To upgrade an app:

  1. Pin every `@prisma/orm-*` package to `8.0.0-rc.28` and `prisma` to `8.0.0-rc.40`, and list Prisma's platform packages and the driver beside `@prisma/orm-postgres`, which now takes them as peers:

     ```json
     {
       "dependencies": {
         "@prisma/orm-family-sql": "8.0.0-rc.28",
         "@prisma/orm-framework": "8.0.0-rc.28",
         "@prisma/orm-postgres": "8.0.0-rc.28",
         "@prisma/orm-target-postgres": "8.0.0-rc.28",
         "pg": "^8.23.1"
       },
       "devDependencies": { "@types/pg": "^8.23.1", "prisma": "8.0.0-rc.40" }
     }
     ```

  2. Run `pnpm generate` to re-emit `prisma/contract.ts`, `contract.json` and `contract.d.ts`.
  3. Committed `migrations/` written by an earlier release are refused (`MIGRATION.CONTRACT_SNAPSHOT_CONTENT_MISMATCH`), because contract hashes are computed differently. Run Prisma's `contract-hash-inputs` upgrade script (from the 8.0.0-rc.25 → rc.26 upgrade guide in the `prisma-8` skill), or, for a project whose `migrations/app` holds only `refs/db.json`, point that ref at the new `storageHash` from `prisma/contract.json`, delete `migrations/snapshots/` and any `migrations/pgvector/`, then run `pnpm generate` and `pnpm dev` once to write them again.
  4. Before upgrading, deploy every pending migration with the release you are on. In the first deploy on the new release, sign each existing database once before `prisma db migrate`, since its signature still carries the old hash: `prisma db sign --no-advance-ref`, guarded as the "Upgrading from Prisma 8.0.0-rc.25 or earlier" section of the deploy guide shows.
  5. On PostgreSQL, Prisma's own tables move from `prisma_contract` to `prisma` on the next `db update` or `db migrate`, and `prisma_contract.marker` becomes `prisma.signatures`. A custom pool option `verifyMarker` is now `verifyContractSignature`.

### Patch Changes

- [#2609](https://github.com/OpenSaasAU/stack/pull/2609) [`8e35ee2`](https://github.com/OpenSaasAU/stack/commit/8e35ee219a00c975f7b014a5de106e8bd29a30cf) Thanks [@borisno2](https://github.com/borisno2)! - Form usability: whitespace-only required text is refused, a missing required password says "is required", a foreign-key violation no longer reads "The database refused this operation", `select({ ui: { displayMode: 'segmented-control' | 'radio' } })` renders its options, a non-image dropped on an image field says so, required passwords are marked before "Set Password", the error banner drops the "Validation failed:" prefix and the repeat of field errors, and `bigInt` defaults show on create forms.

## 0.44.0-alpha.9

### Patch Changes

- [#2654](https://github.com/OpenSaasAU/stack/pull/2654) [`d18ed78`](https://github.com/OpenSaasAU/stack/commit/d18ed789e1ae3442335ca43dbd30b061a2bbe87c) Thanks [@borisno2](https://github.com/borisno2)! - Remove shortcuts that removed comments used to excuse: bulk delete logs every failing row, the unreachable Prisma 7 transaction branch is gone, ORM collection guards check the members the engine calls, and several casts and `any` constraints are replaced by real types.

## 0.44.0-alpha.8

### Minor Changes

- [#2590](https://github.com/OpenSaasAU/stack/pull/2590) [`fc7c981`](https://github.com/OpenSaasAU/stack/commit/fc7c981ae3f76e58bfed48095af10d402fd0dc26) Thanks [@borisno2](https://github.com/borisno2)! - The Session vocabulary can answer its row-dependent write questions for many stored rows in one read

  The engine context gains `_sessionVocabularyForItems(listKey, ids)`, which reads every stored row in a single identity query and resolves each row's vocabulary exactly as `_sessionVocabularyForItem` does. It is internal plumbing, read by `@opensaas/stack-ui`.

### Patch Changes

- [#2603](https://github.com/OpenSaasAU/stack/pull/2603) [`a71b9bd`](https://github.com/OpenSaasAU/stack/commit/a71b9bd256821d5be53a805f70c247d8eb84a236) Thanks [@borisno2](https://github.com/borisno2)! - A bulk action is now refused, with the generic denial and no handler call, for a session denied the list's `query` access, even when the action has no `hasAccess`.

- [#2594](https://github.com/OpenSaasAU/stack/pull/2594) [`a3d6c85`](https://github.com/OpenSaasAU/stack/commit/a3d6c85a44d84204def2b88fc970ef3ae9bd711c) Thanks [@borisno2](https://github.com/borisno2)! - A Dev database data directory PGlite cannot open now fails with `DevDatabaseCorruptError`, which says to delete it, instead of a raw wasm stack. The examples' `pnpm clean` no longer deletes `.opensaas/dev-db`.

- [#2593](https://github.com/OpenSaasAU/stack/pull/2593) [`579717e`](https://github.com/OpenSaasAU/stack/commit/579717ed37d4c33d989e3785591bd9758cc791c9) Thanks [@borisno2](https://github.com/borisno2)! - A `db.indexNaming: 'prisma7'` name collision on a foreign key now names a remedy that works (a shorter `db.map`, or renaming a relationship field) instead of `db.indexes`.

- [#2600](https://github.com/OpenSaasAU/stack/pull/2600) [`8286cca`](https://github.com/OpenSaasAU/stack/commit/8286cca554eb7a1700faf9faa186dd03a2117647) Thanks [@borisno2](https://github.com/borisno2)! - Writing `null` to a to-one edge whose target the session cannot query is now a silent no-op, so writing a read row back no longer clears an edge the session could not see.

- [#2583](https://github.com/OpenSaasAU/stack/pull/2583) [`cff9269`](https://github.com/OpenSaasAU/stack/commit/cff92692c875b088d51bc1b1043f260615aad86f) Thanks [@borisno2](https://github.com/borisno2)! - `createMcpHandlers` now caps the request body (`maxBodyBytes`, default 1 MiB, answered as a JSON-RPC error with 413), and procedure field errors are truncated to 200 characters so an unknown key is not echoed back in full.

- [#2582](https://github.com/OpenSaasAU/stack/pull/2582) [`ca879cc`](https://github.com/OpenSaasAU/stack/commit/ca879ccfcb19336f9f2fb377537310ffc1df6a0b) Thanks [@borisno2](https://github.com/borisno2)! - Procedure host refusals: a described `z.json()` is reported at its own path, a recursive union with an enum-keyed record is no longer mistaken for `z.json()`, and a null list in `config` is a `ProcedureHostError`.

- [#2581](https://github.com/OpenSaasAU/stack/pull/2581) [`8890a28`](https://github.com/OpenSaasAU/stack/commit/8890a28578c32504c51897462cf672051076290e) Thanks [@borisno2](https://github.com/borisno2)! - Remove an unused `checkAccess` import from the MCP handler

- [#2632](https://github.com/OpenSaasAU/stack/pull/2632) [`1156e6e`](https://github.com/OpenSaasAU/stack/commit/1156e6ea933573dcf0265281273e46e16b6c779c) Thanks [@borisno2](https://github.com/borisno2)! - Remove non-API source comments; behaviour is unchanged. Scaffolded starter templates no longer carry explanatory comments.

- [#2601](https://github.com/OpenSaasAU/stack/pull/2601) [`bedc0cb`](https://github.com/OpenSaasAU/stack/commit/bedc0cbae5888e8b66399f3679f692b40c581d53) Thanks [@borisno2](https://github.com/borisno2)! - `TransactionRolledBackError`'s message no longer says a failure "was caught" when a write that returned `null` caused the rollback.

- [#2611](https://github.com/OpenSaasAU/stack/pull/2611) [`9d1917b`](https://github.com/OpenSaasAU/stack/commit/9d1917b05fff6601bad1e9d78d6255d0a84bc534) Thanks [@borisno2](https://github.com/borisno2)! - A list row-menu Delete refused by a `ValidationError` now shows that message in the status line. Access denials and missing rows still report "not deleted" with no reason.

- [#2584](https://github.com/OpenSaasAU/stack/pull/2584) [`e8edc48`](https://github.com/OpenSaasAU/stack/commit/e8edc4804fbd8b149f0ac5fd8f9d0563f22103b9) Thanks [@borisno2](https://github.com/borisno2)! - Share one runtime-import-graph helper across the no-Node-builtin tests and the client/server graph check.

- [#2591](https://github.com/OpenSaasAU/stack/pull/2591) [`ac4a424`](https://github.com/OpenSaasAU/stack/commit/ac4a42499e942f6f2dd69b6de38bb0be045639c8) Thanks [@borisno2](https://github.com/borisno2)! - Values a column cannot hold now fail as a `ValidationError` naming the field: a required foreign key or non-null column omitted or cleared, deep JSON, lone surrogates in text and JSON, and decimals with more fractional digits than their scale. A malformed id in `where` matches nothing, and in `update`, `delete` and `connect` gives the result a missing row gives. Timestamps with an offset are accepted, and a number of 1e21 or more fits a wide decimal.

- [#2614](https://github.com/OpenSaasAU/stack/pull/2614) [`72d18ec`](https://github.com/OpenSaasAU/stack/commit/72d18ec14be996153a3273298bd20a0e145a6ad8) Thanks [@borisno2](https://github.com/borisno2)! - Including a list with more than 50 columns in an `all()` or `first()` read now fails with `ColumnLimitExceeded`, naming the list and the limit, instead of the generic database error.

## 0.44.0-alpha.7

### Minor Changes

- [#2559](https://github.com/OpenSaasAU/stack/pull/2559) [`9ead1d9`](https://github.com/OpenSaasAU/stack/commit/9ead1d9233bde5ce9c5396fd56b43227cbeabd7a) Thanks [@borisno2](https://github.com/borisno2)! - Every session a host builds carries an actor, so access rules and hooks can tell a person on the web from an agent acting for one

  `session.actor` is a reserved key. The procedure HTTP host sets a human actor and the MCP handler sets an agent actor. Only a host can set it: an `actor` no host created, whether from a token claim, a session provider, a `getSession` result or an object application code passes to `getContext` or `withSession`, is removed before the session reaches an access rule or a hook, and reads as absent.

  ```typescript
  import type { AccessControl } from '@opensaas/stack-core'

  // { kind: 'human', userId, via: 'web' }
  const humansOnly: AccessControl = ({ session }) => session?.actor?.kind === 'human'

  // { kind: 'agent', clientId, onBehalfOf, via: 'mcp' }
  const trustedAgent: AccessControl = ({ session }) =>
    session?.actor?.kind === 'agent' && session.actor.clientId === 'my-first-party-client'
  ```

  An agent's session keeps the user's `userId`, so rules that scope by it still limit the agent to what that user can do. A session no host built (`getContext(session)` in a server component, `withSession`, a test context) has no actor, and an absent actor is never human: check `=== 'human'` or `=== 'agent'`, never `!== 'agent'`. The actor is the same frozen object in access rules, hooks, `sudo()` and `context.transaction()`.

  `context.session` is now a frozen shallow copy of the session you pass, so assigning to it (`context.session.role = …`) throws. The object you passed is not frozen or changed. Rebinding it (`context.session = …`) throws `TypeError` on every context, including the ones hooks, access rules and `context.transaction()` callbacks receive.

  A session must therefore be plain data, or an instance of a class with no private (`#`) fields and no methods that write to it. The copy keeps the prototype but never runs the constructor, so a `Map`, `Date` or array session, or a class reading private state, no longer works.

  **This can break an existing custom MCP session provider.** `McpSession` now requires `clientId`, the OAuth client id the provider verified. A provider that returns a session without one fails to compile, and at runtime every request it authenticates is answered `500`, with the missing field named in the server log (`401` stays the answer for no session). Return the client the credential was issued to, read from the part the authorization server controls and never from a custom claim:

  ```typescript
  import type { McpSessionProvider } from '@opensaas/stack-core/mcp'

  declare function verifyToken(
    request: Request,
  ): Promise<{ subject: string; clientId: string; scopes: string[] } | null>

  export const getSession: McpSessionProvider = async (request) => {
    const verified = await verifyToken(request)
    if (verified === null) return null
    return { userId: verified.subject, clientId: verified.clientId, scopes: verified.scopes }
  }
  ```

  `createBetterAuthMcpAdapter` needs no change in your app: it now carries the verified token's `azp` as `clientId` and refuses a token without one. `clientId` and `actor` are no longer usable as custom claim names or flat session fields over MCP.

  A context built under `withMcpAuth` carries the agent actor too: `mcpSessionToContextSession` now returns `{ userId, actor }`. For a custom provider, `mcpContextSession` from `@opensaas/stack-core/mcp` builds the session the MCP handler builds.

  Other changes that can affect an app:

  - `createProcedureHandler` fails a call with `INTERNAL` when `getSession` resolves a session with no usable `userId`, because it cannot say who is acting. `userId` must be an own property holding a non-empty string or a finite number. With `@opensaas/stack-auth`, `authPlugin({ sessionFields })` must include `userId` for an app that serves procedures; nothing refuses a config without it at startup, and the reported error names the fix.
  - `sessionFields` naming `actor` is refused when the auth instance is created, and by `getSessionFromAuth`.
  - `Session` now declares `actor`, so a `Session` augmentation must not redeclare it, and a rule annotated with an inline all-optional session type (`{ session: { role?: string } | null }`) no longer accepts `Session`. Annotate with `Session` or `AccessControl`.

- [#2553](https://github.com/OpenSaasAU/stack/pull/2553) [`299fd83`](https://github.com/OpenSaasAU/stack/commit/299fd83a50593f4e8eee0265253b750964fd2327) Thanks [@borisno2](https://github.com/borisno2)! - A procedure can run several operations atomically and throw a named failure that rolls them back.

  `run` opens no transaction of its own. Wrap the writes that must succeed together in `context.transaction`; its context is narrowed like the procedure's own (no `sudo`, `unsafe`, `withSession` or `serverAction`, at runtime as well as in the type) and keeps `.forUpdate()` and `advisoryLock`. Declare the outcomes a caller should handle in `failures`, and throw what `fail` constructs:

  ```typescript
  import * as z from 'zod'
  import { procedure } from '@/.opensaas/procedures'

  export const bookSlot = procedure({
    description: 'Book a place in a slot',
    input: z.object({ slotId: z.string() }),
    output: z.object({ bookingId: z.string() }),
    failures: { SLOT_FULL: 'The slot has no places left', NO_SLOT: 'No such slot' },
    access: ({ session }) => session !== null,
    expose: ['web'],
    run: async ({ input, context, fail }) =>
      context.transaction(async (tx) => {
        const held = await tx.db.Slot.where({ id: { equals: input.slotId } })
          .forUpdate()
          .first()
        if (held === null) throw fail('NO_SLOT')

        const booking = await tx.db.Booking.create({ data: { slotId: input.slotId } })
        const slot = await tx.db.Slot.where({ id: { equals: input.slotId } }).first()
        const { taken } = await tx.db.Booking.where({ slotId: { equals: input.slotId } }).aggregate(
          (aggregate) => ({ taken: aggregate.count() }),
        )
        // Thrown after the write: the booking is rolled back.
        if (booking === null || slot === null || taken > slot.capacity) throw fail('SLOT_FULL')
        return { bookingId: booking.id }
      }),
  })
  ```

  `fail` accepts only the codes the procedure declares, so an undeclared code is a compile error, and `ProcedureResultOf<typeof bookSlot>` exposes the declared codes beside the reserved ones. Over HTTP a declared failure answers 200 with `{ success: false, error: { code, message } }`; `VALIDATION` stays 400 with field errors and `RETRY` and `CONFLICT` stay 409. Nothing retries a `RETRY` automatically: it reports that the transaction rolled back, not that work outside it was undone.

  Things to know:

  - `throw` a failure. One returned from `run` or from a transaction callback is treated as thrown, so it still rolls the transaction back and answers its code.
  - A code is upper-case letters, digits and `_`. Declaring a reserved code (`UNAUTHENTICATED`, `DENIED`, `INVALID_INPUT`, `VALIDATION`, `RETRY`, `CONFLICT`, `INTERNAL`) is a compile error and is refused when the procedure is defined.
  - Output is parsed after `run` returns, so output that fails its schema is `INTERNAL` and does not undo a transaction that already committed.
  - A defined procedure's `access` and `run` now take the application context (`{ context }` and `{ input, context }`) and narrow it themselves. This only matters to code that called them directly instead of going through a host.

  See ADR-0086.

- [#2549](https://github.com/OpenSaasAU/stack/pull/2549) [`d7d8b10`](https://github.com/OpenSaasAU/stack/commit/d7d8b1039447305165ffbd1e302f6a320fa93b1a) Thanks [@borisno2](https://github.com/borisno2)! - Bulk actions run in one transaction, and the selection bar behaves like Row actions

  A Bulk action's handler now runs inside one transaction, with its `context` bound
  to it, so a handler that throws part way rolls back every write it made. Keep slow
  external calls out of the handler, since they hold the transaction open.

  In the list view, a Bulk action that cannot reach the server says the result is
  unknown and refreshes. The selection bar is disabled while one runs, and the table
  stays on the current page afterwards. The status line can be dismissed. A refused
  row delete says it may already be gone, or the session may not have access.

  Confirmations now pluralise by English rules ("Delete 2 categories"). A list with
  an irregular plural sets `ui.plural`:

  ```typescript
  const Person = list({ fields: { name: text() }, ui: { plural: 'People' } })
  ```

- [#2549](https://github.com/OpenSaasAU/stack/pull/2549) [`d7d8b10`](https://github.com/OpenSaasAU/stack/commit/d7d8b1039447305165ffbd1e302f6a320fa93b1a) Thanks [@borisno2](https://github.com/borisno2)! - Brand the admin, name lists in the plural, and theme under a strict CSP

  `ui.brand` sets the name, and an optional logo, that the admin shows in place of
  "OpenSaas Admin":

  ```typescript
  export default config({
    db: { provider: 'postgresql' },
    lists: {},
    ui: { brand: { name: 'Acme Console', logo: '/acme.svg' } },
  })
  ```

  Lists are now named in the plural in the sidebar, on list pages, on the
  dashboard and in "Back to …" links, using `ui.plural` when a list sets one.

  `AdminUI` takes a `nonce` for the inline style that carries `ui.theme`. The sidebar
  no longer marks a list active on another list whose URL starts with its own
  (`/post` on `/post-tag`).

- [#2431](https://github.com/OpenSaasAU/stack/pull/2431) [`6422e97`](https://github.com/OpenSaasAU/stack/commit/6422e97c0a5e22a3ae19c5cb2fbe9a076feee34e) Thanks [@borisno2](https://github.com/borisno2)! - Add client-safe entry points so `next build --webpack` builds the admin

  A `'use client'` module that imported from `@opensaas/stack-core` or `@opensaas/stack-ui` pulled the
  server graph into the browser bundle, and webpack refused it (`UnhandledSchemeError: node:async_hooks`).
  Turbopack tolerated the same graph, so only `next build --webpack` failed. The admin's own client
  components now import from two new entries that reach nothing server-side:

  - `@opensaas/stack-core/client-safe` — `getUrlKey`, `getListKeyFromUrl`, `resolveListKeyFromUrl` and the
    filter-query helpers (`parseFilterQuery`, `serializeFilterQuery`, `recordIdFilterToken`, …). The root
    entry still exports the same bindings.
  - `@opensaas/stack-ui/cells` — the cell components and `registerCellComponent`.

  A field-registration module in your app should import from these, never from a package root:

  ```ts
  // lib/register-fields.ts
  'use client'

  // Before: pulled AdminUI and the server graph into the client bundle
  // import { registerFieldComponent } from '@opensaas/stack-ui'
  import { registerFieldComponent } from '@opensaas/stack-ui/fields'
  import { registerCellComponent } from '@opensaas/stack-ui/cells'
  import { getUrlKey } from '@opensaas/stack-core/client-safe'
  ```

  The rag and tiptap registration modules now do the same.

- [#2562](https://github.com/OpenSaasAU/stack/pull/2562) [`76fce00`](https://github.com/OpenSaasAU/stack/commit/76fce00b7ea85b0ac2af8d4f979757d1600912e9) Thanks [@borisno2](https://github.com/borisno2)! - Add `createServerCaller`, the in-process host for procedures, and a session-resolved context for server components

  Server actions call procedures without passing an identity, and server components read through a context whose session comes from the request. Neither takes a session: `getSession` takes no argument and runs on every call, and the session it resolves carries the same human actor the HTTP host sets.

  ```typescript
  // lib/server.ts
  import { createServerCaller } from '@opensaas/stack-core/procedures'
  import { config, getContext } from '@/.opensaas/context'
  import { procedures } from '@/lib/procedures' // declared with `satisfies ProcedureRegistry<Context>`
  import { getSession } from '@/lib/auth'

  const server = createServerCaller({ procedures, config: await config, getContext, getSession })

  export const callProcedure = server.call
  export const getServerContext = server.context
  ```

  ```typescript
  // app/posts/actions.ts
  'use server'

  import { redirect } from 'next/navigation'
  import { callProcedure } from '@/lib/server'

  export async function createPost(formData: FormData) {
    const result = await callProcedure('createPost', { title: String(formData.get('title')) })
    if (!result.success) return result.error
    redirect(`/posts/${result.data.id}`)
  }
  ```

  The caller performs no cookie or `Origin` check. In a server action the protection is Next's own server-action `Origin` check, and only that; a route handler that calls `call` for a mutation must be non-`GET` and check the origin itself (or use `createProcedureHandler`), and outside a request `getSession` must resolve `null`, since any session it resolves is acted on as a human on the web.

  `call` runs the HTTP host's pipeline (exposure, access, input and output parsing, declared failures, redaction) and resolves to the same result, typed per procedure. Only procedures exposed to `'web'` are callable; any other name is `INTERNAL` and reported. A `redirect()` or `notFound()` thrown by the session resolver, the access rule or `run` reaches the framework in-process, and is `INTERNAL` over HTTP.

- [#2425](https://github.com/OpenSaasAU/stack/pull/2425) [`bc97369`](https://github.com/OpenSaasAU/stack/commit/bc973693857be40587c0c6903557cf32fe118ce5) Thanks [@borisno2](https://github.com/borisno2)! - Resolve Session vocabulary answers lazily, one question at a time

  A list's Session vocabulary no longer resolves every rule of the list on the first ask. Each answer (an operation, a field's `read`/`create`/`update`, `filterable`, `sortable`) is asked only when a consumer needs it, and is memoised on its own for the context's life, so asking a related list's `query` and one field's `filterable` asks only those two rules. The whole vocabulary is assembled from the same answers, so no rule is asked twice per context.

  The admin's list view filter labels, Relationship table column labels and link controls, item form relationship options and operation gates ask a related list only the questions they need.

  `resolveNavCounts` behaviour changes:

  - A list whose vocabulary read fails is now omitted and logged instead of rejecting the whole call.
  - A framework's control flow (`redirect()`, `notFound()`) raised by a list's count call (`aggregate`) was previously caught, logged and the badge dropped; it now propagates out of `resolveNavCounts`, as control flow from the vocabulary read already did.

- [#2547](https://github.com/OpenSaasAU/stack/pull/2547) [`878c2ca`](https://github.com/OpenSaasAU/stack/commit/878c2ca8c30b0f7862ce71d639af00bacca7fa6d) Thanks [@borisno2](https://github.com/borisno2)! - Define an application action once as a procedure and call it over HTTP.

  `opensaas generate` now writes `.opensaas/procedures.ts`, a `procedure` builder typed to your own `Context`. Keep procedures in a registry module of your own (never in `opensaas.config.ts`) and serve it with `createProcedureHandler` from `@opensaas/stack-core/procedures`:

  ```typescript
  // lib/procedures.ts
  import * as z from 'zod'
  import { procedure } from '@/.opensaas/procedures'

  export const procedures = {
    createPost: procedure({
      description: 'Create a draft post authored by the caller',
      input: z.object({ title: z.string().min(1) }),
      output: z.object({ id: z.string(), title: z.string() }),
      access: ({ session }) => session !== null,
      expose: ['web'],
      run: async ({ input, context }) => {
        const post = await context.db.Post.create({ data: { title: input.title } })
        if (post === null) throw new Error('Post was not created')
        return post
      },
    }),
  }

  // app/api/procedures/[name]/route.ts
  import { createProcedureHandler } from '@opensaas/stack-core/procedures'
  import { getContext } from '@/.opensaas/context'
  import { procedures } from '@/lib/procedures'
  import { auth } from '@/lib/auth'

  export const POST = createProcedureHandler({
    procedures,
    getContext,
    getSession: async (request) => {
      const result = await auth.api.getSession({ headers: request.headers })
      return result ? { userId: result.user.id } : null
    },
    allowedOrigins: ['http://localhost:3000'],
  })
  ```

  A caller POSTs JSON to `/api/procedures/<name>`. A call that reaches the procedure pipeline gets `{ success: true, data }` or `{ success: false, error: { code, message, fieldErrors? } }`. Transport failures do not use that envelope: 404 (unknown or unexposed name), 405 (not `POST`), 413 (body too large) and 415 (not `application/json`) answer `{ error: "<message>" }` with `error` as a string, so branch on the status first. Description, input, output, access and a non-empty `expose` are required. `run` receives `db`, `session`, `storage` and `plugins` only. A cookie request must come from an allowed origin, any `Authorization` header is refused, and unknown and unexposed names both answer 404. A default `z.object` output schema removes keys it does not declare and a strict one refuses them; a schema that does neither returns whatever `run` returned, and refusing such schemas when the host is created is [#2535](https://github.com/OpenSaasAU/stack/issues/2535). See ADR-0086.

- [#2420](https://github.com/OpenSaasAU/stack/pull/2420) [`4374e65`](https://github.com/OpenSaasAU/stack/commit/4374e651496547cafd7094fbd8330620b088a2ff) Thanks [@borisno2](https://github.com/borisno2)! - `checkFieldAccess` and `isListQueryStaticallyDenied` are gone from core's entry points, nav counts read the Session vocabulary, and the vocabulary rethrows only real framework control flow

  The admin reads the Session vocabulary instead of evaluating access rules itself, so the field-access evaluator leaves `@opensaas/stack-core/internal`, and `isListQueryStaticallyDenied` leaves the root entry point.

  `resolveNavCounts` counts a list only where the session's vocabulary does not deny `query`. A `query` rule returning `null` or `undefined` now shows no nav count instead of a `0`, and a context that resolves no vocabulary counts nothing.

  A rule that throws while the vocabulary or MCP decides what to advertise is rethrown only when it is framework control flow: a string `digest` starting with one of Next.js's control-flow prefixes (`NEXT_REDIRECT`, `NEXT_HTTP_ERROR_FALLBACK`, `NEXT_NOT_FOUND`, `DYNAMIC_SERVER_USAGE`, `BAILOUT_TO_CLIENT_SIDE_RENDERING`, `HANGING_PROMISE_REJECTION`, `NEXT_PRERENDER_INTERRUPTED`), or React's postpone. As Next's `unstable_rethrow` does, an `Error` whose `cause` chain reaches one of those has that cause rethrown, so a rule wrapping `redirect()` in `new Error(message, { cause })` still redirects. Any other throw, including one carrying an unrelated `digest` or an unrelated `cause`, denies that answer and logs a warning.

  `isHookOnlyField(field)` is added to `@opensaas/stack-core/internal`, so the admin marks a Hook-only field without reading its `access` itself.

- [#2516](https://github.com/OpenSaasAU/stack/pull/2516) [`9f17366`](https://github.com/OpenSaasAU/stack/commit/9f17366402cb263793d2a38c8ca52791ed79be1b) Thanks [@borisno2](https://github.com/borisno2)! - `needs` takes an object form that reaches any depth, so a computed field over a chain of relations no longer reads per row (ADR-0085).

  ```ts
  label: virtual({
    type: 'string',
    needs: { enrolment: { student: true, classTerm: ['class', 'term'] } },
    hooks: {
      resolveOutput: ({ item }) => `${item.enrolment?.student?.name ?? ''}`,
    },
  })
  ```

  A column takes `true`. A relation takes `true` for its rows' stored columns, or an array or object for exactly what is named beneath it. Every hop keeps its list's `query` access. The array form still reaches one hop.

  - A synthetic back-relation (`from_<List>_<field>`) is accepted as a key in either form.
  - `pnpm generate` warns when an array form names a relation whose list has a computed field with relation `needs` of its own, and prints the object form.
  - A hook is handed shallow copies of its declared rows, carrying no relation it did not declare and each multi-column field under its own key in place of its part columns.
  - A field `read` rule sees one hop: a relation on a related row is withheld.

  Re-run `pnpm generate` after adopting it.

- [#2566](https://github.com/OpenSaasAU/stack/pull/2566) [`e06f639`](https://github.com/OpenSaasAU/stack/commit/e06f639fb3099b71586771008bdf0be5f9a5f93d) Thanks [@borisno2](https://github.com/borisno2)! - Serve procedures as MCP tools

  Pass the procedure registry to `createMcpHandlers`, and each procedure whose `expose` names `'mcp'` becomes a tool named after it, with its description and its input schema as JSON Schema. A call runs the same pipeline as `createProcedureHandler` under the agent's session, and the tool result's text is the result envelope as JSON (`{ success, data }` or `{ success: false, error: { code, message, fieldErrors? } }`), with `isError` set on a failure. A procedure not exposed to `'mcp'` answers as an unknown tool.

  ```typescript
  import * as z from 'zod'
  import { createMcpHandlers } from '@opensaas/stack-core/mcp'
  import { procedure } from '@/.opensaas/procedures'

  const publishPost = procedure({
    description: 'Publish one of your draft posts',
    input: z.object({ postId: z.string() }),
    output: z.object({ id: z.string() }),
    access: ({ session }) => session !== null,
    expose: ['web', 'mcp'],
    scopes: ['posts:publish'], // omitted: requires mcp.scopes.write; [] requires none
    run: async ({ input, context }) => {
      const post = await context.db.Post.update({
        where: { id: input.postId },
        data: { status: 'published' },
      })
      if (post === null) throw new Error('Post was not published')
      return post
    },
  })

  export const { GET, POST, DELETE } = createMcpHandlers({
    config: await config,
    getSession,
    getContext,
    procedures: { publishPost },
    onUnexpectedProcedureError: (error, name) => console.error(name, error),
  })
  ```

  A procedure is listed only when the token holds its scopes and its access rule admits the session, and both are checked again on every call; a missing scope is `DENIED` with the scope named. The registry is checked when the handlers are created, and an MCP-exposed procedure's input must be an object at its top level. With `procedures`, the context type is inferred from the registry, so the generated `getContext` and `procedure` builder type-check together.

- [#2546](https://github.com/OpenSaasAU/stack/pull/2546) [`a2598d5`](https://github.com/OpenSaasAU/stack/commit/a2598d5613274027b3c9500ad99f4b352547cecf) Thanks [@borisno2](https://github.com/borisno2)! - MCP write tools are now opt-in per list. This changes a default.

  Enabling MCP gives each list its `list_<list>_query` tool and no generated `create`, `update` or `delete` tool. A list enables each write tool deliberately in its own `mcp.tools`; a write tool it has not enabled is neither listed nor callable (`Unknown tool`). An enabled tool still runs the list's access control, hooks and scopes. Custom and plugin tools are unchanged.

  ```typescript
  Post: list({
    fields: { title: text() },
    mcp: { tools: { create: true, update: true } }, // delete stays off
  })
  ```

  `mcp.defaultTools` now takes `read` only. A config setting `create`, `update` or `delete` there, even to `false`, is refused by `config()` and `createMcpHandlers` with an error naming `lists.<List>.mcp.tools.<operation>`. `config()` refuses it even when `mcp.enabled` is not `true`, so an app with MCP switched off and the old `defaultTools` shape must remove those keys too.

  To keep a list's write tools, move them onto the list:

  ```typescript
  // Before
  mcp: { enabled: true, defaultTools: { read: true, create: true, update: true, delete: true } }

  // After
  mcp: { enabled: true, defaultTools: { read: true } }
  // and on each list agents may write to:
  Post: list({ fields: { /* ... */ }, mcp: { tools: { create: true, update: true, delete: true } } })
  ```

- [#2549](https://github.com/OpenSaasAU/stack/pull/2549) [`d7d8b10`](https://github.com/OpenSaasAU/stack/commit/d7d8b1039447305165ffbd1e302f6a320fa93b1a) Thanks [@borisno2](https://github.com/borisno2)! - Relationship tables page in place, link only unlinked records, and can undo an unlink

  A to-many table on the item page now pages through its rows: the footer reads
  "Showing 11–20 of 42 rows" with Previous and Next, driven by a `<field>Page`
  URL parameter, so each table keeps its own page. `ui.itemView.take` is the page size.

  ```typescript
  posts: relationship({ ref: 'Post.author', many: true, ui: { itemView: { take: 20 } } })
  ```

  "Link" now offers only records not already linked to this one. The
  `relationshipOptions` server action takes `linkableFor`, the parent row's id,
  and leaves out records already linked to that row, through a foreign key or a
  junction list:

  ```typescript
  await context.serverAction({
    listKey: 'Author',
    action: 'relationshipOptions',
    field: 'posts',
    linkableFor: authorId,
  })
  ```

  Each row's label cell links to the related record, so rows open from the
  keyboard. Each ✕ is named for its row ("Unlink “Hello world”"). Unlinking shows
  Undo, and the delete confirmation names the row it deletes.

- [#2415](https://github.com/OpenSaasAU/stack/pull/2415) [`59e8d70`](https://github.com/OpenSaasAU/stack/commit/59e8d70029aa90c01373aa8600a665bc538523ce) Thanks [@borisno2](https://github.com/borisno2)! - The Session vocabulary can answer its row-dependent write questions for one stored row

  A consumer naming one row by its id now gets the vocabulary with each `'row-dependent'` write answer resolved for that row, against the stored row, as the write decides: core reads the row by identity exactly as an update does before it decides (every column, no relation), then answers a field's `update` against it as the row's guarded `item`, and the list's `update` and `delete` by the same target resolution a write runs (a filter-returning rule allows only a row its filter matches). A rule reaching for a relation the stored row does not carry answers deny, as the write does, and a row that is not there answers every row-dependent write question deny. A field's `read` is not resolved per row: Field Visibility decides it on each read, against the row that read delivers, so a row-dependent `read` stays `'row-dependent'`. `allow` and `deny` answers pass through without their rules being asked again, a rule that reads the payload stays `'row-dependent'`, and a rule that throws answers deny and is logged. It is disclosure only; the write still decides.

  It is internal plumbing on the engine context (`_sessionVocabularyForItem(listKey, id)`), which `@opensaas/stack-ui` reads for the admin edit form and for `serializeFieldConfigs(context, listKey, 'update', item)`.

- [#2428](https://github.com/OpenSaasAU/stack/pull/2428) [`21bce38`](https://github.com/OpenSaasAU/stack/commit/21bce381ec8a4459bd591c3651962c4d6b21f646) Thanks [@borisno2](https://github.com/borisno2)! - Make the framework control-flow rethrow predicate injectable

  A new `isFrameworkControlFlow` config option recognises a host framework's control flow thrown from inside an access rule, so the Session vocabulary, MCP's advertised vocabulary and the admin's nav counts let it propagate instead of folding it into a logged deny. It is OR'ed with the built-in recognition of Next.js's digests and React's postpone, and the `cause` walk applies to both. A predicate that throws recognises nothing and is reported once, so a rule's own throw still denies.

  ```typescript
  export default config({
    db: { provider: 'postgresql' },
    lists: {},
    isFrameworkControlFlow: (thrown) => thrown instanceof Response,
  })
  ```

  `opensaas generate` now wires Next.js's own `unstable_rethrow` into `.opensaas/context.ts` when the project's `package.json` declares `next`, so new Next control-flow signals are recognised without waiting for core to learn their digests. It is imported lazily, so the bundle still loads under plain Node, where it keeps the built-in recognition. Re-run `pnpm generate` to pick it up. A project without `next` gets the same context as before.

- [#2452](https://github.com/OpenSaasAU/stack/pull/2452) [`dc6ae19`](https://github.com/OpenSaasAU/stack/commit/dc6ae1999ef9b4e02573f308dc8f69f03dabbd8b) Thanks [@borisno2](https://github.com/borisno2)! - Junction-edge detection, the delegate's singleton shape and write-field ownership now ask the List member resolver, so a context built over a config whose list or member names `opensaas generate` refuses throws generate's own error at construction. Generate still runs further checks that context construction does not.

  **Migrating:** a test or script that builds a context over a hand-written config with names `opensaas generate` would refuse (for example a camelCase list key, or a list-only to-many) now fails at `getContext`/`createTestContext`. Fix the config so `pnpm generate` accepts it.

- [#2418](https://github.com/OpenSaasAU/stack/pull/2418) [`4c5d2d2`](https://github.com/OpenSaasAU/stack/commit/4c5d2d275e667287b1ae5443dfb8b41902c84b48) Thanks [@borisno2](https://github.com/borisno2)! - The admin list view reads the Session vocabulary for everything it offers

  The column picker, default columns, Preset views and the Filter builder offer only fields the session can read, sorting follows each field's `sortable` answer, and a field with `isFilterable: false` is absent from every place a filter can be built. A row-dependent readable field stays shown but is neither filterable nor sortable (ADR-0031). Count links and filter-chip labels read the related list's vocabulary, so a related list whose `query` rule returns `false`, `null` or `undefined` gets no link and no label lookup.

  A session denied the list's `query` now sees an explicit "can't be shown here" state instead of an empty table, and keeps the Create button when it may still create (a write-only inbox). A Preset view's search drops every token naming a field the session cannot filter by (a never-readable or row-dependent field, or `isFilterable: false`), and a context that resolves no Session vocabulary shows the list's "could not be loaded" state instead of failing the page.

  `collectFilterSpecs`, `buildListFilterWhere`, `collectFilterSuggestions` and `isFieldFilterableById` now answer from the context's Session vocabulary, which builds each Filter spec once per request: a `read` rule or a spec builder that throws denies that one field and is logged instead of failing the list. They answer for the context's own session and config, so `FilterAccessArgs` no longer takes a `session`, and `listConfig` and `config` must be the context's own. A context core did not build gets no specs and no throw:

  ```ts
  const specs = await collectFilterSpecs(listConfig, 'Post', config, { context })
  ```

  A throw carrying a string `digest` (Next.js's `redirect()`, `notFound()` and dynamic-usage bailouts) now propagates out of the Session vocabulary and the MCP vocabulary instead of being treated as a deny, so a rule that redirects still redirects.

  The internal `_orderableKeys` context member and `collectUnreadableFields` are removed; read `context._sessionVocabulary(listKey)` instead (`fields.get(key)?.sortable`, `fields.get(key)?.read`).

- [#2449](https://github.com/OpenSaasAU/stack/pull/2449) [`e2e18be`](https://github.com/OpenSaasAU/stack/commit/e2e18be4812600f83c924e62d1ece0b05ee0f180) Thanks [@borisno2](https://github.com/borisno2)! - The Write Pipeline's ownership, singleton and part-column checks ask the List member resolver instead of re-deriving them from the config.

  - Writes on a config whose list or member names `opensaas generate` refuses now throw generate's own error.
  - Under sudo, a Synthetic back-relation key whose value is `undefined` is now refused as undeclared, like any other unknown key.
  - `RelationTargetMissingError` is removed from `@opensaas/stack-core`: a `connect` to an undeclared list now fails with generate's refusal, so the error could no longer be thrown.

  **Migrating:** remove any `instanceof RelationTargetMissingError` checks. The same mistake (a relationship whose `ref` names a list that does not exist) is now refused by `pnpm generate`, with a message naming the list and field, before any context is built.

- [#2412](https://github.com/OpenSaasAU/stack/pull/2412) [`ad85f09`](https://github.com/OpenSaasAU/stack/commit/ad85f095916eae5500e6e6b7e77e1ccbff24fa36) Thanks [@borisno2](https://github.com/borisno2)! - Add the Session vocabulary: one answer, per list and context, for what a session may be told ahead of any request (ADR-0084)

  A context core built carries an internal `_sessionVocabulary(listKey)` member. It answers each field's read, create and update as `'allow'`, `'deny'` or `'row-dependent'`, each list operation by the engine's own rule (no rule, `null` and `undefined` deny; `true` or a filter allows), and whether each field is filterable and sortable. System fields (`id`, and automatic `createdAt`/`updatedAt`) have entries too, readable and never writable. A computed field and a relationship side that does not own the foreign key are never writable, and a hook-only field's writes stay denied under sudo. On a singleton list, `delete` is denied for every session, sudo included, and no field is filterable or sortable. A rule that throws, or a field rule that returns a filter, answers deny for that one question and is logged, so one broken rule never takes the rest of the list with it. Each context resolves with its own session and connection, once per list, and keeps the answer for its life: a write's transaction-bound hook context and its `afterTransaction` context each have their own, and a `resolveOutput` hook shares the answer of the read that ran it:

  ```ts
  import { engineContextOf } from '@opensaas/stack-core'

  const vocabulary = await engineContextOf(context)._sessionVocabulary?.('Post')
  vocabulary?.operations.update // 'allow' | 'deny' | 'row-dependent'
  vocabulary?.fields.get('title') // { read, create, update, filterable, sortable, relationship }
  ```

- [#2469](https://github.com/OpenSaasAU/stack/pull/2469) [`2f48eab`](https://github.com/OpenSaasAU/stack/commit/2f48eab7d64911588624fe7e66741c0c0ba540a9) Thanks [@borisno2](https://github.com/borisno2)! - Add `@opensaas/stack-core/db-client`, the server-only subpath for `resolveRuntimeConnection`, and deprecate `@opensaas/stack-core/client`

  `/client` sat beside `/client-safe` and read as browser-safe, but it reaches `pg`. `opensaas generate` now emits the new subpath in `.opensaas/context.ts`. `/client` still resolves to the same bindings, marked `@deprecated`, and is removed at the next major.

  Migration — regenerate (`pnpm generate`) and update any hand-written import:

  ```typescript
  // Before
  import { resolveRuntimeConnection } from '@opensaas/stack-core/client'

  // After
  import { resolveRuntimeConnection } from '@opensaas/stack-core/db-client'
  ```

- [#2462](https://github.com/OpenSaasAU/stack/pull/2462) [`5621a97`](https://github.com/OpenSaasAU/stack/commit/5621a977d4d13104c72d5166301ab8a3d2c535e7) Thanks [@relationship({](https://github.com/relationship({), [@relationship({](https://github.com/relationship({)! - `opensaas generate` refuses a computed (virtual) or multi-column field keyed like another field's foreign-key or part column

  Such a field used to be accepted and then win every name lookup, so the foreign-key or part column it shadowed could not be named in `where`, `orderBy` or `select`. Generate, `deriveContract` and the List member resolver now refuse it with the same message, naming the list, both fields and the fix. A stored field keyed like another field's part column, already refused, now gets the same named message (reason `part-column-collision`):

  ```
  List "Post": fields.authorId collides with the foreign-key column "authorId" that fields.author derives for its relationship. Rename fields.authorId, or remove it and read the key through fields.author.
  ```

  Migration: rename the virtual or multi-column field.

  ```ts
  // Before: refused by generate
  Post: list({
    fields: {
   ref: 'Author' }),
      authorId: virtual({ type: 'string', hooks: { resolveOutput: () => '' } }),
    },
  })

  // After
  Post: list({
    fields: {
   ref: 'Author' }),
      authorLabel: virtual({ type: 'string', hooks: { resolveOutput: () => '' } }),
    },
  })
  ```

- [#2482](https://github.com/OpenSaasAU/stack/pull/2482) [`bab30df`](https://github.com/OpenSaasAU/stack/commit/bab30dfe01663f03ba49717d5c3d688ef0792f42) Thanks [@borisno2](https://github.com/borisno2)! - Require `assembleColumns` on every multi-column field

  A field whose `getContractField` returns `{ kind: 'columns' }` must now supply `assembleColumns`. Without it the field had no value under its own key, so `.select()` returned nothing for it, a `needs` entry naming it gave the hook nothing, and MCP advertised a field it never returned. `opensaas generate` now refuses such a config, and so does building a context over it; each names the list, the field and the member. Generate reports:

  ```
  Profile.avatar (type "avatar") is missing assembleColumns()
  ```

  and context construction throws:

  ```
  Field "Profile.avatar" (type "avatar") is not self-contained: it does not declare assembleColumns(). ...
  ```

  Migration: supply `assembleColumns` on any `kind: 'columns'` field.

  ```typescript
  import type { BaseFieldConfig, TypeInfo } from '@opensaas/stack-core/extend'
  import { z } from 'zod'

  const avatar: BaseFieldConfig<TypeInfo> = {
    type: 'avatar',
    outputType: '{ filename: string; filesize: number } | null',
    getZodSchema: () => z.object({ filename: z.string(), filesize: z.number() }).nullable(),
    getContractField: () => ({
      kind: 'columns',
      columns: [
        { name: 'avatar_filename', type: { pack: 'pg', type: 'text' }, nullable: true },
        { name: 'avatar_filesize', type: { pack: 'pg', type: 'int' }, nullable: true },
      ],
    }),
    assembleColumns: (_fieldName, row) =>
      row.avatar_filename === null
        ? null
        : { filename: row.avatar_filename, filesize: row.avatar_filesize },
    splitColumns: (_fieldName, value) => {
      const parts = typeof value === 'object' && value !== null ? value : {}
      return {
        avatar_filename: 'filename' in parts ? parts.filename : null,
        avatar_filesize: 'filesize' in parts ? parts.filesize : null,
      }
    },
  }
  ```

  `image()`/`file()` in multi-column mode and `embedding()` already supply it.

- [#2561](https://github.com/OpenSaasAU/stack/pull/2561) [`df9191f`](https://github.com/OpenSaasAU/stack/commit/df9191f4b8f9810cc25280a822b8786d03cca3cd) Thanks [@borisno2](https://github.com/borisno2)! - Call procedures from the browser with a typed client.

  `createProcedureClient` from the new `@opensaas/stack-core/procedures/client` entry calls the HTTP host with the name, the input and the result inferred from your registry. Give it the registry's **type**: the import is erased, so the entry is safe in a `'use client'` module and no server code reaches the bundle.

  Declare the registry with `satisfies`, which keeps each procedure's own type:

  ```typescript
  // lib/procedures.ts
  import type { ProcedureRegistry } from '@opensaas/stack-core/procedures'
  import type { Context } from '@/.opensaas/types'

  export const procedures = { createPost, bookSlot } satisfies ProcedureRegistry<Context>
  ```

  ```typescript
  // components/book.ts
  'use client'

  import { createProcedureClient } from '@opensaas/stack-core/procedures/client'
  import type { procedures } from '@/lib/procedures'

  const call = createProcedureClient<typeof procedures>()

  export async function book(slotId: string): Promise<string> {
    const result = await call('bookSlot', { slotId })
    if (result.success) return `Booked ${result.data.bookingId}`
    switch (result.error.code) {
      case 'SLOT_FULL':
        return 'That slot is full'
      case 'transport':
        return 'Could not reach the server'
      default:
        return result.error.message
    }
  }
  ```

  An unknown procedure name or a renamed input field is a compile error (and a registry type that admits any name, an annotated one or a missing type argument, leaves no name callable), and `error.code` is the union of the reserved codes, the codes that procedure declares and `'transport'`. A call never throws: a request the client did not send (an input JSON cannot carry, or a name no host serves), a request that was never answered, a refusal from the host before the pipeline ran (404, 405, 413, 415) and a response that is not a procedure result all resolve to `{ success: false, error: { code: 'transport', reason, status?, message } }` with `reason` `'unsent'`, `'network'`, `'refused'` or `'malformed'`. The client never retries, `RETRY` included, sends no `Authorization` header, and sends the input as given: leaving it out sends an empty body, which is allowed only where the input schema accepts `undefined`. Options are `baseUrl` (default `/api/procedures`), `credentials` (default `'same-origin'`) and `fetch`. A host on the page's own origin needs nothing more. A host on another origin also needs the application to answer the CORS preflight and add the CORS headers itself, since the host sends none. See ADR-0086.

- [#2552](https://github.com/OpenSaasAU/stack/pull/2552) [`6e9c64f`](https://github.com/OpenSaasAU/stack/commit/6e9c64f6afa74705ac5f5a34a5d13829ff4ba4ac) Thanks [@borisno2](https://github.com/borisno2)! - Refuse unsafe procedure definitions when the host is created.

  `createProcedureHandler` now throws `ProcedureHostError`, naming the procedure, the offending part and the fix, for:

  - an `input` or `output` schema that does not convert to JSON Schema on its own side (dates, bigints, output transforms, `z.undefined()`, `z.void()`)
  - the open-ended shapes Zod provides, at any depth: `z.any()`, `z.unknown()`, `z.json()`, a loose object, a `z.looseRecord` or a `z.record` of `any`/`unknown`; and an output object with a `.catchall()`. A hand-written schema that accepts as much is not recognised
  - `z.file()`, which a JSON body cannot carry
  - a `config` option that is not a resolved config, such as an un-awaited promise
  - a name matching the reserved `list_<list>_<operation>` pattern of generated MCP tools
  - a name a list custom tool or a plugin-registered MCP tool already carries, when the host is given the config

  ```typescript
  // app/api/procedures/[name]/route.ts
  import { createProcedureHandler } from '@opensaas/stack-core/procedures'
  import config from '@/opensaas.config'
  import { getContext } from '@/.opensaas/context'
  import { procedures } from '@/lib/procedures'
  import { getSession } from '@/lib/auth'

  export const POST = createProcedureHandler({
    procedures,
    config: await config, // optional: adds the custom and plugin tool name check
    getContext,
    getSession: (request) => getSession(request.headers),
    allowedOrigins: ['http://localhost:3000'],
  })
  ```

  A procedure that takes no input uses `z.object({}).optional()`, one that returns nothing uses `z.null()`, and a date travels as `z.iso.datetime()`. The checks are also exported for other hosts: `assertProcedureRegistry`, `assertProcedureSchemas` and `assertProcedureNamesAvailable`.

### Patch Changes

- [#2488](https://github.com/OpenSaasAU/stack/pull/2488) [`ae613f9`](https://github.com/OpenSaasAU/stack/commit/ae613f9fce8b76eaeb93354e527ad041504cb965) Thanks [@borisno2](https://github.com/borisno2)! - `tx.advisoryLock()` now poisons its transaction when the lock statement fails, so a caught failure still rolls back with the original cause.

- [#2522](https://github.com/OpenSaasAU/stack/pull/2522) [`7cb1192`](https://github.com/OpenSaasAU/stack/commit/7cb1192bc538049ec8f3cd91233a89daf9baafdf) Thanks [@borisno2](https://github.com/borisno2)! - Fix `bigInt` writes given a number or numeric string failing with a raw encode error; validation's coerced bigint now reaches the write.

- [#2471](https://github.com/OpenSaasAU/stack/pull/2471) [`4b768f2`](https://github.com/OpenSaasAU/stack/commit/4b768f232d8fed6af88b292e469e05ffb5203983) Thanks [@borisno2](https://github.com/borisno2)! - Internal restructuring: every write return now goes through Field Visibility's read funnel and carries the visible-row brand.

- [#2451](https://github.com/OpenSaasAU/stack/pull/2451) [`28ff344`](https://github.com/OpenSaasAU/stack/commit/28ff34407741a466cafd21048a8e385b7800652e) Thanks [@borisno2](https://github.com/borisno2)! - Contract derivation, the constraint map and generate-time field-name validation read names and foreign-key ownership from the List member table; the contract is unchanged.
  A `db.indexes`/`db.foreignKeys` entry naming a field with a `computed` descriptor is now refused by name at generate.

- [#2490](https://github.com/OpenSaasAU/stack/pull/2490) [`05e83be`](https://github.com/OpenSaasAU/stack/commit/05e83bed1ce8abc38675036b5eea7da32e97dcbb) Thanks [@borisno2](https://github.com/borisno2)! - The Filter builder reads numeric dates in the viewer's locale order, and a date-only `lte`/range end on a timestamp covers its whole UTC day.

- [#2511](https://github.com/OpenSaasAU/stack/pull/2511) [`c97bea7`](https://github.com/OpenSaasAU/stack/commit/c97bea7e07a22467c1d348b45f7b5295a204a147) Thanks [@borisno2](https://github.com/borisno2)! - A declared field named `constructor`, `toString` or `hasOwnProperty` no longer breaks its list, `__proto__` is refused at generate, a foreign-key/part-column collision names a remedy that works, and a singleton's MCP `query` refuses a `where`.

- [#2528](https://github.com/OpenSaasAU/stack/pull/2528) [`0fe5094`](https://github.com/OpenSaasAU/stack/commit/0fe5094a919b42fb256722ec111b6d5d3d30c885) Thanks [@borisno2](https://github.com/borisno2)! - Fix admin list filters that made the read throw: integer and bigInt values outside the column range and NUL bytes now match nothing, a search too long for the where limit raises `FilterTooLongError`, and the list error panel offers "Clear filters" when the request carried a search.

- [#2543](https://github.com/OpenSaasAU/stack/pull/2543) [`ba3e7ae`](https://github.com/OpenSaasAU/stack/commit/ba3e7ae4127ceea26f1bc8699c385da1412c444c) Thanks [@borisno2](https://github.com/borisno2)! - A field's `afterOperation` hook now runs on create and update only when the field is in the write, matching `beforeOperation`. Delete still runs every field's hook, and `afterTransaction` stays ungated.

- [#2480](https://github.com/OpenSaasAU/stack/pull/2480) [`846f622`](https://github.com/OpenSaasAU/stack/commit/846f622c7e2f080c1d746f7ccd284fba214f5b6a) Thanks [@borisno2](https://github.com/borisno2)! - Fix part columns of a multi-column field without `assembleColumns` reaching a session the field's own `read` rule denies.

- [#2523](https://github.com/OpenSaasAU/stack/pull/2523) [`e790bf1`](https://github.com/OpenSaasAU/stack/commit/e790bf10fe4853fa65df5bf76ec2a4ae6bfda649) Thanks [@borisno2](https://github.com/borisno2)! - `pnpm generate` now refuses configs that fail at apply: a `db.foreignKeys` entry referencing a partial unique, repeating another entry's columns, or pairing mismatched column types; constraint names over 63 bytes; and an index name shared across lists or equal to a table name.

- [#2529](https://github.com/OpenSaasAU/stack/pull/2529) [`2867a27`](https://github.com/OpenSaasAU/stack/commit/2867a279c54d2bea13b3cccdddea7630dc403426) Thanks [@borisno2](https://github.com/borisno2)! - The admin hides nav entries and dashboard cards for lists the session cannot query, and an item page renders read-only with no Save or Delete when a filter-returning `update`/`delete` rule does not match the row. The session vocabulary now answers `'row-dependent'` for a filter-returning `update` or `delete` rule.

- [#2521](https://github.com/OpenSaasAU/stack/pull/2521) [`db8a224`](https://github.com/OpenSaasAU/stack/commit/db8a224028dcd92dc878c27f81df508069360d79) Thanks [@borisno2](https://github.com/borisno2)! - Fix a write through a leaked transaction context firing `beforeTransaction` but never `afterTransaction`; a flush enqueued after the registry drained now runs immediately with the rolled-back outcome.

- [#2474](https://github.com/OpenSaasAU/stack/pull/2474) [`9774d08`](https://github.com/OpenSaasAU/stack/commit/9774d082befd990e392748487bab65fbd916c27c) Thanks [@borisno2](https://github.com/borisno2)! - Internal restructuring: Field Visibility gains a single traversal for reads and write returns with no relation nodes, behind an internal switch that defaults to the existing walks.

- [#2494](https://github.com/OpenSaasAU/stack/pull/2494) [`5501533`](https://github.com/OpenSaasAU/stack/commit/5501533d6a6bd03e22fd8b6bcba95193ce0cf5fa) Thanks [@borisno2](https://github.com/borisno2)! - MCP: write schemas omit relations into lists whose read tool is off, a non-string tool name returns `-32602`, and `ping` answers an empty result.

- [#2514](https://github.com/OpenSaasAU/stack/pull/2514) [`f188f16`](https://github.com/OpenSaasAU/stack/commit/f188f16f01c73358e6bd79587ff5f9a8ba8a7c64) Thanks [@borisno2](https://github.com/borisno2)! - MCP per-list scopes now apply through relations (`fields`, `where`, `orderBy`, `connect`), and `create`/`update` return only the `id` to a token without the list's read scope or read tool.

- [#2518](https://github.com/OpenSaasAU/stack/pull/2518) [`dd3a77f`](https://github.com/OpenSaasAU/stack/commit/dd3a77f35ceff097fe397a56ce43839a58af2cc5) Thanks [@borisno2](https://github.com/borisno2)! - MCP `where`: a throwing `query` rule on an unnamed list no longer fails the query, `__proto__` is refused like on `context.db`, and `in`/`notIn` length and over-deep `AND` get the named cap refusal first.

- [#2475](https://github.com/OpenSaasAU/stack/pull/2475) [`756558e`](https://github.com/OpenSaasAU/stack/commit/756558eee7b8723827ff8770f0b346b43b4bd895) Thanks [@borisno2](https://github.com/borisno2)! - Internal restructuring: Field Visibility's single traversal now also handles reads with plain includes, behind the same internal switch, which still defaults to the existing walks.

- [#2470](https://github.com/OpenSaasAU/stack/pull/2470) [`df46667`](https://github.com/OpenSaasAU/stack/commit/df466677dd0d9a1b3de7cda12cd3901e656b8b3a) Thanks [@borisno2](https://github.com/borisno2)! - Internal restructuring: Field Visibility's tests now run through the secured surface, and its field-strip step drops an unused depth parameter.

- [#2468](https://github.com/OpenSaasAU/stack/pull/2468) [`94e8358`](https://github.com/OpenSaasAU/stack/commit/94e8358c069e34b96ee2f75e9581029572abbe59) Thanks [@borisno2](https://github.com/borisno2)! - Cover the delete path's Session vocabulary clear with a test.

- [#2444](https://github.com/OpenSaasAU/stack/pull/2444) [`6840f89`](https://github.com/OpenSaasAU/stack/commit/6840f89e366f6e52bbe0612628169db6f83fd566) Thanks [@borisno2](https://github.com/borisno2)! - Add an internal List member resolver that answers, once per list, what each usable name on a list is. No call site uses it yet.

- [#2426](https://github.com/OpenSaasAU/stack/pull/2426) [`a4dcb7e`](https://github.com/OpenSaasAU/stack/commit/a4dcb7e45a3aadab0251121d566520cee027b654) Thanks [@borisno2](https://github.com/borisno2)! - Fix the session vocabulary keeping stale answers: a successful write or committed transaction clears it, `rawOpensaasContext` keeps nothing, and a `resolveOutput` hook no longer waits on its own pending answer.

- [#2447](https://github.com/OpenSaasAU/stack/pull/2447) [`dff4310`](https://github.com/OpenSaasAU/stack/commit/dff4310b1cbf901f9ba401b85f33b0200fd81179) Thanks [@borisno2](https://github.com/borisno2)! - MCP asks the List member resolver which names a `where`, `orderBy`, write `data` and singleton read accept, and refuses a config `generate` refuses when its handlers are created.

- [#2466](https://github.com/OpenSaasAU/stack/pull/2466) [`5bd3fc6`](https://github.com/OpenSaasAU/stack/commit/5bd3fc6cd474acc1fea2cffa94d85209ddc913a6) Thanks [@borisno2](https://github.com/borisno2)! - A failed declared-rows fetch for a caller-shaped include now poisons its transaction owner, as every other engine read does.

- [#2424](https://github.com/OpenSaasAU/stack/pull/2424) [`565c4ca`](https://github.com/OpenSaasAU/stack/commit/565c4ca5de288b8c54cf2e3b5c811b44e913bf47) Thanks [@borisno2](https://github.com/borisno2)! - The engine context answers whether a singleton's row is stored, so `serializeItemForForm` can read a singleton without triggering `get()`'s auto-create.

- [#2478](https://github.com/OpenSaasAU/stack/pull/2478) [`1b45d87`](https://github.com/OpenSaasAU/stack/commit/1b45d877684393fb2dd61ac53ac3e4176fb5b322) Thanks [@borisno2](https://github.com/borisno2)! - Internal restructuring: Field Visibility has one implementation, its single traversal; the old walks, the switch between them and the comparison harness are deleted.

- [#2541](https://github.com/OpenSaasAU/stack/pull/2541) [`514a492`](https://github.com/OpenSaasAU/stack/commit/514a492e1d6c4f6c9f926f800c000e79a498f02c) Thanks [@borisno2](https://github.com/borisno2)! - `create`/`update` now throw `ValidationError` when `data` isn't an object, and a list `resolveInput` returning a non-object is rejected instead of silently dropping the payload.

- [#2472](https://github.com/OpenSaasAU/stack/pull/2472) [`5850dd6`](https://github.com/OpenSaasAU/stack/commit/5850dd64bbbda381027f344044ebc803cac76958) Thanks [@borisno2](https://github.com/borisno2)! - Internal restructuring: Field Visibility is one module, driven by the resolved read plan alone, and no longer imports the context module.

- [#2530](https://github.com/OpenSaasAU/stack/pull/2530) [`999eeae`](https://github.com/OpenSaasAU/stack/commit/999eeaeb595196b96f3068303812db790af9c370) Thanks [@borisno2](https://github.com/borisno2)! - Fix a concurrent first `tx.db.<Singleton>.get()` in two transactions aborting the loser's transaction: the auto-create now takes a transaction-scoped advisory lock and re-reads first.

- [#2463](https://github.com/OpenSaasAU/stack/pull/2463) [`a66e95e`](https://github.com/OpenSaasAU/stack/commit/a66e95e1fdbf6fe902b70b3ecd346084647e70cf) Thanks [@borisno2](https://github.com/borisno2)! - The dependency table, synthetic back-relation lookup, multi-column read assembly and singleton checks read from the List member table, so generated contracts and tables are unchanged.
  A multi-column field is now assembled from its `columns` descriptor even without `getColumnNames`, and Field Visibility always resolves the list it reads, so a denied multi-column field's raw part columns never pass through.

- [#2448](https://github.com/OpenSaasAU/stack/pull/2448) [`b3120a1`](https://github.com/OpenSaasAU/stack/commit/b3120a1d6cc843ae53a7865a5d7e8696a3b3c935) Thanks [@borisno2](https://github.com/borisno2)! - Fix `select()` silently dropping a foreign key the list does not own ([#2388](https://github.com/OpenSaasAU/stack/issues/2388)), `distinct`/`distinctOn` refusing one it does own ([#2389](https://github.com/OpenSaasAU/stack/issues/2389)), and an undeclared `createdAt`/`updatedAt` on a list without timestamps being treated as a system field instead of an unknown name ([#2390](https://github.com/OpenSaasAU/stack/issues/2390)).

- [#2476](https://github.com/OpenSaasAU/stack/pull/2476) [`d417e3a`](https://github.com/OpenSaasAU/stack/commit/d417e3a4a1fef505587b6f83edcc6568e9db82e7) Thanks [@borisno2](https://github.com/borisno2)! - refactor(core): the single Field Visibility traversal handles reductions, caller-shaped declared relations and row-lock re-reads, with no hand-off to the old walks ([#2410](https://github.com/OpenSaasAU/stack/issues/2410))

## 0.44.0-alpha.6

### Minor Changes

- [#2201](https://github.com/OpenSaasAU/stack/pull/2201) [`0933b4b`](https://github.com/OpenSaasAU/stack/commit/0933b4bb6e19f56a2629623c3e5facb28fe8af73) Thanks [@dependabot](https://github.com/apps/dependabot)! - Upgrade to Prisma ORM 8.0.0-rc.22 and the `prisma` CLI to 8.0.0-rc.30

  The stack's date and time columns are unchanged: `timestamp()` and `calendarDay()` keep reading and writing ISO strings, and `contract.json` is byte-identical. Prisma ORM now refuses to run from two installed copies, so every `@prisma/orm-*` package and the `prisma` CLI must move together:

  ```json
  {
    "dependencies": { "@prisma/orm-postgres": "8.0.0-rc.22" },
    "devDependencies": { "prisma": "8.0.0-rc.30" }
  }
  ```

  Then run `pnpm generate` and commit what it writes. A project using `ragPlugin` or another pgvector declaration gets a new head for `migrations/pgvector/`: run `prisma db migrate` on each database to move the pack's marker.

- [#2270](https://github.com/OpenSaasAU/stack/pull/2270) [`e5ab353`](https://github.com/OpenSaasAU/stack/commit/e5ab353d7ec1d13c3cc73042deb8744ed95caeb2) Thanks [@borisno2](https://github.com/borisno2)! - The list filter grammar and the Filter builder gain OR groups (ADR-0083)

  `?search=` reads `(a OR b)` as an OR group: rows matching any of its tokens, ANDed with the rest of the query and, as always, with the access filter. Groups do not nest.

  ```
  (status:draft OR author:#0190a3c2-…) views:>100
  (views:1..5 OR title:"Ada (Countess)")
  ```

  **What changes meaning.** Only a matched group: `(` directly before the first token, uppercase `OR` between tokens, and `)` directly after the last, with no member word holding an unquoted parenthesis of its own. Everything else keeps the meaning it had: `a OR b` without parentheses, a lowercase `(a or b)`, a quoted `"OR"`, `(a)`, `-(a OR b)`, unmatched parentheses, nested groups, and a group-like run with a parenthesised word inside, such as `(see OR note(1) later)`, are still free-text words. A URL that already held a matched `(a OR b)` used to search for three words, and now matches either side.

  Each token in a group maps exactly as it would on its own, negation included. A token in a group that cannot map — an unknown field, one the session cannot read, a value the field rejects — stays in place as its free-text alternative and is never dropped; a negated one searches its literal word and is never negated.

  Core: `FilterTerm` is now `FilterToken | FilterGroup` (`{ kind: 'group', tokens }`), and `filterTermTokens`, `filterQueryTokens` and `FILTER_GROUP_KEYWORD` are exported. Code that read `parseFilterQuery(q).terms` as tokens flattens them:

  ```ts
  import { filterQueryTokens, parseFilterQuery } from '@opensaas/stack-core'

  for (const token of filterQueryTokens(parseFilterQuery(search))) {
    // every token, inside groups too
  }
  ```

  UI: chips are joined by **and** / **or** connector buttons. Clicking an **and** joins two chips into a group, drawn as one bordered unit; clicking an **or** splits it. Typing `or ` after a filter adds an alternative to it, which is exactly one filter. Typing `draft or priya` searches for those words by default, as the URL reads them, and offers the whole group as the next suggestion. Typing or pasting `(draft OR priya)` applies that group. A "between" chip whose ends cannot be written as `a..b` stays a `>=`/`<=` pair, and the builder refuses to put it in a group. The list view's zero-results "Remove … to see N rows" counts an OR group as one term and removes it whole, and a column funnel adds its filter outside any group. A group left with one member stops being a group, and the "a second `is` replaces the first" rule applies outside groups only. New `data-slot`s: `filter-builder-group`, `filter-builder-connector` and `filter-builder-alternative`, with matching `group` and `connector` entries in `FilterBuilderClassNames`.

- [#2266](https://github.com/OpenSaasAU/stack/pull/2266) [`245ed13`](https://github.com/OpenSaasAU/stack/commit/245ed137dc768fafd83eb777bdc602af29ae0889) Thanks [@borisno2](https://github.com/borisno2)! - Look up a relationship record in the Filter builder and filter to exactly that record

  Choosing a to-one relationship field in the admin list's Filter builder now lists the first page of its records and searches them as you type. Picking one writes `field:#id`: the chip shows the record's Item label while the URL carries its id. Picking under "does not contain" writes `-field:#id`, and a typed `field:#a,#b` matches either record; their chips show the labels too. Typing without picking still writes label text, shown as "contains". A `#id` the related list cannot hold is shown as the free text the list searches for. A to-many count Cell links to the other list filtered to that row, so an admin can go from an author to all their posts.

  ```text
  /admin/post?search=author:#0190a3c2-7b1e-7000-8000-000000000001
  ```

  `FilterSpec` gains an optional `toIdCondition(id)`, and `FilterFieldSuggestion` an optional `matchesById`. The built-in to-one relationship lowers `#id` through the relation, never the foreign key column, so the related list's `query` access applies and a record the session cannot read matches nothing. The id is parsed with `parseListId` for the related list's id strategy, and an id it cannot hold degrades to free text:

  ```ts
  getFilterSpec: (fieldName, listKey, config) => ({
    // ...
    toIdCondition: (id) => {
      const parsed = parseListId(config, 'User', id)
      return parsed.ok ? { [fieldName]: { some: { id: { equals: parsed.value } } } } : null
    },
  })
  ```

  Core exports `filterTokenRecordId(token)`, `filterValueRecordId(value)`, `recordIdFilterToken(field, id, negated?)` and `isFieldFilterableById(...)`, and the `relationshipOptions` server action answers `{ options, searched }`, where `searched` says whether `search` narrowed the options. `FilterBuilder` takes optional `listKey`, `serverAction` and `recordLabels` props, and the list view resolves the labels server-side through the secured context. Without a `serverAction`, a relationship field takes typed label text only. Cells receive an optional `href`.

  Meaning change: on a field with `toIdCondition`, an unquoted value starting with `#` is now an id. A bookmarked `author:#abc` that used to mean "author's label contains #abc" now means the record with id `abc`, or free text when `abc` is not a valid id. Quote it (`author:"#abc"`) to keep the label search.

- [#2232](https://github.com/OpenSaasAU/stack/pull/2232) [`fa03c43`](https://github.com/OpenSaasAU/stack/commit/fa03c4313851a5f2caf016190843bb8a21f15f41) Thanks [@borisno2](https://github.com/borisno2)! - A field's `read` rule now denies when it reaches for a relation the row does not carry, closing a count, a `combine` of counts or an absent relation making a rule fail open.

  This changes what rules see. A relation the read did not deliver whole — not included, narrowed by the caller with `where`, `limit`, `offset`, `orderBy`, `select` or a nested `include`, or reduced to counts with no rows — is withheld, and reading it denies that rule. A foreign key's rule takes the same decision on the same rows as every other rule on the row.

  ```typescript
  const notes = relationship({
    ref: 'Note.ticket',
    many: true,
    access: { read: ({ item }) => !item.notes?.some((note) => note.private) },
  })

  await context.db.Ticket.include('notes').all() // decides on the rows, as before
  await context.db.Ticket.include('notes', (rows) => rows.count()).all() // denies, and used to pass
  await context.db.Ticket.include('notes', (rows) => rows.limit(10)).all() // denies, and used to pass
  ```

  - A rule that throws the `TypeError` of reading it, like `item.logs.length`, denies rather than failing the read, so the admin item view renders where it showed "Item not found". The section says it can't be shown, and the list view shows no count, rather than a false empty or `0`.
  - An included to-one the related list's access left out is withheld, not `null`, so `!item.owner?.banned` no longer grants under `include('owner')`. `null` on a to-one with no foreign key set is a real answer. The inverse side of a one-to-one has no column to tell the two apart, so a rule reading it denies whenever the related list's access can leave a row out, even where there is no row. Rules that never read a relation, like an ownership check, are unaffected.
  - A rule that catches a throw from `item` is now row-dependent, so `select` and `where` can no longer open it.
  - A rule that enumerates or spreads `item` denies on a row withholding any relation, and a rule that writes through `item` denies and changes nothing. Use `toSorted()` rather than `sort()` on a relation.
  - Everything a rule can see of a related list is what the session can see, so never grant on an absence there. Grant on a row the session can see, or keep the fact in a column on the row that only rises. See "What a read rule sees" in the access control docs and ADR-0082.

- [#2258](https://github.com/OpenSaasAU/stack/pull/2258) [`fb1a7a6`](https://github.com/OpenSaasAU/stack/commit/fb1a7a63429586f3ead4fbd9ab506e9aa9b50847) Thanks [@borisno2](https://github.com/borisno2)! - Core owns one structured filter query, with a parser and serialiser that are true inverses (ADR-0083)

  Breaking: `FilterToken` drops `value` and `raw` for `kind`, `negated` and `values`, each value carrying its own `quoted`, and `parseFilterQuery`, `serializeFilterQuery` and `buildFilterWhere` now take or return a `FilterQuery`. `@opensaas/stack-ui` removes `queryToState`, `stateToQuery`, `FilterRow` and `FilterBuilderState`.

  Migrating from the removed UI helpers and the old token shape:

  ```ts
  // Before
  import { queryToState, stateToQuery } from '@opensaas/stack-ui'
  const state = queryToState(search)
  const next = stateToQuery(state)
  token.value

  // After
  import {
    filterQueryTokens,
    isFieldConditionToken,
    parseFilterQuery,
    serializeFilterQuery,
  } from '@opensaas/stack-core'
  const query = parseFilterQuery(search)
  const rows = filterQueryTokens(query).filter((token) =>
    isFieldConditionToken(token, operatorsFor),
  )
  const next = serializeFilterQuery(query)
  token.values[0]
  ```

  `parseFilterQuery` returns a `FilterQuery`, an AND of terms, and `serializeFilterQuery` and `buildFilterWhere` take one. The grammar is today's: a parsed token is never negated and carries exactly one value, and a leading `-` or a `,` is part of the value. The parser never throws, and for every query it returns, `parseFilterQuery(serializeFilterQuery(query))` gives that query back, with `quoted` set where the serialiser had to quote. `isEmptyFilterToken` and `isFieldConditionToken` are exported so callers share the engine's rules for which tokens filter nothing and which map through a field.

  ```ts
  import { parseFilterQuery, serializeFilterQuery } from '@opensaas/stack-core'

  const query = parseFilterQuery('title:"Ada \\"the Countess\\"" "status:draft"')
  // query.terms[0]: { kind: 'token', field: 'title', operator: 'eq', negated: false,
  //                   values: ['Ada "the Countess"'], quoted: true }
  // query.terms[1]: { kind: 'token', field: null, ..., values: ['status:draft'], quoted: true }
  serializeFilterQuery(query) // 'title:"Ada \\"the Countess\\"" "status:draft"'
  ```

  Two round-trip defects are fixed: an embedded quote is written as `\"` inside a quoted value, and a quoted `"status:draft"` stays a free-text word instead of coming back as a `status` filter.

  Some existing `?search=` URLs now read differently:

  - Inside a quoted value, `\"` is a literal quote and `\\` a literal backslash, so a quoted value containing either reads differently. A value the old serialiser wrote ending in a backslash, `name:"my dir\" beta`, no longer closes its quote.
  - Every whitespace character, including a non-breaking space, separates tokens.

  `serializeFilterQuery` now writes every term, so a token with an empty value is written as `field:` or `""` instead of being dropped. Remove empty tokens before serialising, with `isEmptyFilterToken`, when the result should not carry them. It also quotes a value containing a comma or any whitespace, and a free-text word starting with `-`, so `title:a,b` is written `title:"a,b"` with the same meaning.

  `FilterBuilder` builds on core's parser and serialiser directly. Its props are unchanged. It keeps an unchanged query in the order it was written and never writes an empty row or empty token into the URL.

- [#2265](https://github.com/OpenSaasAU/stack/pull/2265) [`d348bba`](https://github.com/OpenSaasAU/stack/commit/d348bba8c21c466b1d0fa4645b12ca757be7c02f) Thanks [@!](https://github.com/!)! - The list filter grammar gains "is not", "is any of" and "is empty" (ADR-0083)

  `?search=` now reads a leading `-` as negation, a comma list as several values and `field:!` as "is empty":

  ```
  -category:product        # is not product, rows with no category included
  status:draft,review      # is any of
    -author:!      # is empty / is not empty
  ```

  The engine composes `NOT` and `OR` around each field's existing `toCondition`, so a third-party field gets negation and any-of with no changes. To offer "is empty", a Filter spec states what empty means with the new optional `empty` member:

  ```ts
  getFilterSpec: (fieldName) => ({
    operators: ['eq'],
    toCondition: (operator, value) =>
      operator === 'eq' ? { [fieldName]: { equals: value } } : null,
    empty: { [fieldName]: { equals: null } },
    suggestions: { valueSource: { kind: 'none' } },
  })
  ```

  Every core field that can be empty sets it, and `collectFilterSuggestions` reports it as `canBeEmpty: true`. A negated token is ORed with the field's `empty` condition, so "is not" keeps the rows with no value, unless the spec's new optional `negation` says `NOT` alone already does (`'includesEmpty'`, as on a to-one relationship) or only restates another condition (`'redundant'`, as on a to-many count, where the builder then offers no "is not"). A token that cannot map in any part is searched as one free-text word, the new `filterTokenFreeTextWord(token)`, which is also what its chip shows. A positive token searches its values with the field name dropped (`status:draft,bogus` searches `draft,bogus`); a negated one searches its whole literal and is never negated (`-secret:x` on a field the session cannot read searches `-secret:x`).

  `FilterToken` now carries its quoting per value — `values: Array<{ text, quoted }>` replaces `values: string[]` and the token-level `quoted` — and its `operator` is a `FilterTokenOperator` (`FilterOperator | 'empty'`). `isFieldConditionToken` takes a lookup returning `{ operators, canBeEmpty }`, so a `FilterFieldSuggestion` can be passed straight in. The comparison prefixes are exported once as `FILTER_OPERATOR_PREFIXES` and `FILTER_COMPARISON_PREFIXES`.

  The Filter builder offers "is not" / "does not contain", "is any of" (a multi-select list building one chip) and "is empty" / "is not empty" where the field can be empty, reads phrases such as `status is not draft`, `views != 3` and `author is empty`, and hydrates each shape from the URL as a chip. It adds the `filter-builder-option-check` slot, and an "is empty" chip renders no `filter-builder-chip-value` part.

- [#2264](https://github.com/OpenSaasAU/stack/pull/2264) [`00ffa44`](https://github.com/OpenSaasAU/stack/commit/00ffa44bc8143783cb073ecb807f710028ae553d) Thanks [@borisno2](https://github.com/borisno2)! - Replace the list view's Filter builder row form with a single filter bar

  The Filter builder is now one bar where an admin types and suggestions build the
  `?search=` query. Focusing it lists every filterable field; typing suggests
  matching fields, config-enumerated values (`draft` offers "Status is Draft"),
  plain phrases such as `views > 5000` or `status is draft`, and always a free-text
  search. Choosing a field goes straight to its values, and Tab or a click switches
  the condition. Each committed Filter token becomes a chip that can be edited by
  clicking it, removed singly or cleared with the rest. Every commit applies at
  once through `router.push` inside a transition, so the rows stay visible and Back
  steps through changes; there is no Apply button, and partly typed text never
  navigates. `/` focuses the bar, the arrows and Backspace select and remove chips,
  and Esc cancels. The bar is a labelled combobox using `aria-activedescendant`.

  `FilterBuilder` keeps its `suggestions`, `defaultValue` and `onApply` props, and
  gains optional `label` and `resultCount`:

  ```tsx
  <FilterBuilder
    suggestions={suggestions}
    defaultValue={search}
    onApply={(query) => router.push(`?search=${encodeURIComponent(query)}`)}
    label="Filter posts"
    resultCount={total}
  />
  ```

  `filter-builder` stays the root `data-slot`. Removed slots: `filter-builder-conditions`,
  `filter-builder-condition`, `filter-builder-field`, `filter-builder-operator`,
  `filter-builder-value`, `filter-builder-remove`, `filter-builder-form`,
  `filter-builder-search`, `filter-builder-search-clear`, `filter-builder-add` and
  `filter-builder-apply`, with their `classNames` keys (`conditions`, `condition`,
  `field`, `operator`, `value`, `remove`, `form`, `search`, `add`, `apply`). Added
  slots: `filter-builder-bar`, `filter-builder-chip`, `filter-builder-chip-field`,
  `filter-builder-chip-condition`, `filter-builder-chip-value`,
  `filter-builder-chip-remove`, `filter-builder-draft`, `filter-builder-input`,
  `filter-builder-progress`, `filter-builder-menu`, `filter-builder-menu-conditions`,
  `filter-builder-menu-condition`, `filter-builder-option` and `filter-builder-hint`,
  with `classNames` keys `bar`, `chip`, `chipRemove`, `draft`, `input`, `menu`,
  `option` and `hint`. `filter-builder-clear` remains. `PopoverAnchor` is now
  exported from the primitives.

  A Filter spec can state the shape a typed value must take, so the builder
  explains a value that does not fit instead of applying it as free text. The
  built-in numeric, date and to-many relationship fields declare one:

  ```ts
  getFilterSpec: (fieldName) => ({
    operators: ['eq', 'gt', 'gte', 'lt', 'lte'],
    toCondition: (operator, value) => /* … */,
    suggestions: {
      valueSource: { kind: 'none' },
      valueFormat: { pattern: '^-?\\d+$', description: 'takes a whole number' },
    },
  })
  ```

  `collectFilterSuggestions` passes it on as `FilterFieldSuggestion.valueFormat`,
  and `FilterValueFormat` is exported from the root and `/extend` entry points.

  Each built-in field's `toCondition` tests the same `RegExp` its `valueFormat`
  declares, so the hint and the engine agree, and `valueFormat.operators` gives an
  operator its own pattern (`FilterValuePattern`, exported beside
  `FilterValueFormat`). A to-many relationship declares `eq` and `gt` with `0` and
  `gte` with `1`. A calendar day naming a month or day that does not exist
  (`2026-13-01`, `2026-02-31`) degrades to free text instead of reaching Postgres.
  A timestamp still takes anything `Date` parses and declares no `valueFormat`.

- [#2269](https://github.com/OpenSaasAU/stack/pull/2269) [`3b25a56`](https://github.com/OpenSaasAU/stack/commit/3b25a567086b032cad28c50bd6eb1713d445c63d) Thanks [@borisno2](https://github.com/borisno2)! - Add `filterSuggestionsOf(specs)`, which turns Filter specs already collected with `collectFilterSpecs` into the Filter builder's suggestions, so a caller that also builds a `where` from those specs evaluates each field's `read` rule once.

  ```ts
  import {
    buildFilterWhere,
    collectFilterSpecs,
    filterSuggestionsOf,
    parseFilterQuery,
  } from '@opensaas/stack-core'

  const specs = await collectFilterSpecs(listConfig, 'Post', config, { session, context })
  const suggestions = filterSuggestionsOf(specs)
  const where = buildFilterWhere(parseFilterQuery(search), specs)
  ```

- [#2260](https://github.com/OpenSaasAU/stack/pull/2260) [`93fd6c9`](https://github.com/OpenSaasAU/stack/commit/93fd6c9f4fe136b0a987ffdf436566de9f50b1ba) Thanks [@borisno2](https://github.com/borisno2)! - Add Row actions to the admin list view

  Each row now has a menu with the built-in Edit, Copy link and Delete (confirmed through `ConfirmDialog`), and the row title links to the item page. The previous per-row Edit link moves into that menu. A list declares its own actions under `ui.listView.rowActions`, each with a key unique within the list (`config()` throws on a duplicate):

  ```ts
  ui: {
    listView: {
      rowActions: [
        {
          key: 'publish',
          label: 'Publish now',
          icon: 'send',
          hasAccess: ({ session }) => session !== null,
          isAvailable: ({ item }) => item.status !== 'published',
          handler: async ({ id, context }) => {
            const post = await context.db.Post.update({ where: { id }, data: { status: 'published' } })
            return { message: post ? 'Published' : 'Not published' }
          },
        },
      ],
    },
  }
  ```

  `hasAccess` is resolved once per request and the synchronous `isAvailable` per row on the server, over a read in the same shape dispatch re-reads the row in; only the available keys reach the client, and handlers never do. Running one dispatches the new `serverAction` operation `{ action: 'rowAction', key, id }`, which re-checks `hasAccess` before touching the row (a refused session never takes a lock), then opens a transaction, takes a row lock on the row (`.forUpdate()`), re-reads it through the secured context and re-runs `isAvailable` before the handler runs. The list view and dispatch evaluate `isAvailable` through one helper: a throw, or a result that is not a boolean (a Promise from an async check), is logged and treated as unavailable in both. The handler runs inside that transaction with a transaction-bound `context`, so its writes commit atomically with the checks and a throw rolls them back; a concurrent dispatch of a one-shot action waits on the lock and then answers "not run". The lock is held while the handler runs, so keep slow external calls short or make them after it returns. The handler's `id` is the list's own id type (`RowActionContext<TypeInfo>['id']`, a `number` on an `int autoincrement` list). A missing, denied or no-longer-eligible row, or a `hasAccess` or `isAvailable` that throws, answers `{ rowAction: false, error: 'This action was not run' }` alike. Outcomes appear in the list's status line; a dispatch that fails in transit reports an unknown result and refreshes the list.

  `@opensaas/stack-ui/primitives` gains a `DropdownMenu` primitive on the existing Radix dependency, with `dropdown-menu-*` slots. The list view adds the `row-actions-trigger` and `row-title-link` slots.

- [#2268](https://github.com/OpenSaasAU/stack/pull/2268) [`4bf2987`](https://github.com/OpenSaasAU/stack/commit/4bf2987f8cf6ffcf3626a41c5953bbadfbc256c4) Thanks [@borisno2](https://github.com/borisno2)! - Add Preset views to the admin list view

  A list declares named starting points under `ui.listView.presets`. They show as tabs above the Filter builder, after an implicit "All" tab, with no counts. Each key must be non-empty and unique within the list (`config()` throws otherwise):

  ```ts
  import { quoteFilterValue } from '@opensaas/stack-core'

  ui: {
    listView: {
      presets: [
        {
          key: 'my-drafts',
          label: 'My drafts',
          search: ({ session }) => `status:draft author:#${session?.userId ?? ''}`,
          sort: { field: 'title', direction: 'asc' }, // optional
          hasAccess: ({ session }) => typeof session?.userId === 'string', // optional
        },
        {
          key: 'named-for-me',
          label: 'Named for me',
          search: ({ session }) => `title:${quoteFilterValue(session?.name ?? '')}`,
        },
      ],
    },
  }
  ```

  `search` is a `?search=` query or a function of the session, and is resolved on the server for every request. It runs through the same filter engine and secured context as a typed query, so a preset only narrows. `sort` goes through the same check as `?sort=`. Only each tab's `key` and `label` cross to the client.

  `author:#<id>` matches exactly the session's own records. The new `quoteFilterValue(text)` export from `@opensaas/stack-core` quotes any other value built from data, so it always reads back as exactly one filter value.

  `?preset=<key>` opens a preset, so a shared link resolves against the recipient's session. The first change to the filter, sort, columns or page size writes the preset out as `?search=` and `?sort=` and drops `?preset=`, leaving the rows on screen unchanged. An unknown key, or one whose `hasAccess` does not return `true`, shows the plain list. An open preset with no rows says so by its label rather than echoing its query.

  `ListView` takes a new `preset` prop (`AdminUI` reads it from `?preset=`), and `ListViewClient` takes `presets` and `activePreset`. The tabs carry the `preset-tabs` and `preset-tab` slots.

- [#2267](https://github.com/OpenSaasAU/stack/pull/2267) [`202f957`](https://github.com/OpenSaasAU/stack/commit/202f95732d7a639ef1e9a4b77c222720b3c0a158) Thanks [@borisno2](https://github.com/borisno2)! - Filter numbers and dates by range, with date presets that follow the admin's time zone

  `field:a..b` is an inclusive range in one token. `parseFilterQuery` reads it as a token with `operator: 'range'` and the two bounds as its `values`, and `serializeFilterQuery` writes it back unchanged. Any field whose Filter spec accepts both `gte` and `lte` takes a range with nothing more to declare: the engine lowers each bound through the field's own `toCondition`, and a range with a bound the field does not take degrades to free text. On a field that takes no range, `field:a..b` keeps its old meaning, that field's `eq` on the literal `a..b`, so `title:wait...what` still means "title contains wait...what". `-field:a..b` excludes the range, composed like any other negation, so it keeps the rows with no value; a range that cannot map is searched as its literal and never negated. A list is never a range: `field:a..b,c` is "any of" the literal values.

  ```
  views:1000..5000
  publishedAt:2026-11-02T00:00:00.000+11:00..2026-11-08T23:59:59.999+11:00
  ```

  In a URL, encode the `+` of an offset as `%2B`: `?search=publishedAt:2026-11-02T00:00:00.000%2B11:00..2026-11-08T23:59:59.999%2B11:00`.

  `FilterTokenOperator` gains `'range'` (`FilterOperator | 'empty' | 'range'`), whose two `values` are the bounds, and core exports `supportsFilterRange`, `filterTokenOperators` and `effectiveFilterToken`. A Filter spec may state `suggestions.datePicker` (`'day'` or `'instant'`) to get date inputs and presets in the Filter builder; `calendarDay()` declares `'day'` and `timestamp()` declares `'instant'`:

  ```ts
  getFilterSpec: (fieldName) => ({
    operators: ['gte', 'lte'],
    toCondition: (operator, value) => {
      const date = new Date(value)
      return Number.isNaN(date.getTime()) ? null : { [fieldName]: { [operator]: date } }
    },
    suggestions: { valueSource: { kind: 'none' }, datePicker: 'instant' },
  })
  ```

  The Filter builder offers a "between" condition beside "is not", "is any of" and "is empty", typed as `1000-5000`, `1000 to 5000` or `1000..5000`, or picked with date inputs. Date fields add presets (Today, Last 7 days, Last 30 days, This month, Last month, This year) that write absolute dates, shown on the chip. A timestamp is written as ISO instants in the browser's offset with the end day inclusive, whether its dates are picked, typed or pasted; a calendar day stays plain `YYYY-MM-DD`. On a field with date inputs, Tab moves into them and Alt+← → switches the condition. Pasted `>=` and `<=` tokens on one field read back as one chip while the URL keeps both tokens. `FilterBuilder` gains a `dates` slot (`filter-builder-dates`).

### Patch Changes

- [#2393](https://github.com/OpenSaasAU/stack/pull/2393) [`bf9aac3`](https://github.com/OpenSaasAU/stack/commit/bf9aac34f50453ad250f09415f97eff031b4e928) Thanks [@borisno2](https://github.com/borisno2)! - Bump Prisma to 8.0.0-rc.23 (CLI 8.0.0-rc.33); decimal columns use the renamed `numericStringColumn` helper.

- [#2217](https://github.com/OpenSaasAU/stack/pull/2217) [`eaeee36`](https://github.com/OpenSaasAU/stack/commit/eaeee363778e5717371720deec7c4518dfaa80e1) Thanks [@borisno2](https://github.com/borisno2)! - Fix `create`, `update` and `delete` throwing or returning a wrong value on a list whose computed field declares a relation in `needs`; a write now returns that field exactly as `first()` does.

- [#2328](https://github.com/OpenSaasAU/stack/pull/2328) [`7e396ee`](https://github.com/OpenSaasAU/stack/commit/7e396ee4bfa750a71023644b2bfbc42ba4bfc185) Thanks [@borisno2](https://github.com/borisno2)! - Writes of values a column cannot hold (out-of-range integers and bigints, overflowing or non-numeric decimals, impossible calendar days, NUL bytes, null into NOT NULL columns) now throw `ValidationError` instead of an opaque `DatabaseError`.

- [#2350](https://github.com/OpenSaasAU/stack/pull/2350) [`98e7ab2`](https://github.com/OpenSaasAU/stack/commit/98e7ab274b009274d0b10e8cc2c3493490096930) Thanks [@borisno2](https://github.com/borisno2)! - Field-level `beforeOperation` now fires for a multi-column field on create and update ([#2161](https://github.com/OpenSaasAU/stack/issues/2161)). List and field hooks now see the logical key in `resolvedData` rather than the split physical columns.

- [#2218](https://github.com/OpenSaasAU/stack/pull/2218) [`357f9bb`](https://github.com/OpenSaasAU/stack/commit/357f9bbf16499fd1d7da1a02e5c9370d60ae661a) Thanks [@borisno2](https://github.com/borisno2)! - Fix optional JSON, select and text admin fields not clearing to `null`; `json()` now refuses a `null` for a NOT NULL column with an error on the field.
  A hook on an optional text field now receives `null`, not `''`, when it's emptied in the admin, so an `=== ''` check no longer fires. Guard with `typeof value === 'string'`, not `?.`, which turns `null` into `undefined` and silently drops the write.

- [#2195](https://github.com/OpenSaasAU/stack/pull/2195) [`ddb9e8c`](https://github.com/OpenSaasAU/stack/commit/ddb9e8cdbf67e42467ec3fec98f22c037f2a5de2) Thanks [@borisno2](https://github.com/borisno2)! - Root `update` locks `FOR NO KEY UPDATE`, fixing the deadlock between racers that insert a child and update its parent.
  A transaction that then needs `FOR UPDATE` on that row, or changes a column in a unique index, can now deadlock with a racer holding its foreign-key lock (ADR-0078).

- [#2346](https://github.com/OpenSaasAU/stack/pull/2346) [`3308acc`](https://github.com/OpenSaasAU/stack/commit/3308acc8871bf40f1603c4f00c9919a39596b66f) Thanks [@borisno2](https://github.com/borisno2)! - Fix `update` and `delete` failing for the life of the process when another Next bundle built the client first; the row lock now binds plain values instead of a bundle-local `ParamRef`.

- [#2329](https://github.com/OpenSaasAU/stack/pull/2329) [`7f48687`](https://github.com/OpenSaasAU/stack/commit/7f4868750f71b779af228052e4deaa68505fe3a2) Thanks [@borisno2](https://github.com/borisno2)! - MCP endpoint: GET and DELETE now return 405 with `Allow: POST`, and a malformed JSON body returns a JSON-RPC -32700 parse error with status 400 instead of 500.

- [#2351](https://github.com/OpenSaasAU/stack/pull/2351) [`75ca96c`](https://github.com/OpenSaasAU/stack/commit/75ca96cbb3c18cb94fbb0e2d538287cb57436ad2) Thanks [@borisno2](https://github.com/borisno2)! - MCP: a relation into a list whose read tool is off or whose `mcp.enabled` is false is no longer selectable, connectable, or filterable through its foreign-key column, and `orderBy` refuses it too.

- [#2361](https://github.com/OpenSaasAU/stack/pull/2361) [`17c7ed8`](https://github.com/OpenSaasAU/stack/commit/17c7ed8276a2d2ea99cca471b39800f45e8bd4ba) Thanks [@borisno2](https://github.com/borisno2)! - Fix MCP `list_<singleton>_query` failing with an internal error; it now reads the singleton through `get()` and returns `{ items: [row], count: 1 }`.

- [#2208](https://github.com/OpenSaasAU/stack/pull/2208) [`0dd7eb4`](https://github.com/OpenSaasAU/stack/commit/0dd7eb4b4a9e5b3ec338b39f8ca83e135de36480) Thanks [@borisno2](https://github.com/borisno2)! - Fix a caller-shaped `combine()` rows branch, or an MCP `count` beside `take: 0`, bypassing a relationship's own `read` rule and revealing the count.
  A `combine()` with a rows branch now strips as the plain include does.

- [#2209](https://github.com/OpenSaasAU/stack/pull/2209) [`4a8b631`](https://github.com/OpenSaasAU/stack/commit/4a8b631e7dcfb3bf5e3eb118193722b2e31d842e) Thanks [@borisno2](https://github.com/borisno2)! - Fix `opensaas generate` failing with "gen is not defined" when a config uses the `cuid` id strategy and no list uses `uuid7`, `cuid2` or `updatedAt`

- [#2359](https://github.com/OpenSaasAU/stack/pull/2359) [`0433dd7`](https://github.com/OpenSaasAU/stack/commit/0433dd77232da5d658dcd04682b6bc2627ab7504) Thanks [@borisno2](https://github.com/borisno2)! - Document that plugin services are not transactional and that a service called from a hook takes the hook's `context` to join its transaction ([#2165](https://github.com/OpenSaasAU/stack/issues/2165)).

- [#2349](https://github.com/OpenSaasAU/stack/pull/2349) [`57e6e08`](https://github.com/OpenSaasAU/stack/commit/57e6e08c9785f24ccdba3a809cf1368a4aac9866) Thanks [@borisno2](https://github.com/borisno2)! - Classify a deadlock victim (SQLSTATE `40P01`) as `SerializationFailure`, so `isSerializationFailure` matches it and a retry loop can act on it.

- [#2289](https://github.com/OpenSaasAU/stack/pull/2289) [`cb7e21d`](https://github.com/OpenSaasAU/stack/commit/cb7e21d153d26ee5edb9c4566c9f393891e3e62b) Thanks [@borisno2](https://github.com/borisno2)! - The admin list's column picker, `?columns=` and default columns omit a field whose `read` rule denies the session for every row, matching the MCP vocabulary.

- [#2143](https://github.com/OpenSaasAU/stack/pull/2143) [`a854243`](https://github.com/OpenSaasAU/stack/commit/a85424322701f3db9682b0f54acdc51bee404912) Thanks [@borisno2](https://github.com/borisno2)! - MCP `where` relation predicates into a list with `mcp.enabled: false`, `mcp.tools.read: false` or denied query access are now refused as an unknown key.

- [#2353](https://github.com/OpenSaasAU/stack/pull/2353) [`b195e11`](https://github.com/OpenSaasAU/stack/commit/b195e1174f96323c1a8f7dc9429cc570a8fd7151) Thanks [@borisno2](https://github.com/borisno2)! - A field `read` rule that calls `structuredClone` on a nested value now denies instead of failing the write with `DataCloneError`.

- [#2332](https://github.com/OpenSaasAU/stack/pull/2332) [`6269806`](https://github.com/OpenSaasAU/stack/commit/62698062fed9caf9640d2be03c3f25d4aba0e765) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas generate` now refuses a `db.provider` other than `'postgresql'`, a stray `db.url`, a lower-case list key, and a relationship ref to an undeclared list (naming the list and field).

- [#2211](https://github.com/OpenSaasAU/stack/pull/2211) [`af04b65`](https://github.com/OpenSaasAU/stack/commit/af04b65745d55e0e174c2b95b04f0577651f0861) Thanks [@borisno2](https://github.com/borisno2)! - Fix admin lists emptying on a sort the column cannot take: sorting now follows the ORM's own `order` answer per column, and `orderBy` refuses a virtual or multi-column field as a `ValidationError`.
  A failed list read now shows an error state rather than the first-run empty state.

- [#2282](https://github.com/OpenSaasAU/stack/pull/2282) [`369cbf4`](https://github.com/OpenSaasAU/stack/commit/369cbf426c944e91c867e1957969876e37a7bbe2) Thanks [@borisno2](https://github.com/borisno2)! - A hand-built top-level `range` filter token whose bounds cannot be written `a..b` now filters exactly as its serialised URL does.

- [#2275](https://github.com/OpenSaasAU/stack/pull/2275) [`491c0dc`](https://github.com/OpenSaasAU/stack/commit/491c0dcb96e4bd3ee8d89a8174da27767a01657f) Thanks [@borisno2](https://github.com/borisno2)! - Row and bulk actions now run only when `hasAccess` returns exactly `true`, the same rule as the menu; a truthy non-`true` value or a throwing check is refused.

- [#2277](https://github.com/OpenSaasAU/stack/pull/2277) [`94ea1ee`](https://github.com/OpenSaasAU/stack/commit/94ea1ee342effcecb0b639ab0b2e1d686514b402) Thanks [@borisno2](https://github.com/borisno2)! - Document that `BulkAction.hasAccess` and `RowAction.hasAccess` show and run an action only on a literal `true`; anything else, or a throw, hides and refuses it.

- [#2335](https://github.com/OpenSaasAU/stack/pull/2335) [`1ac5cfc`](https://github.com/OpenSaasAU/stack/commit/1ac5cfc3cabd17e3ebd0214e0d927521bdcfd0e6) Thanks [@borisno2](https://github.com/borisno2)! - A timestamp `is <date>` filter now matches the whole day: core treats a date-only `eq` value as that UTC day, and the Filter builder turns any date-only input (e.g. `8/4/2026`) into the same local-day range as `YYYY-MM-DD` (fixes [#2310](https://github.com/OpenSaasAU/stack/issues/2310)).

- [#2363](https://github.com/OpenSaasAU/stack/pull/2363) [`9024abb`](https://github.com/OpenSaasAU/stack/commit/9024abb407260db26703fe5ad011bba54252be14) Thanks [@borisno2](https://github.com/borisno2)! - Item forms, the singleton editor, relationship tables and preset searches no longer send never-readable fields the session also cannot write to the client, and preset searches drop tokens naming never-readable fields ([#2292](https://github.com/OpenSaasAU/stack/issues/2292)). A never-readable but writable field stays as a write-only control, per the triage decision.

- [#2356](https://github.com/OpenSaasAU/stack/pull/2356) [`f9b3b4e`](https://github.com/OpenSaasAU/stack/commit/f9b3b4e562bd2716bce4678382e83b7854723d8b) Thanks [@borisno2](https://github.com/borisno2)! - Fix a field with `isFilterable: false` breaking free-text search: it now has no Filter spec, so it is skipped by bare-word search and the Filter builder.

- [#2239](https://github.com/OpenSaasAU/stack/pull/2239) [`ca51e67`](https://github.com/OpenSaasAU/stack/commit/ca51e67ed52a803cfeac60b2084c5409c7815f5a) Thanks [@borisno2](https://github.com/borisno2)! - An `update`/`delete` operation rule and a field `update` rule that reach for a relation the write did not deliver now deny instead of reading absence as permission ([#2233](https://github.com/OpenSaasAU/stack/issues/2233)). A rule that enumerates `item` (spread, `Object.keys`) on a list with a relationship denies too.

- [#2360](https://github.com/OpenSaasAU/stack/pull/2360) [`2c93980`](https://github.com/OpenSaasAU/stack/commit/2c93980b42e65a235bb3731aee975ab1329bdfe2) Thanks [@borisno2](https://github.com/borisno2)! - Accept the zoneless ISO string a `Timestamp` column reads back on write-back; document that zoneless columns need a UTC database session.

## 0.44.0-alpha.5

### Patch Changes

- [#2136](https://github.com/OpenSaasAU/stack/pull/2136) [`d4ae4d3`](https://github.com/OpenSaasAU/stack/commit/d4ae4d39411da1ffc7e4463a1d3246f73bef5dc2) Thanks [@borisno2](https://github.com/borisno2)! - Raise the `zod` floor to `^4.6.6`, the release that fixes GHSA-mrhx-c7xc-m3w5.

## 0.44.0-alpha.4

No changes in this release.

## 0.44.0-alpha.3

### Patch Changes

- [#2132](https://github.com/OpenSaasAU/stack/pull/2132) [`d0a0bbf`](https://github.com/OpenSaasAU/stack/commit/d0a0bbf360512e8b4670eb51a0d95c5bdc378fe4) Thanks [@borisno2](https://github.com/borisno2)! - Under `db.indexNaming: 'prisma7'`, emit plain uniques as unique indexes so adopting a Prisma 7 database plans no unique drop-and-re-add and composite foreign keys apply.

- [#2133](https://github.com/OpenSaasAU/stack/pull/2133) [`79c7d2b`](https://github.com/OpenSaasAU/stack/commit/79c7d2b4698d54bde92c69353da8d22f1678d8ee) Thanks [@borisno2](https://github.com/borisno2)! - Apply `db.defaults.timestamp` to the auto `updatedAt` as well as `createdAt`, so auth lists no longer plan a type change on `updatedAt`. Adopting a database drops the `updatedAt` database default; see the config reference.

## 0.44.0-alpha.2

### Minor Changes

- [#2120](https://github.com/OpenSaasAU/stack/pull/2120) [`ccc2615`](https://github.com/OpenSaasAU/stack/commit/ccc2615a9c0cfdd5e94dcfd7af9e6eb1ab6b450e) Thanks [@borisno2](https://github.com/borisno2)! - Add `db.defaults.timestamp.nativeType`, a config-wide native type for every `timestamp()` column (plugin lists and the auto `createdAt` included). A field's own `db.nativeType` wins. `updatedAt` is not affected.

  ```typescript
  export default config({
    db: { provider: 'postgresql', defaults: { timestamp: { nativeType: 'Timestamp(3)' } } },
    lists: {},
  })
  ```

- [#2118](https://github.com/OpenSaasAU/stack/pull/2118) [`289ed00`](https://github.com/OpenSaasAU/stack/commit/289ed00fac642628d0b1d8db77a2eee0f3096101) Thanks [@borisno2](https://github.com/borisno2)! - Add list-level `db.foreignKeys` for composite (multi-column) foreign key constraints that reference a composite unique on the target. Constraint-only: no relationship or include semantics.

  ```ts
  db: {
    foreignKeys: [
      {
        fields: ['enrolment', 'student', 'lessonTerm'],
        references: { list: 'Enrolment', fields: ['id', 'student', 'lessonTerm'] },
        onDelete: 'restrict',
      },
    ],
  }
  ```

  `db.indexes` also accepts `'id'` so a composite unique can include the primary key.

### Patch Changes

- [#2124](https://github.com/OpenSaasAU/stack/pull/2124) [`bcd16e1`](https://github.com/OpenSaasAU/stack/commit/bcd16e1e46f8ca9fecbb5431791dd4675c160b9e) Thanks [@borisno2](https://github.com/borisno2)! - Quote every import specifier the generator writes and refuse a `db.extensions[].from` that is not a package name.

## 0.44.0-alpha.1

### Minor Changes

- [#2101](https://github.com/OpenSaasAU/stack/pull/2101) [`0aac914`](https://github.com/OpenSaasAU/stack/commit/0aac914c03cb1ae9916e47ca990ac1045ed116ca) Thanks [@borisno2](https://github.com/borisno2)! - `db.indexes` entries accept `where`, a raw SQL predicate that makes the entry a partial index (or a partial unique index with `unique: true`), so partial unique invariants are declared rather than planned away.

  ```typescript
  db: {
    indexes: [{ fields: ['twilioSid'], unique: true, where: `("twilioSid" <> ''::text)` }],
  }
  ```

- [#2113](https://github.com/OpenSaasAU/stack/pull/2113) [`5154e86`](https://github.com/OpenSaasAU/stack/commit/5154e86742ffda5643e63b8ecf04fb43e2bdd0bd) Thanks [@borisno2](https://github.com/borisno2)! - Add `db.indexNaming: 'prisma7'`, which names every derived index, unique constraint and foreign key `<Table>_<cols>_idx` / `_key` / `_fkey` (63-byte truncated), so adopting a Prisma 7 database plans no index renames.

- [#2103](https://github.com/OpenSaasAU/stack/pull/2103) [`273a682`](https://github.com/OpenSaasAU/stack/commit/273a68276223460f181b63b6dbdf8af47379f912) Thanks [@borisno2](https://github.com/borisno2)! - Add a `db.idField: 'cuid'` strategy for adopting a live database whose ids are `text` holding cuid v1 values. The column stays `text`, new rows get cuid2 values, and the id boundary accepts both cuid shapes, so no id or foreign-key column is altered.

  ```typescript
  export default config({ db: { provider: 'postgresql', idField: 'cuid' }, lists: {} })
  ```

### Patch Changes

- [#2111](https://github.com/OpenSaasAU/stack/pull/2111) [`cd5ea44`](https://github.com/OpenSaasAU/stack/commit/cd5ea4490f83e4a29e95de82243cd8bcd646ff13) Thanks [@borisno2](https://github.com/borisno2)! - `afterTransaction`'s `item` is now the raw persisted row, matching `originalItem` and `afterOperation`, instead of the caller's Field Visibility projection. The caller's return value is still projected.

- [#2107](https://github.com/OpenSaasAU/stack/pull/2107) [`856b1a4`](https://github.com/OpenSaasAU/stack/commit/856b1a4ba36b0105859c030457a654028d1baa57) Thanks [@borisno2](https://github.com/borisno2)! - Fix `combine()` rows branches bypassing the declared-dependency rule view, so `read` rules and `needs` hooks see unfiltered declared rows.

- [#2087](https://github.com/OpenSaasAU/stack/pull/2087) [`ffd993f`](https://github.com/OpenSaasAU/stack/commit/ffd993fc02941bbd3ba31957a6d0661975f198e9) Thanks [@borisno2](https://github.com/borisno2)! - A `delete()` that returns `null` after its hooks ran now rolls back the hooks' writes, and poisons an enclosing transaction, matching create and update.

- [#2115](https://github.com/OpenSaasAU/stack/pull/2115) [`5970719`](https://github.com/OpenSaasAU/stack/commit/5970719e647f8d33cdb22cac3943482c680b97c5) Thanks [@borisno2](https://github.com/borisno2)! - Fix `generate` failing with `CONTRACT.NAMESPACE_UNKNOWN` when a list declares `db.schema: 'public'`.

- [#2062](https://github.com/OpenSaasAU/stack/pull/2062) [`aa5d187`](https://github.com/OpenSaasAU/stack/commit/aa5d1876c58806762446922b48b85dfac0491bf2) Thanks [@borisno2](https://github.com/borisno2)! - A caught nested `tx.transaction()` callback rejection now poisons the owning transaction, so the outer transaction rolls back instead of committing the inner unit's writes.

- [#2058](https://github.com/OpenSaasAU/stack/pull/2058) [`d4a5302`](https://github.com/OpenSaasAU/stack/commit/d4a5302ac09f66f4ca77eb537c2da5977059a14a) Thanks [@borisno2](https://github.com/borisno2)! - A write that returns `null` after its hooks ran now rolls those hooks' writes back (and poisons an enclosing transaction), so `afterTransaction`'s `rolled-back` matches the database.

- [#2061](https://github.com/OpenSaasAU/stack/pull/2061) [`de62abd`](https://github.com/OpenSaasAU/stack/commit/de62abd46fdd9642d706df960e0ad71139f0b1a1) Thanks [@borisno2](https://github.com/borisno2)! - A `password()` field is no longer accepted in `where`, `orderBy` or `distinct`, so an MCP client cannot extract a hash with `contains`; it is refused as an unknown column is.

- [#2056](https://github.com/OpenSaasAU/stack/pull/2056) [`0930c89`](https://github.com/OpenSaasAU/stack/commit/0930c8902260453eb230de36fced121d620c1a91) Thanks [@borisno2](https://github.com/borisno2)! - Document and pin that an update with an empty resolved payload still runs `afterOperation`/`afterTransaction` (`committed`, `item === originalItem`).

- [#2057](https://github.com/OpenSaasAU/stack/pull/2057) [`841c88b`](https://github.com/OpenSaasAU/stack/commit/841c88be9bd758ef8ed8bcb07ee82d83a7d0ef4c) Thanks [@borisno2](https://github.com/borisno2)! - An access rule returning `null` or `undefined` now denies instead of throwing a raw `TypeError`, so reads of unrelated lists no longer break.

- [#2106](https://github.com/OpenSaasAU/stack/pull/2106) [`84e74e2`](https://github.com/OpenSaasAU/stack/commit/84e74e2ab9056f717b28d1a1a0259872a051a192) Thanks [@borisno2](https://github.com/borisno2)! - Refuse `limit`, `offset` and `orderBy` on a synthetic back-relation include whose source field has a row-dependent `read` rule, closing a paging existence oracle ([#1970](https://github.com/OpenSaasAU/stack/issues/1970)).

- [#2088](https://github.com/OpenSaasAU/stack/pull/2088) [`240fce6`](https://github.com/OpenSaasAU/stack/commit/240fce6a25f5d3fb9ddca8f37433624c5191dbd5) Thanks [@borisno2](https://github.com/borisno2)! - Fix `select()` inside a synthetic back-relation include skipping the source field's row-dependent `read` rule, which leaked or hid rows depending on the projection.

- [#2104](https://github.com/OpenSaasAU/stack/pull/2104) [`864da3a`](https://github.com/OpenSaasAU/stack/commit/864da3aba8fc322758be958a9785d19eef021714) Thanks [@borisno2](https://github.com/borisno2)! - Validate `decimal` precision/scale and the `defaultValue` of `checkbox`, `integer`, `bigInt`, `decimal`, `select` and `calendarDay` when the contract is derived, failing `opensaas generate` with an error naming the list, field and option.

- [#2105](https://github.com/OpenSaasAU/stack/pull/2105) [`e275bec`](https://github.com/OpenSaasAU/stack/commit/e275bec13258b15f9af54f3cddd874331d9bb8df) Thanks [@borisno2](https://github.com/borisno2)! - Cap caller `where` predicates at 5 nested relation quantifiers and 256 entries; exceeding either throws a `ValidationError` before any access rule runs.

## 0.44.0-alpha.0

### Minor Changes

- 0.44 moves the stack onto Prisma 8's contract-driven ORM. PostgreSQL is the only provider. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

  - Reads are composed on `context.db.<List>`, keyed by the config's PascalCase list name, and run by a terminal: `context.db.Post.where({ published: { equals: true } }).orderBy({ title: 'asc' }).all()`. `first()`, `aggregate()` and `nearest()` are the other terminals, and the Prisma-style read methods are gone.
  - Writes take the row's identity and scalars: `create({ data })`, `update({ where: { id }, data })`, `delete({ where: { id } })`. An edge is written with `connect` on the field that owns the foreign key, and `null` clears it. There are no nested writes, and a write takes no `select` or `include`.
  - `context.unsafe` is the Unsafe surface for application-authored SQL. The secured surface has no SQL escape.
  - `context.transaction` keeps access control and hooks, and `.forUpdate()` takes a row lock inside it. It takes no isolation option.
  - The config: `db.provider: 'postgresql'`, `db.idField` (default `uuid7`), `db.extensions`, `db.client`, per-list `db.indexes`, and `db.timestamps`, which is off by default. Many-to-many is a declared junction list.
  - `opensaas dev` runs a Dev database in process, and setting `DATABASE_URL` uses your own Postgres instead.
  - Procedures (`@opensaas/stack-core/procedures`) serve application actions over HTTP and MCP, and a host-minted Actor rides on the session.
  - `createTestContext` (`@opensaas/stack-core/testing`) builds a fully secured Test context over an in-process database.
  - MCP write tools are off until a list enables them, and the handler serves protocol versions 2025-11-25 and 2026-07-28.

## 0.43.0

### Minor Changes

- [#1385](https://github.com/OpenSaasAU/stack/pull/1385) [`1da6535`](https://github.com/OpenSaasAU/stack/commit/1da6535a840596a7ef4ec3f7ba742da62ef117df) Thanks [@borisno2](https://github.com/borisno2)! - Close an access-control gap in nested relationship writes ([#1384](https://github.com/OpenSaasAU/stack/issues/1384)). Non-sudo `context.db` writes carrying a nested `set`, `updateMany` or `deleteMany` under a relationship key previously reached Prisma as an unchecked pass-through — the target list's `operation.update`/`operation.delete` access was never consulted, no hooks ran, and an unscoped `where` could reach rows well outside the parent's own subtree. These three kinds are now refused outright for non-sudo contexts, throwing a new `NestedRelationInputError` (exported from `@opensaas/stack-core`) that names the list, the relationship field, and the offending kind(s):

  ```typescript
  import { NestedRelationInputError } from '@opensaas/stack-core'

  try {
    await context.db.post.update({
      where: { id },
      data: { tags: { deleteMany: {} } },
    })
  } catch (err) {
    if (err instanceof NestedRelationInputError) {
      // err.listKey / err.fieldKey / err.kinds
    }
  }
  ```

  Replace a nested `set`/`updateMany`/`deleteMany` with writes against the target list directly (`context.db.<targetList>`), wrapped in `context.transaction()` when they must land atomically with the parent write. `context.sudo()` still accepts all three kinds unchanged, matching every other access-control escape hatch in the write pipeline.

  Nested `disconnect`'s target-row form (`{ disconnect: { id } }`, as opposed to the to-one `{ disconnect: true }`) is now gated by the target list's `operation.query` access, the same reachability check `connect` already applies — a caller can no longer disconnect a row it cannot read. This closes the last unchecked nested-write shape from the same report.

## 0.42.3

### Patch Changes

- [#1337](https://github.com/OpenSaasAU/stack/pull/1337) [`1a616c1`](https://github.com/OpenSaasAU/stack/commit/1a616c1e2ff31de1afe970a5fcfcc25ea7cbedb0) Thanks [@borisno2](https://github.com/borisno2)! - Core's `AugmentedFindUnique`/`AugmentedFindFirst`/`AugmentedFindMany` now carry the same trailing non-generic overload the generator's `CustomDB` already emits ([#1287](https://github.com/OpenSaasAU/stack/issues/1287)), and `getContext` takes a third, unconstrained, defaulted `TDb` type parameter so a caller can ask for `StackContext<TPrisma, CustomDB>` directly. The generated `.opensaas/context.ts` factory uses this to drop its `as unknown as Context<TSession>` casts down to a single, honest `as Context<TSession>`.

  Observable side effect: since `Parameters<>`/`ReturnType<>` resolve against an overloaded type's LAST member, `Parameters<AccessControlledDB<P>[K]['findMany' | 'findFirst' | 'findUnique']>[0]` now resolves to the new trailing member's argument type (Prisma's args shape minus `select`/`include`/`query`) instead of the full original Prisma args — anyone introspecting these types directly via `Parameters<>` will see this narrower shape.

## 0.42.2

## 0.42.1

### Patch Changes

- [#1268](https://github.com/OpenSaasAU/stack/pull/1268) [`2976f57`](https://github.com/OpenSaasAU/stack/commit/2976f57a0d80687c3a27e11c3b7ec7fa9830cdb7) Thanks [@borisno2](https://github.com/borisno2)! - Fix a hook's `context.db` under-describing rows: `TypeInfo` now carries a `db` member (the generator points it at the generated `CustomDB`), so a hook reading a virtual or transformed field off `context.db.<list>` type-checks instead of failing with `TS2339`.
  Run `opensaas generate` after upgrading to pick up the new member on `Lists.<List>.TypeInfo`.

- [#1264](https://github.com/OpenSaasAU/stack/pull/1264) [`2e1ee3d`](https://github.com/OpenSaasAU/stack/commit/2e1ee3de446639f24331c5cebd01aeed37ca3e31) Thanks [@borisno2](https://github.com/borisno2)! - Fix `context.db.<list>.findUnique`/`findFirst`/`findMany` (and singleton `get`) in the generated `CustomDB` silently losing fragment narrowing: passing a `query` fragment compiled but the result stayed typed as the unnarrowed list payload instead of `ResultOf<typeof fragment>`. These methods now carry the same fragment overload as core's `AccessControlledDB`, so an unselected field is a compile error on the result.

## 0.42.0

### Minor Changes

- [#1214](https://github.com/OpenSaasAU/stack/pull/1214) [`11ea14a`](https://github.com/OpenSaasAU/stack/commit/11ea14aee0721f662d8592994e81dbe3cfe22941) Thanks [@borisno2](https://github.com/borisno2)! - Thread the app's Prisma client type through `TypeInfo` into every list/field hook-args type, so a hook's `context` resolves to the consumer's own `StackContext` instead of `StackContext<any>`.

  Before this change, `TypeInfo` carried no client type, so `context.db` inside any hook resolved through `AccessControlledDB<any>` — a mapped type over `keyof any` that declares no named delegate. A hook's `context` was therefore assignable to nothing app-specific, forcing consumers who wanted to pass it into their own typed functions to write `context as unknown as Context`.

  `TypeInfo` now has a `prisma` member (defaulted to the existing `PrismaClientLike`, so this is fully additive), and every hook-args type — `ResolveInputHookArgs`, `ValidateHookArgs`, `BeforeOperationHookArgs`, `AfterOperationHookArgs`, `BeforeTransactionHookArgs`/`AfterTransactionHookArgs`, and their field-level equivalents — types `context` off it:

  ```typescript
  // A hook authored the documented way now gets a context keyed to your own
  // generated Prisma client, with no cast needed to use it elsewhere:
  Post: list<Lists.Post.TypeInfo>({
    hooks: {
      validate: async ({ context }) => {
        await myDomainFn({ context }) // ✅ context.db.post etc. are real, typed delegates
      },
    },
  })
  ```

  The CLI generator emits the new `prisma` member on each list's `Lists.<List>.TypeInfo`, pointing at your project's own generated `PrismaClient` — no config changes required, and a hook authored without `TypeInfo` is unaffected.

  Because `context.db.<list>` now resolves to a real delegate instead of `any`, a pre-existing type error in a hook that previously compiled silently (e.g. a return value that didn't actually match the list's row type) can now surface as a genuine compile error. `AccessControlledDB`'s catch-all index signature is unchanged by this fix, so a misspelled delegate name (`context.db.typoedListName`) is not yet caught — that's a separate, tracked limitation.

## 0.41.0

### Minor Changes

- [#1179](https://github.com/OpenSaasAU/stack/pull/1179) [`67dce2e`](https://github.com/OpenSaasAU/stack/commit/67dce2e9d96afdc5c69f0a2f1c8b395346d4e942) Thanks [@borisno2](https://github.com/borisno2)! - A list/field `resolveInput` / `validate` / `beforeOperation` / `afterOperation` hook's `context` is now a full secured context — `sudo()`, `withSession()`, `transaction()` and `serverAction` — bound to the write's OWN transaction client, exactly like the `txContext` a `context.transaction()` callback receives.

  ```typescript
  Order: list({
    hooks: {
      beforeOperation: async ({ context }) => {
        // Elevated AND atomic with this write — rolls back together if it throws.
        await context.sudo().db.auditLog.create({ data: { action: 'order-write' } })
      },
    },
  })
  ```

  Previously this `context` had no `sudo()`/`withSession()`/`transaction()` at all, forcing a workaround (`getContext(session).sudo()`) that opened a SEPARATE connection from the write's transaction — its writes could survive a rollback, and it could deadlock on a single-connection adapter. `context.transaction()` called from inside one of these hooks now joins the write's transaction rather than opening a nested one. `beforeTransaction`/`afterTransaction` are unaffected — they keep the plain access-checked context bound to the base client, always. A field's `resolveOutput` keeps the same context type as before; which client it's bound to already depended on how the read arose (a plain read: the base client; a create/update's own Field Visibility pass: that write's transaction client), unchanged by this release.

### Patch Changes

- [#1108](https://github.com/OpenSaasAU/stack/pull/1108) [`2260539`](https://github.com/OpenSaasAU/stack/commit/2260539c5488dae0ee6e7f86ccd913e5c898ccdb) Thanks [@borisno2](https://github.com/borisno2)! - Fix: a relation quantifier (`some`/`every`/`none`/`is`/`isNot`) nested inside an `include` entry's own `where` is now scoped by the deeper related list's `query` access and field-read access too, reusing `buildAccessScopedWhere` ([#916](https://github.com/OpenSaasAU/stack/issues/916)) — closing a residual probing-oracle gap in [#1092](https://github.com/OpenSaasAU/stack/issues/1092)'s fix.

- [#1102](https://github.com/OpenSaasAU/stack/pull/1102) [`aa34cca`](https://github.com/OpenSaasAU/stack/commit/aa34cca65877759b9625da1538c65c53ed54385a) Thanks [@borisno2](https://github.com/borisno2)! - Fix: a `where`/`orderBy` nested inside a caller's `include` entry now validates against the related list's config, closing a probing oracle over undeclared or read-denied fields one hop into a relation ([#1092](https://github.com/OpenSaasAU/stack/issues/1092)).

- [#1041](https://github.com/OpenSaasAU/stack/pull/1041) [`182153c`](https://github.com/OpenSaasAU/stack/commit/182153cb976b14ef67673d0eeef7925d950bfa10) Thanks [@borisno2](https://github.com/borisno2)! - Upgrade Prisma packages to `^7.9.1`, keeping the CLI, client, and driver adapters on the same release. Scaffolded PostgreSQL projects now pin `@prisma/adapter-pg` to `^7.9.1`.

- [#1101](https://github.com/OpenSaasAU/stack/pull/1101) [`682795f`](https://github.com/OpenSaasAU/stack/commit/682795f7c7f0d0194ffd08e993d452c368bcd847) Thanks [@borisno2](https://github.com/borisno2)! - Fix a query fragment read (`{ query: fragment }`) skipping the Access Filter's scoping walk, so a related list's `query` access, row filters, and the read-include depth cap were never enforced. Fragment reads may now return fewer related rows — those rows were never authorised.

- [#1110](https://github.com/OpenSaasAU/stack/pull/1110) [`73d1b6a`](https://github.com/OpenSaasAU/stack/commit/73d1b6aba9a9b789a8111105d56257a1de66a883) Thanks [@borisno2](https://github.com/borisno2)! - A caller-supplied `_count` in `include` is now scoped by each named relation's own `query` access (a row filter is folded into the count, a fully denied relation counts `0`), closing a cardinality leak where counts previously reached the caller unscoped.

- [#1091](https://github.com/OpenSaasAU/stack/pull/1091) [`f1e8792`](https://github.com/OpenSaasAU/stack/commit/f1e8792ce580d92a5874599dfb8a8ccde4d6c8b3) Thanks [@borisno2](https://github.com/borisno2)! - Fix a read naming a list-only ref's synthetic back-relation (`from_<List>_<field>`) in `include`: it now resolves to the declared relationship it stands for and is scoped by that list's `query` access, its field-level `read` gates, and its virtual fields — instead of being returned unscoped. An `include` key that resolves to neither a declared relationship, a synthetic back-relation, nor `_count` is now rejected rather than silently passed through. Responses will shrink for callers relying on either gap — the extra rows and fields they received were never authorised.

- [#1120](https://github.com/OpenSaasAU/stack/pull/1120) [`9eb7c77`](https://github.com/OpenSaasAU/stack/commit/9eb7c7766d212e92b02d53a1ba3aaead4faf1496) Thanks [@borisno2](https://github.com/borisno2)! - Fix `_count` ignoring a relationship's field-level `read` access, letting the true count of a hidden relationship leak through both the admin list view and a caller-supplied `_count`.

- [#1090](https://github.com/OpenSaasAU/stack/pull/1090) [`5b478de`](https://github.com/OpenSaasAU/stack/commit/5b478de64f3564d837d2f9f912972e49008be884) Thanks [@borisno2](https://github.com/borisno2)! - Fix nested update/delete (e.g. `post.update({ data: { author: { update: {...} } } })`) silently treating a Prisma filter returned by the target list's `update`/`delete` access as an unconditional allow. It is now re-checked against the target row in the database, matching top-level write behavior.

- [#1115](https://github.com/OpenSaasAU/stack/pull/1115) [`d335122`](https://github.com/OpenSaasAU/stack/commit/d335122323b3402c0838aa50873fab0c085fbb01) Thanks [@borisno2](https://github.com/borisno2)! - Fix a denied to-many relation coming back `undefined` instead of `[]` on both the caller-`include:` and fragment `query` read paths.

## 0.40.0

### Minor Changes

- [#1020](https://github.com/OpenSaasAU/stack/pull/1020) [`8e6707a`](https://github.com/OpenSaasAU/stack/commit/8e6707adcca9d7e062bc1747ec79a29082c09ef9) Thanks [@borisno2](https://github.com/borisno2)! - Add `ui.listView.defaultColumn` to field config — a declared, presentation-only flag (default `true`) controlling whether a field belongs in a list/related-list table's default column set. Naming a field explicitly in `ui.listView.initialColumns` or a relationship's `ui.itemView.columns` always shows it regardless of this flag.

  ```typescript
  fields: {
    internalScore: integer({ ui: { listView: { defaultColumn: false } } }),
  }
  ```

  `password()` now sets this flag to `false` by default instead of the admin UI matching on field type — a password field can opt back into default columns with `ui: { listView: { defaultColumn: true } } }`.

- [#1011](https://github.com/OpenSaasAU/stack/pull/1011) [`afd1a60`](https://github.com/OpenSaasAU/stack/commit/afd1a60a6ddaa558bf14887e45fa1c007e6669b0) Thanks [@borisno2](https://github.com/borisno2)! - `OperationAccess.create` now throws `InvalidCreateAccessResultError` when the rule returns anything other than `true`/`false` — most notably a Prisma filter, which previously fell through the `create` access check unrecognised and was silently treated as a full allow (both the top-level write pipeline and nested-create paths were affected).

  Create has no existing row to scope a filter against, so a filter can no longer be honoured here:

  ```typescript
  // Before: type-checked, read as row-scoped, actually allowed everyone
  create: ({ session }) => ({ ownerId: { equals: session.userId } })

  // Now throws InvalidCreateAccessResultError. Scope ownership in a hook instead:
  hooks: {
    resolveInput: async ({ resolvedData, context, operation }) => {
      if (operation === 'create') {
        return { ...resolvedData, ownerId: context.session?.userId }
      }
      return resolvedData
    },
  },
  access: {
    operation: {
      create: ({ session }) => !!session, // boolean only
    },
  },
  ```

  `create: () => false` still denies via Silent failure as before; only a non-boolean result now throws.

- [#984](https://github.com/OpenSaasAU/stack/pull/984) [`51ae299`](https://github.com/OpenSaasAU/stack/commit/51ae299b7624f97e890f85b3075c62d8e114cec2) Thanks [@borisno2](https://github.com/borisno2)! - Extend `isIndexed` to `integer`, `timestamp`, and `select`, matching `text`, `decimal`, `bigInt`, `calendarDay`, and `relationship`.

  ```typescript
  fields: {
    rank: integer({ isIndexed: true }),
    publishedAt: timestamp({ isIndexed: true }),
    status: select({
      options: [{ label: 'Draft', value: 'draft' }],
      isIndexed: 'unique',
    }),
  }
  ```

  `isIndexed: true` generates a block-level `@@index([field])`; `isIndexed: 'unique'` generates an inline `@unique`. `select` supports both under the default string column and a native-enum column (`db: { type: 'enum' }`). No field type's default indexing behavior changes — an existing config generates the same schema as before.

- [#1007](https://github.com/OpenSaasAU/stack/pull/1007) [`4ce64b4`](https://github.com/OpenSaasAU/stack/commit/4ce64b4f9868eca0f34cc0676e46440b3d8f16ce) Thanks [@borisno2](https://github.com/borisno2)! - The derived MCP `query` tool now accepts an optional `fields` projection — the wire form of the runtime's existing fragment field selection — so an assistant can select scalars and nested relation fields (with `where`/`orderBy`/`take`/`skip`, and a to-many's row count) in a single call instead of following a foreign key with a second one. Omitting `fields` is unchanged, a bare read exactly as before.

  ```json
  {
    "name": "list_post_query",
    "arguments": {
      "fields": {
        "title": true,
        "author": { "fields": { "name": true } },
        "comments": {
          "fields": { "text": true },
          "where": { "approved": { "equals": true } },
          "take": 5,
          "count": true
        }
      }
    }
  }
  ```

  The generated tool schema enumerates two levels of each list's own fields and relations, per session, and refuses (as an `isError` tool result, never a protocol error) anything it doesn't advertise — an unknown field, or a relation named a third level deep. See the ADR (`docs/adr/0033-mcp-tools-advertise-a-bounded-projection.md`) for the full design.

  **Behaviour change:** `tools/list` is now evaluated per session. A list whose operation-level `query` access denies the session outright no longer appears in the tool listing at all — none of its four CRUD tools, and no relation entry elsewhere pointing at it. Previously every list's tools were listed regardless of session.

- [#1002](https://github.com/OpenSaasAU/stack/pull/1002) [`48d2762`](https://github.com/OpenSaasAU/stack/commit/48d27626dfb636c481301116e46c826ef3156124) Thanks [@borisno2](https://github.com/borisno2)! - Fix admin UI URL round-trip for a list keyed with anything other than strict PascalCase (issue [#991](https://github.com/OpenSaasAU/stack/issues/991)). `getListKeyFromUrl` reconstructs a list key by string transformation, which is lossy for a non-PascalCase key — a real example is a better-auth plugin's derived list (e.g. `oauthApplication`, from the `mcp` plugin's OAuth tables). Such a list appeared in navigation but its own link resolved to a key that did not exist in `config.lists`, rendering "List not found".

  `@opensaas/stack-core` adds `resolveListKeyFromUrl(urlSegment, listKeys)` alongside the existing `getListKeyFromUrl`, which is unchanged and still exported. The new resolver matches a URL segment against the config's actual list keys via `getUrlKey` — the same helper that builds the URL — instead of reconstructing one, so route lookup and URL generation cannot drift apart. It returns `undefined` for a segment matching no list (so callers keep rendering their existing "not found" state), and throws if two distinct list keys would produce the same URL segment.

  ```typescript
  import { resolveListKeyFromUrl } from '@opensaas/stack-core'

  resolveListKeyFromUrl('oauth-application', Object.keys(config.lists)) // 'oauthApplication'
  resolveListKeyFromUrl('does-not-exist', Object.keys(config.lists)) // undefined
  ```

  `@opensaas/stack-ui`'s `AdminUI` now uses `resolveListKeyFromUrl` for its route resolution, fixing the broken link for any such list.

  `@opensaas/stack-auth`'s `convertBetterAuthSchema` now PascalCases a better-auth plugin's camelCase `modelName` when deriving a list key (`oauthApplication` → `OauthApplication`, `rateLimit` → `RateLimit`), matching the repo's PascalCase list-key convention and fixing the same round-trip bug at the source for these lists.

  **Schema-affecting for `@opensaas/stack-auth` users with a better-auth plugin that declares extra tables** (e.g. `mcp`'s OAuth tables, or `rateLimit.storage: 'database'` with no `modelName` remap configured): the generated Prisma **model name** changes to match the new PascalCase list key. The physical **table name** does not change — the previous camelCase name is preserved via `db.map` (`@@map`) — so `prisma db push` / `prisma migrate dev` sees a model rename, not a table rename, and `context.db.oauthApplication` (the camelCase db accessor) keeps working unchanged. Regenerate (`pnpm generate`) and re-run your migration/push step after upgrading.

- [#1003](https://github.com/OpenSaasAU/stack/pull/1003) [`9de43c8`](https://github.com/OpenSaasAU/stack/commit/9de43c80c8ef996dc6f08f68f7c1d8451aa0f10e) Thanks [@borisno2](https://github.com/borisno2)! - Add `context.withSession(session)` — a sibling to `sudo()` for the other axis. It derives a `StackContext` that reuses the receiver's already-resolved config, client (including a transaction client — a call inside `context.transaction()` stays in that transaction), and storage, but carries a substituted session, so access control and hooks run against the new session as normal.

  This closes a gap for callers that are legitimately authorised but arrive without the session a list `validate` hook expects — an unattended dispatcher, a service principal, or a job runner:

  ```typescript
  // Runs with the job owner's session so hooks see the right identity, while
  // still going through the normal access control checks for that session.
  const asOwner = context.withSession(job.ownerSession)
  await asOwner.db.task.update({ where: { id: job.taskId }, data: { status: 'done' } })

  // Drop to anonymous
  const anonymous = context.withSession(null)
  ```

  `withSession` grants no authority of its own — the derived context can do exactly what any context built with that session directly could do. It's orthogonal to `sudo()`: `context.withSession(s).sudo()` and `context.sudo().withSession(s)` are equivalent, since `withSession` preserves the receiver's sudo state instead of resetting it.

  The generated `Context<TSession>` type (`.opensaas/types.ts`) now includes `withSession: (session: TSession | null) => Context<TSession>` alongside `sudo`, so the method is typed in application code — run `opensaas generate` (or `pnpm generate`) to pick it up.

### Patch Changes

- [#1017](https://github.com/OpenSaasAU/stack/pull/1017) [`b30fa61`](https://github.com/OpenSaasAU/stack/commit/b30fa6135a6acca8c9be99fbdf5ffa7faab1959f) Thanks [@{](https://github.com/{)! - Let an application declare model-level indexes (`db.indexes`) on the derived auth lists (`User`/`Session`/`Account`/`Verification`/`RateLimit`).

  Each per-model block in `authPlugin()` now accepts `indexes`, in the same shape as a list's own `db.indexes`:

  ```typescript
  authPlugin({
    // Adopt a live constraint's real name instead of Prisma's derived one.
   indexes: [{ fields: ['email'], unique: true, name: 'user_email_key' }] },
    session: { indexes: [{ fields: ['token'], unique: true, name: 'session_token_key' }] },
    // Extend a derived column into a composite index.
    verification: {
      indexes: [{ fields: ['identifier', { field: 'createdAt', sort: 'desc' }] }],
    },
  })
  ```

  An entry covering a column the stack already derives an index for (e.g. `User.email`) suppresses that derived index for that column and emits only the app's entry, rather than erroring — the application's declaration wins (ADR-0035). Suppression is per-column: every other derived index on the model is unaffected.

  This also fixes a related generator gap: a list's `db.indexes` can now reference `createdAt`/`updatedAt` even when the list has no explicit field for them and relies on `db.timestamps` for the auto-injected columns (previously only a list with an explicitly declared `createdAt`/`updatedAt` field could be indexed on it).

- [#983](https://github.com/OpenSaasAU/stack/pull/983) [`16da817`](https://github.com/OpenSaasAU/stack/commit/16da8176114826d18d6747d27abedf75de6c3262) Thanks [@borisno2](https://github.com/borisno2)! - Fix `HashedPassword.toJSON()` returning the raw bcrypt hash, so `JSON.stringify` of a row (e.g. a server→client prop, `Response.json()`, an MCP tool response) no longer leaks the stored hash for a `password()` field.

  `toJSON()` now returns `{ isSet: boolean }`, matching the redaction the admin UI already applies via `valueForClientSerialization`. `toString()`, `valueOf()`, `[Symbol.toPrimitive]`, and `==` comparison against the hash are unchanged. If you parse `JSON.stringify`'d rows and read the password field as a string, update that code to read `.isSet` instead — this is a visible output/type change on `HashedPassword.toJSON()`, though the field's read access remains the application's to configure (unchanged).

- [#999](https://github.com/OpenSaasAU/stack/pull/999) [`f85c7d1`](https://github.com/OpenSaasAU/stack/commit/f85c7d1b92e76d5e8ae090f93c0ff94e0d6c36c1) Thanks [@borisno2](https://github.com/borisno2)! - MCP derived CRUD tool and custom tool failures (access denial, thrown engine/database errors, input schema validation) now return a successful JSON-RPC response with `result.isError: true` instead of a JSON-RPC `error` object, so the calling model can see and recover from them. Genuine protocol failures (unknown method, malformed request, unknown tool name) are unchanged. Note: the wire shape of tool failures changes — a consumer asserting on the old `error` shape will need to update.

- [#1006](https://github.com/OpenSaasAU/stack/pull/1006) [`0f2e12a`](https://github.com/OpenSaasAU/stack/commit/0f2e12a69710e759d8749b8536fd5b31836226e9) Thanks [@borisno2](https://github.com/borisno2)! - `relationship({ ref: 'ListName' })` list-only refs now accept `db.foreignKey: { map: '...' }` to rename the foreign key column. The boolean form (`true`/`false`) is still rejected there since ownership is implicit on a list-only ref.

- [#1004](https://github.com/OpenSaasAU/stack/pull/1004) [`05c747a`](https://github.com/OpenSaasAU/stack/commit/05c747a18284ac769860f751a660b72591570571) Thanks [@borisno2](https://github.com/borisno2)! - Fix a nested create/update/delete through a list-only ref's synthetic reverse relation (`from_<List>_<field>`) silently bypassing the target list's hooks and validation. It now runs the same pipeline a declared relationship field's nested write gets. Under `sudo()`, an undeclared key that isn't a synthetic reverse relation is now refused rather than passed through unchecked.

- [#1000](https://github.com/OpenSaasAU/stack/pull/1000) [`0b5b51e`](https://github.com/OpenSaasAU/stack/commit/0b5b51e52787ea9e945206a109a7a56dc38e78e5) Thanks [@borisno2](https://github.com/borisno2)! - Fix `P2002` unique-constraint errors losing per-field detail under Prisma 7 driver adapters (`@prisma/adapter-pg`, PGlite), where `meta.target` is left empty. The error handler now recovers the violated columns and constraint name from the adapter's error shape, and a new `uniqueConstraintOf(error)` helper exposes this to callers of `context.db.*` directly. Unique-violation messages under driver adapters change from the generic fallback back to field-specific text.

  > **Superseded.** The code literal above is dead — the ORM raises no `P`-prefixed codes (ADR-0042). A unique violation now arrives as a stack-owned `UniqueConstraintViolation` carrying the same per-field detail, tested with `isUniqueConstraintViolation(error)`.

- [#1001](https://github.com/OpenSaasAU/stack/pull/1001) [`52dfdd2`](https://github.com/OpenSaasAU/stack/commit/52dfdd2c051aa2f4b4cbd96a459213c34c3bf85c) Thanks [@borisno2](https://github.com/borisno2)! - Fix `include` on a to-one relationship throwing `PrismaClientValidationError` when the related list's `query` access resolves to a filter (Prisma only accepts a nested `where` on a to-many include). The relation is now fetched and access-scoped via a batched existence check instead, returning `null` for an excluded related row rather than throwing — a caller relying on the previous exception, or whose types assumed a non-null relation, should re-check nullability.

## 0.39.2

### Patch Changes

- [#960](https://github.com/OpenSaasAU/stack/pull/960) [`77ca919`](https://github.com/OpenSaasAU/stack/commit/77ca91931bc3de4051c1a40cc00b77158b8192e6) Thanks [@borisno2](https://github.com/borisno2)! - Fix `OutputConfig.opensaasDir`'s doc comment, which still listed the now-removed generated `prisma-extensions.ts` module among the bundle files.

## 0.39.1

## 0.39.0

### Minor Changes

- [#926](https://github.com/OpenSaasAU/stack/pull/926) [`5e546b0`](https://github.com/OpenSaasAU/stack/commit/5e546b0fe3542ba41fc77e0a4628acc96eec13ea) Thanks [@borisno2](https://github.com/borisno2)! - Add a first-class `bigInt()` field type for 64-bit integers (e.g. a millisecond epoch) that overflow `integer()`'s 32-bit `Int` — Prisma `BigInt`, TypeScript `bigint`, with an admin UI component, filtering, and MCP support.

  ```typescript
  import { bigInt } from '@opensaas/stack-core/fields'

  fields: {
    occurredAtMs: bigInt({ validation: { isRequired: true } }),
  }

  await context.db.event.create({
    data: { occurredAtMs: 9007199254740993n }, // bigint, number, or numeric string
  })
  ```

  Create/update accept `bigint`, an integer `number`, or a numeric `string`, and always coerce to `bigint`. A `number` above `Number.MAX_SAFE_INTEGER` is rejected rather than silently losing precision. `bigint` isn't JSON-serialisable, so an MCP CRUD tool renders the value as a decimal string instead of throwing, and the admin UI's server→client boundary (list table, item form, relationship table) now round-trips a `bigint` value correctly rather than throwing during render. The migration introspector maps Prisma `BigInt` columns to `bigInt()` instead of the previous lossy `text()` fallback.

- [#919](https://github.com/OpenSaasAU/stack/pull/919) [`cbb03fc`](https://github.com/OpenSaasAU/stack/commit/cbb03fc26047869d23513fbb156c6194d9be389b) Thanks [@borisno2](https://github.com/borisno2)! - Fix a fail-open bug where a field-level access rule returning a Prisma filter (instead of a boolean) silently granted the field full access. `checkFieldAccess` now throws `InvalidFieldAccessResultError` for any non-boolean result instead of defaulting to allow.

  This narrows `FieldAccessControl`'s return type from `boolean | PrismaFilter | Promise<...>` to `boolean | Promise<boolean>` — field-level access was already documented (ADR-0001) to be boolean-only; the type had drifted from that. If a field rule returned a filter, it will now fail to compile (or throw at runtime for untyped/JS configs) instead of silently granting access. Evaluate the condition yourself and return a boolean instead, e.g.:

  ```ts
  // Before (silently granted full access on read/write)
  someField: text({
    access: {
      update: ({ session }) => ({ ownerId: { equals: session?.userId } }),
    },
  })

  // After
  someField: text({
    access: {
      update: ({ session, item }) => !!session && session.userId === item?.ownerId,
    },
  })
  ```

  See `docs/adr/0030-field-level-access-fails-closed-on-a-non-boolean-result.md` for the full reasoning.

- [#925](https://github.com/OpenSaasAU/stack/pull/925) [`6f9a64d`](https://github.com/OpenSaasAU/stack/commit/6f9a64d2f25212e91181adc2b67add326a540f6a) Thanks [@borisno2](https://github.com/borisno2)! - Fix a field-level `read` gate withholding a field's VALUE but leaving its PREDICATE unconstrained: a read-denied field could still be named in a `where`/`orderBy`, letting its value (or relative order) be recovered by probing — `count()` is the cleanest instrument, since it answers a predicate while returning no rows at all. `findMany`/`count` now reject a `where`/`orderBy` key naming a field the session cannot read (including nested inside `AND`/`OR`/`NOT`), throwing instead of returning a silently narrowed or empty result. A `read` rule that depends on the fetched row (`item`) cannot be evaluated before the query runs and now resolves to a denial rather than being skipped — see `docs/adr/0031-a-predicate-cannot-name-a-field-the-session-cannot-read.md`. `sudo` is unaffected.

  This was independently reachable through the admin UI's own list view: `collectFilterSpecs`, `buildListFilterWhere`, and `collectFilterSuggestions` (`@opensaas/stack-core`) now take a required `{ session, context }` argument and return a `Promise`, excluding a read-denied field from the collected Filter specs so the UI never suggests, autocompletes, or submits a filter the engine is going to reject — a `field:value` token for such a field now degrades to free text instead. The list view's sort validation (`@opensaas/stack-ui`) excludes the same fields from what a `?sort=` URL param may activate.

  ```ts
  // Before
  const specs = collectFilterSpecs(listConfig, listKey, config)
  const where = buildListFilterWhere(query, listConfig, listKey, config)
  const suggestions = collectFilterSuggestions(listConfig, listKey, config)

  // After — pass the session/context the field's `read` access is checked against
  const specs = await collectFilterSpecs(listConfig, listKey, config, { session, context })
  const where = await buildListFilterWhere(query, listConfig, listKey, config, { session, context })
  const suggestions = await collectFilterSuggestions(listConfig, listKey, config, {
    session,
    context,
  })
  ```

- [#934](https://github.com/OpenSaasAU/stack/pull/934) [`9a399d6`](https://github.com/OpenSaasAU/stack/commit/9a399d68e4d3f384d4cef5ccd5fc8ec6802a40a5) Thanks [@list({](https://github.com/list({)! - `afterTransaction` now fires when the OUTERMOST transaction a write participates in settles, and can report `status: 'rolled-back'` where it always reported `'committed'` before (ADR-0028, fixes [#899](https://github.com/OpenSaasAU/stack/issues/899)).

  A write that joins a transaction it did not open — inside `context.transaction()`, or a hook's own `context.db` write — used to fire its `afterTransaction` bracket optimistically as soon as its own write returned, even though the enclosing transaction was still open and could still roll back. It now defers that bracket until the transaction owner (`context.transaction()`, or the Write Pipeline when it opened the transaction) observes the real commit/rollback, then reports the outcome as a conjunction: `committed` if and only if the write itself succeeded **and** the enclosing transaction committed (the write's own error always wins over the transaction's outcome). `beforeTransaction` is unaffected — it still runs eagerly, before its write.

  ```typescript

    hooks: {
      afterTransaction: async ({ status, item, error }) => {
        if (status === 'rolled-back') {
          // Now correctly fires even when this write itself succeeded but the
          // OUTER context.transaction() callback later threw.
          await billing.releaseSeat(error)
        } else {
          await billing.confirmSeat(item.seatId)
        }
      },
    },
  })
  ```

  Three behavior changes to be aware of when upgrading:

  > **Superseded in part.** The precedence rule below still holds, but the error it names does not: the ORM raises no `P`-prefixed codes, so a retry loop written against the code literal quoted below matches nothing (ADR-0042). A serialization failure is now a stack-owned error, tested with `isSerializationFailure(error)`.
  - A `context.transaction()` call can now **reject** with `AfterTransactionError` even after its underlying transaction already committed, if a deferred `afterTransaction` hook throws. A transaction/serialization error (e.g. `P2034`) still takes precedence and propagates unwrapped, so an existing `P2034` retry loop is unaffected.
  - The deferred `item` a joined write's `afterTransaction` receives on commit is the row **as that write persisted it**, captured at write time — not re-read at flush — so it can be stale if a later write in the same transaction touches the same record.
  - Transaction-boundary hooks (`beforeTransaction`/`afterTransaction`) on a joined write now always receive a context bound to the base client, never the transaction client — matching what top-level writes already did.

  A write with no transaction owner at all (an app-managed `prisma.$transaction`, or a client that cannot open one, e.g. a bare test mock) is unaffected and still fires `afterTransaction` optimistically at write time.

  See `docs/adr/0028-a-transaction-boundary-hook-reports-the-outermost-transaction.md` and the "In-transaction vs transaction-boundary hooks" section of the hooks concept doc.

- [#924](https://github.com/OpenSaasAU/stack/pull/924) [`05c9ad4`](https://github.com/OpenSaasAU/stack/commit/05c9ad40f8c4e76718d870e0c1c02511a3475943) Thanks [@borisno2](https://github.com/borisno2)! - Fix `FieldAccess['read']` typing `item` as absent when Field Visibility always passes the fetched row. A field `read` rule that reads a property off `item` now compiles without a cast, `any`, or non-null assertion:

  ```ts
  // Before (required a cast/assertion — `item` was typed `undefined`)
  internalNotes: text({
    access: {
      read: ({ item, session }) => item!.ownerId === session?.userId,
    } as FieldAccessControl,
  })

  // After (compiles as written — `item` is typed as the row)
  internalNotes: text({
    access: { read: ({ item, session }) => item.ownerId === session?.userId },
  })
  ```

  `FieldAccess['read']` now accepts only the single `operation: 'read'` call shape (rather than the full `read | create | update` union `FieldAccess['create']`/`FieldAccess['update']` still accept), so a rule written for the `read` slot never needs to narrow on `operation` to use `item`. The `create` branch — where there genuinely is no row yet — is unchanged.

### Patch Changes

- [#947](https://github.com/OpenSaasAU/stack/pull/947) [`5f00c3a`](https://github.com/OpenSaasAU/stack/commit/5f00c3a456295a1125281a4227309a8f8c6d853d) Thanks [@borisno2](https://github.com/borisno2)! - Clean up comments across `access/`, `config/`, `fields/`, `filter/`, `hooks/`, `lib/`, `mcp/`, `query/`, `utils/` and `validation/` per the CLAUDE.md Comments rule. No behavior changes.

- [#946](https://github.com/OpenSaasAU/stack/pull/946) [`4d8b654`](https://github.com/OpenSaasAU/stack/commit/4d8b654d099ce13d00893ebc4ce904fa69f2c47a) Thanks [@borisno2](https://github.com/borisno2)! - Restore two comments in `src/context/` that were trimmed too far in a prior comment cleanup ([#945](https://github.com/OpenSaasAU/stack/issues/945)). No behavior changes.

- [#920](https://github.com/OpenSaasAU/stack/pull/920) [`e0baadd`](https://github.com/OpenSaasAU/stack/commit/e0baaddade059cfea639d232f6953fc8c339f6f4) Thanks [@borisno2](https://github.com/borisno2)! - `findMany`/`count` now reject an undeclared `where`/`orderBy` key (including nested inside `AND`/`OR`/`NOT` or a relation filter), closing the same back-relation surface [#564](https://github.com/OpenSaasAU/stack/issues/564) closed on writes. `sudo` still bypasses.

- [#945](https://github.com/OpenSaasAU/stack/pull/945) [`ab4a5dd`](https://github.com/OpenSaasAU/stack/commit/ab4a5ddd83eebcf85d4a98f210cd378b974725f5) Thanks [@borisno2](https://github.com/borisno2)! - Clean up comments in `src/context/` per the CLAUDE.md Comments rule. No behavior changes.

- [#929](https://github.com/OpenSaasAU/stack/pull/929) [`94802ee`](https://github.com/OpenSaasAU/stack/commit/94802eee3b2fdc64fab4b576945820a6df9311c5) Thanks [@borisno2](https://github.com/borisno2)! - Fix: a relation filter in `where` (`some`/`every`/`none`/`is`/`isNot`) no longer bypasses the related list's `query` access — it is now scoped exactly like `include` already is, recursing through every hop of a chain, on both `findMany` and `count`. A filter through a related list that denies query access now throws `RelationFilterAccessDeniedError` instead of silently running unscoped; field-level `read` access on the related list also now applies to keys named inside the filter. `@opensaas/stack-ui`'s admin list view no longer needs its own relationship label-filter access fold, since the engine now covers it.

- [#931](https://github.com/OpenSaasAU/stack/pull/931) [`114302b`](https://github.com/OpenSaasAU/stack/commit/114302b95129484fadb6a1a640435ab1a5d2d102) Thanks [@borisno2](https://github.com/borisno2)! - Correct `ListIndex`/`db.indexes` doc comments, which wrongly claimed an entry must span two or more fields — a single-field entry is fully supported and now documented as such.

## 0.38.0

### Minor Changes

- [#873](https://github.com/OpenSaasAU/stack/pull/873) [`b21d8b2`](https://github.com/OpenSaasAU/stack/commit/b21d8b2af43f7a2a7ea10a89cfb39140a856bd68) Thanks [@borisno2](https://github.com/borisno2)! - Naming a relation in an `include` now fetches only that relation's own columns and stops, at every level — not just the root. This completes ADR-0024 (a bare read fetches scalars, never relations): reaching a relation's own relations means naming them too, e.g. `include: { author: { include: { organization: true } } }` rather than relying on `include: { author: true }` to pull `organization` in automatically. A relation nobody named (caller `include`, fragment `query`, or a field's `needs`) never has its list's operation-level `query` access evaluated at all.

  **This is a silent break — detect it before you upgrade.** An `include` that named a relation bare and read past it (`item.<named>[0].<unnamed>`) now gets `undefined` for the unnamed part, with no error. Grep your codebase for `include: {` calls whose consumers read a second hop off a bare-named relation, and add the deeper relation explicitly:

  ```typescript
  // Before: relied on `author` auto-expanding its own `organization` relation
  const post = await context.db.post.findUnique({
    where: { id },
    include: { author: true },
  })
  post.author.organization // silently undefined now

  // After: name the relation you actually need
  const post = await context.db.post.findUnique({
    where: { id },
    include: { author: { include: { organization: true } } },
  })
  post.author.organization // present
  ```

  `AccessScopeDepthExceededError` (thrown when an `include` names a relation past `READ_INCLUDE_MAX_DEPTH`) keeps its type, fields, and throw sites — only its message wording changed, from describing an inability to scope to describing a cost refusal, since the depth cap is now a cost limit rather than a security boundary (nothing walks the relationship graph unprompted anymore).

- [#890](https://github.com/OpenSaasAU/stack/pull/890) [`17eb72f`](https://github.com/OpenSaasAU/stack/commit/17eb72f0a9a4b7508e3f318da66bb8d4c6cbd705) Thanks [@list({](https://github.com/list({)! - A computed field — any field carrying a `resolveOutput` hook, virtual or not — is now computed if and only if a read is actually going to return it. A fragment `query` that selects three fields no longer runs every `resolveOutput` on the list and discards the rest: an unselected field's field-level read access is never evaluated and its hook never runs. Its declared relations (`needs`, ADR-0025) are fetched under exactly the same condition, folded recursively at every nesting level — a nested fragment selecting a subset computes only that subset, while a nested `include` still computes every computed field at that level, matching bare and `include`-based reads, which are unaffected: they still compute every computed field on the list, exactly as before. See ADR-0027.

  **This is a silent break — detect it before you upgrade, the same way ADR-0024's and ADR-0026's were.** Two independent behaviors changed with no thrown error:

  1. **A hook's `item` never carries another computed field's resolved output, on any read path.** Previously a virtual field received the already-assembled, already-resolved object, so a virtual field could read an _earlier-declared_ virtual (or any field carrying its own `resolveOutput`, e.g. a `password()`'s wrapper or a formatted display field) and see its resolved value — working only by declaration order, with reordering two fields silently changing the result. Now every computed field's hook sees only the row's stored columns and its own declared dependencies; reaching for a sibling that is itself computed finds nothing there (or its raw stored form, never the wrapped/resolved value), the same as reaching for a field that was never declared. **Grep your config for a `resolveOutput` whose `item` reads a field that is itself computed** — virtual fields reading other virtual fields, or a hook reading a stored field that carries its own `resolveOutput` (a password wrapper, a formatted date) — and recompute from the shared stored columns instead of relying on another field's hook having already run.
  2. **A field's hook no longer runs just because it's on the list — only because a read selects it.** If you relied on a `resolveOutput` hook running for a side effect (logging, cache warming) on every read regardless of a fragment's own field selection, that side effect now only fires when the fragment actually names the field. **Grep for a fragment `query` that intentionally omits a field whose hook you were relying on for a side effect**, and select that field explicitly (or move the side effect to a hook that isn't projection-gated, e.g. `afterOperation`).

  A hookless virtual field (one with `access.read` but no `resolveOutput`) no longer has its read access evaluated at all on any read — such a field can never produce output, so under this rule it does no work at all.

  ```typescript
  // Before: `displayName` (declared after `fullNameCached`) could read the
  // latter's resolved value purely because of declaration order.

    fields: {
      firstName: text(),
      lastName: text(),
      fullNameCached: virtual({
        type: 'string',
        hooks: { resolveOutput: ({ item }) => `${item.firstName} ${item.lastName}` },
      }),
      displayName: virtual({
        type: 'string',
        // item.fullNameCached is now always undefined here — recompute from
        // the shared stored columns instead.
        hooks: { resolveOutput: ({ item }) => `${item.fullNameCached} (${item.firstName[0]}.)` },
      }),
    },
  })

  // After: compute from the stored columns both fields actually share.
  displayName: virtual({
    type: 'string',
    hooks: {
      resolveOutput: ({ item }) => `${item.firstName} ${item.lastName} (${item.firstName[0]}.)`,
    },
  }),
  ```

### Patch Changes

- [#873](https://github.com/OpenSaasAU/stack/pull/873) [`b21d8b2`](https://github.com/OpenSaasAU/stack/commit/b21d8b2af43f7a2a7ea10a89cfb39140a856bd68) Thanks [@borisno2](https://github.com/borisno2)! - Fix `needs` declarations being dropped beneath a caller-named relation that revisits a list (e.g. `include: { author: { include: { posts: true } } }`, or a self-referential `parent`), which left the revisited list's computed fields resolving over `undefined`.

## 0.37.0

### Minor Changes

- [#868](https://github.com/OpenSaasAU/stack/pull/868) [`6bf9dcb`](https://github.com/OpenSaasAU/stack/commit/6bf9dcb1b8d030d57371b6b4a4f55462eb8ab2eb) Thanks [@borisno2](https://github.com/borisno2)! - Add `db.indexes` to `ListConfig` for model-level composite `@@unique`/`@@index` constraints spanning two or more of a list's own fields — the multi-column case single-field `isIndexed` can't reach.

  Entries name OpenSaaS field names, not raw database columns; the generator resolves a scalar field to its own name and a relationship field to its foreign key column:

  ```typescript
  Audition: list({
    fields: {
      student: relationship({ ref: 'Student.auditions' }),
      production: relationship({ ref: 'Production.auditions' }),
    },
    db: {
      // One audition per student per production — a DB-level backstop a
      // hook's existence check alone can't provide against concurrent writes.
      indexes: [{ fields: ['student', 'production'], unique: true }],
    },
  })
  // Generates: @@unique([studentId, productionId])

  AuthVerification: list({
    fields: { identifier: text(), createdAt: timestamp() },
    db: {
      indexes: [
        {
          fields: ['identifier', { field: 'createdAt', sort: 'desc' }],
          name: 'AuthVerification_identifier_createdAt_idx', // adopts an existing constraint name via Prisma's `map:`
        },
      ],
    },
  })
  // Generates: @@index([identifier, createdAt(sort: Desc)], map: "AuthVerification_identifier_createdAt_idx")
  ```

  An entry naming an unknown field, a virtual field, a to-many relationship, or the non-FK side of a one-to-one relationship fails `pnpm generate` with an error naming the list, the entry, and the bad field, rather than being silently dropped or emitted as invalid Prisma. A config with no `db.indexes` generates byte-for-byte identical output to before this change.

- [#870](https://github.com/OpenSaasAU/stack/pull/870) [`7b6189f`](https://github.com/OpenSaasAU/stack/commit/7b6189fa60119a45082ba62dd71d915d93de529c) Thanks [@relationship({](https://github.com/relationship({)! - A relationship field's foreign key can now be declared non-nullable via `db.isNullable: false` — the generated FK column and its relation field lose their `?` together. Omitting the option leaves every existing relationship unchanged (still nullable by default).

  ```typescript

    ref: 'User.sessions',
    db: { isNullable: false },
  })
  // Generates: userId String  (was String?)
  //            user   User    @relation(...)  (was User?)
  ```

  `@opensaas/stack-auth`'s derived Auth lists now use this to match better-auth's own Prisma schema: `Session.expiresAt`, `Verification.expiresAt`, and the `Session.user`/`Account.user` foreign keys generate as required instead of nullable.

  **Migration note:** this changes the generated schema for existing greenfield apps. Running `opensaas generate` followed by `prisma db push`/`prisma migrate dev` will produce a migration that adds `NOT NULL` to `Session.expiresAt`, `Verification.expiresAt`, `Session.userId`, and `Account.userId`. Since better-auth's own adapter always writes these columns, no existing row should violate the new constraint — but back up production data before applying, as with any schema migration.

## 0.36.0

### Minor Changes

- [#857](https://github.com/OpenSaasAU/stack/pull/857) [`cdca174`](https://github.com/OpenSaasAU/stack/commit/cdca17444a5259cd0d3d8604a90a2cea4566cda2) Thanks [@borisno2](https://github.com/borisno2)! - Add `needs` to the base field config: a computed field can declare the immediate relations its `resolveOutput` hook depends on, so the read fetches exactly those — without widening what the caller receives (ADR-0025).

  Since ADR-0024, a bare read (no caller `include`) returns a row's own columns only, so a virtual field reading `item.someRelation` silently computed over `undefined` unless a caller happened to include it. `needs` fixes that:

  ```typescript
  Order: list({
    fields: {
      lineItems: relationship({ ref: 'LineItem.order', many: true }),
      total: virtual({
        type: 'number',
        needs: ['lineItems'],
        hooks: {
          resolveOutput: ({ item }) =>
            item.lineItems.reduce((sum, li) => sum + li.price * li.quantity, 0),
        },
      }),
    },
  })
  ```

  The declared relation is fetched wherever the field is computed — at the root of a read and at every nested level — and is scoped through the Access Filter exactly like a caller-named relation: a dependency the session can't query is not fetched, and the hook sees nothing in its place. A field always computes on whatever it can see, so a partially-denied dependency still produces a value rather than being withheld. The relation itself is stripped from the result unless the caller named it too, for both `include` reads and fragment `query` reads.

  `needs` is available on every field type, not only `virtual()`. `opensaas generate` now also validates every `needs` declaration: an entry naming a non-relationship or non-existent field, or a declaration closure that can't fit within the read-include depth cap from any starting point, fails generation with a message naming the offending field/chain rather than silently truncating at runtime.

  See `docs/adr/0025-a-computed-field-declares-the-relations-it-needs.md`.

### Patch Changes

- [#859](https://github.com/OpenSaasAU/stack/pull/859) [`ebb4cd3`](https://github.com/OpenSaasAU/stack/commit/ebb4cd3515ff40f960f888e7b4147d1d089a0966) Thanks [@borisno2](https://github.com/borisno2)! - Fix `isIndexed: true` on `text`, `decimal` and `calendarDay` emitting an invalid inline `@index` attribute, producing a schema Prisma rejects with "Attribute not known: @index".
  Non-unique indexes are now emitted as block-level `@@index([field])`; `isIndexed: 'unique'` is unchanged.

## 0.35.0

### Minor Changes

- [#853](https://github.com/OpenSaasAU/stack/pull/853) [`d0c94a9`](https://github.com/OpenSaasAU/stack/commit/d0c94a994e8be67742c97b6757ca4dd4e454f682) Thanks [@borisno2](https://github.com/borisno2)! - **This break is silent.** A `context.db` read with no `include` (and no fragment `query`) used to auto-include every readable relationship of the list, recursing up to 5 levels deep. It now returns the row's own columns plus its virtual fields only — matching Prisma's own semantics for a bare read — and relations arrive only when you name them. A read that used to return `post.author` now returns no `author` key at all: no error, no warning, just less data (ADR-0024). This applies uniformly to `findUnique`, `findMany`, and a singleton's `get()`, under sudo and under a session alike. Foreign-key columns (e.g. `authorId`) are unaffected and always returned, so a relation stays reachable by id without an `include`.

  **Detect call sites that need updating:**

  - Grep for bare reads: `context.db.*.find*` calls (or a singleton's `.get()`) with no `include` and no `query` argument, whose result is later used to access a relationship field.
  - Grep for `resolveOutput` hooks on `virtual` fields that read a relation off `item` (e.g. `item.author`, `item.posts`) — these silently degrade the same way, since a hook's own `context.db` read is subject to the same rule.

  **Migrate** by naming the relation explicitly, either via `include`:

  ```typescript
  // Before — relied on the auto-include
  const post = await context.db.post.findUnique({ where: { id } })
  post.author // used to be populated

  // After — name it
  const post = await context.db.post.findUnique({
    where: { id },
    include: { author: true },
  })
  post.author // populated
  ```

  or via a fragment `query`:

  ```typescript
  const post = await context.db.post.findUnique({
    where: { id },
    query: postWithAuthorFragment,
  })
  ```

  A `resolveOutput` hook that read `item.<relation>` should instead read through `context.db` with an explicit `include`, or its caller should pass one.

  **Singleton `get()` gains caller-`include` support** it never had — it can now be narrowed and widened like any other read:

  ```typescript
  const settings = await context.db.settings.get({ include: { homepage: true } })
  ```

  Bare reads also stop evaluating operation-level `query` access on related lists (that walk previously ran for every relation at every level before fetching anything), so an access function relied on for a side effect will no longer fire on a bare read.

  See `docs/adr/0024-a-read-with-no-include-fetches-scalars-not-relations.md` for the full rationale.

## 0.34.0

### Minor Changes

- [#846](https://github.com/OpenSaasAU/stack/pull/846) [`fedc858`](https://github.com/OpenSaasAU/stack/commit/fedc858f41bf5cacf001f64e7b710112f2fce20b) Thanks [@borisno2](https://github.com/borisno2)! - Fix unbounded recursion when a `resolveOutput` hook issues its own read ([#844](https://github.com/OpenSaasAU/stack/issues/844)): a hook's read could return rows whose own `resolveOutput` hooks issued further reads with no bound, driving the process to the V8 heap limit on a cyclic readable-relationship graph.

  Reads are now tracked with a resolve chain — the ordered `(list, field)` pairs a read has entered via `resolveOutput` hooks. A hook that would re-enter a pair already on its own chain throws the new `ResolveOutputCycleError` naming the full chain, instead of recursing forever:

  ```ts
  import { ResolveOutputCycleError } from '@opensaas/stack-core'

  try {
    await context.db.user.findMany({})
  } catch (err) {
    if (err instanceof ResolveOutputCycleError) {
      // err.chain: readonly { listKey: string; fieldKey: string }[]
    }
  }
  ```

  An acyclic chain that runs deeper than `RESOLVE_CHAIN_MAX_LENGTH` (a cost limit, not a correctness guard) omits the field and logs a single `console.warn` instead of throwing — a legitimately terminating hook chain (e.g. a virtual field reading another virtual field several hops deep) is never denied.

  This also fixes a related bug where a plain top-level read running concurrently with an unrelated in-flight `resolveOutput` hook could have its own nested auto-include silently collapsed, because the previous implementation tracked "am I inside a hook?" on one mutable counter shared by the whole request.

  **Breaking (internal plumbing only):** `AccessContext`'s underscore-prefixed `_resolveOutputCounter: { depth: number }` is replaced by `_resolveOutputChain: readonly { listKey: string; fieldKey: string }[]`. Application code never reads this field. Hand-built `AccessContext` mocks in tests need a one-line update:

  ```ts
  // Before
  _resolveOutputCounter: {
    depth: 0
  }
  // After
  _resolveOutputChain: []
  ```

## 0.33.0

### Minor Changes

- [#838](https://github.com/OpenSaasAU/stack/pull/838) [`0caf680`](https://github.com/OpenSaasAU/stack/commit/0caf68007e41b69f1a5d5f74fb15df2548a559dc) Thanks [@borisno2](https://github.com/borisno2)! - **Behavior change:** reads that previously returned deeply-nested relation data unscoped now throw instead. A caller-supplied `include` nested past the Access Filter's read-include depth cap (`READ_INCLUDE_MAX_DEPTH`, 5) used to fail OPEN — the relation was fetched with no row filter and its fields were never access-checked or `resolveOutput`-processed. It now fails CLOSED: the read throws a new `AccessScopeDepthExceededError` (exported from `@opensaas/stack-core`) naming the list, relation field, and depth reached, instead of returning unscoped data.

  ```typescript
  import { AccessScopeDepthExceededError } from '@opensaas/stack-core'

  try {
    await context.db.post.findMany({
      include: { author: { include: {/* … nested past the depth cap */} } },
    })
  } catch (err) {
    if (err instanceof AccessScopeDepthExceededError) {
      // err.listKey / err.fieldKey / err.depth — restructure into shallower reads.
    }
  }
  ```

  An ordinary read with no caller `include`, or one within the depth limit, is unaffected — the auto-include still stops silently at the cap, matching prior behavior. A read issued from inside a `resolveOutput`/virtual-field hook now also row-scopes its immediate relations (previously it skipped scoping entirely at that point). Field-level read access and `resolveOutput` hooks are now applied at every nesting depth on the returned rows, with no independent cap of their own. See ADR-0022 and issue [#830](https://github.com/OpenSaasAU/stack/issues/830).

### Patch Changes

- [#839](https://github.com/OpenSaasAU/stack/pull/839) [`1a3f51d`](https://github.com/OpenSaasAU/stack/commit/1a3f51d5837d6e5244ccf04c3d14c41c264701c3) Thanks [@borisno2](https://github.com/borisno2)! - Fix `beforeTransaction`/`afterTransaction` hooks not firing for lists reachable only past the involved-list enumeration's old fixed depth cap. These hooks now fire for every list a write touches regardless of nesting depth, so compensation logic that previously never ran will start running — that was a bug, not a contract.

## 0.32.0

## 0.31.1

## 0.31.0

### Minor Changes

- [#750](https://github.com/OpenSaasAU/stack/pull/750) [`047487a`](https://github.com/OpenSaasAU/stack/commit/047487adf502f10f7f6774ff52c38c70d465f533) Thanks [@borisno2](https://github.com/borisno2)! - Add a `bulkDelete` server action for list-level bulk deletion

  `context.serverAction` now accepts `{ listKey, action: 'bulkDelete', ids }`. It
  deletes each id row-by-row through the secured context, honouring Silent failure
  (a denied or missing row returns `null` and is not counted; one row's error does
  not abort the rest), and returns `{ deleted, total }`.

  The result is deliberately a count shape rather than the single-op `{ success }`
  shape, so a UI `serverAction` wrapper that redirects on a single-item success
  (the item-form pattern) does not hijack a list-level bulk operation.

  ```ts
  const result = await context.serverAction({
    listKey: 'Post',
    action: 'bulkDelete',
    ids: ['a', 'b', 'c'],
  })
  // result: { deleted: 2, total: 3 }  // one row was denied/missing
  ```

- [#755](https://github.com/OpenSaasAU/stack/pull/755) [`9cd06dd`](https://github.com/OpenSaasAU/stack/commit/9cd06dddb45512966affc3a6b3455e97595c0de2) Thanks [@list({](https://github.com/list({)! - Admin chrome polish: opt-in nav counts and avatar label cells ([#735](https://github.com/OpenSaasAU/stack/issues/735))

  Two per-list opt-ins for the admin UI, both off by default.

  **Nav counts** — set `ui.navCount: true` on a list to show an access-scoped
  record count next to its nav item. The count is fetched through the secured
  context, so it only ever reflects what the current session may see; no count
  query runs for lists that don't opt in, and a list whose query access is
  statically denied renders no count rather than a misleading zero.

  ```typescript
  lists: {
    Post: list({
      fields: {
        /* ... */
      },
      ui: { navCount: true },
    }),
  }
  ```

  **Avatar label cells** — set `ui.avatar: true` to render a list's label column
  with a deterministic initials bubble ahead of the emphasized Item label. The
  initials and colour derive from the row; the palette is Theme-token-derived (no
  raw hex). A per-field cell override (`ui.cell`) on the label field still wins.

  ```typescript
  lists: {

      fields: {
        /* ... */
      },
      ui: { avatar: true },
    }),
  }
  ```

  New exports:

  - `@opensaas/stack-core`: `resolveNavCounts`, `isListQueryStaticallyDenied`
  - `@opensaas/stack-ui`: `Avatar` primitive, `AvatarLabelCell`, and the
    `getInitials`, `getAvatarTone`, `AVATAR_TONES` helpers. New Slots:
    `avatar`, `cell-avatar-label`, `nav-count`.

- [#759](https://github.com/OpenSaasAU/stack/pull/759) [`b190813`](https://github.com/OpenSaasAU/stack/commit/b190813a4531bd01b3206845b2c531099e0a204a) Thanks [@borisno2](https://github.com/borisno2)! - Add custom Bulk actions from list config (admin list view)

  A list can now declare list-specific Bulk actions under `ui.listView.bulkActions`. Each action's button renders in the list view's selection bar (in declaration order) alongside the built-in Delete. The action's server-side `handler` receives the selected ids and the secured context, so all its work runs through access control and hooks — a denied row is a Silent failure absorbed into the outcome, never leaked.

  ```typescript
  Post: list({
    fields: { title: text(), status: select({ options: [/* ... */] }) },
    ui: {
      listView: {
        bulkActions: [
          {
            key: 'publish',
            label: 'Publish',
            // Optional: `variant`, `destructive` (confirm first),
            // `hasAccess` (server-side visibility gate).
            handler: async ({ ids, context }) => {
              let n = 0
              for (const id of ids) {
                const updated = await context.db.post.update({
                  where: { id },
                  data: { status: 'published' },
                })
                if (updated) n++
              }
              return { message: `Published ${n} of ${ids.length}` }
            },
          },
        ],
      },
    },
  })
  ```

  Only serialisable metadata (`key`/`label`/`variant`/`destructive`) crosses to the client; the `handler`/`hasAccess` functions stay on the server. Clicking the button sends the `key` and selected ids back through the generic server action, which looks the handler up and runs it with a freshly-rebuilt secured context. Selection is enabled for a list that has custom actions even when Delete is denied. CSV export is documented as a recipe using this surface rather than shipping as a built-in.

- [#754](https://github.com/OpenSaasAU/stack/pull/754) [`f67cd79`](https://github.com/OpenSaasAU/stack/commit/f67cd798724712a90d7ada8f28202d3d6371693f) Thanks [@borisno2](https://github.com/borisno2)! - Add the Filter builder input UI for the admin list view ([#731](https://github.com/OpenSaasAU/stack/issues/731))

  The admin list view now ships a `FilterBuilder` that constructs the `?search=`
  filter query the filter engine already consumes (ADR-0017) — a free-text search
  box plus structured field / operator / value rows. Available fields, operators,
  and value suggestions are derived entirely from each field's self-contained
  `getFilterSpec` (via the serializable `collectFilterSuggestions` metadata), so
  there is no field-type `switch` and no functions cross the server/client
  boundary. Applied filters flow through the same secured `context.db`, so
  filtering can only ever narrow what a session may see.

  `@opensaas/stack-core` gains `serializeFilterQuery(tokens)` — the exact inverse
  of `parseFilterQuery` — so the builder produces the grammar the engine parses
  with the quoting and operator-prefix rules kept next to the parser.

  The `FilterBuilder` is composable (exported from `@opensaas/stack-ui` and
  `@opensaas/stack-ui/standalone`) with theme-token styling and `data-slot` parts
  for extension:

  ```tsx
  import { FilterBuilder } from '@opensaas/stack-ui/standalone'
  import { collectFilterSuggestions } from '@opensaas/stack-core'

  // Server component: collect serializable suggestion metadata for the list.
  const suggestions = collectFilterSuggestions(listConfig, 'Post', config)

  // Client: build and apply a `?search=` query.
  <FilterBuilder
    suggestions={suggestions}
    defaultValue={search}
    onApply={(query) => router.push(`/admin/post?search=${encodeURIComponent(query)}`)}
  />
  ```

  The list view wires this in automatically; existing `?search=` URLs keep
  working unchanged.

- [#746](https://github.com/OpenSaasAU/stack/pull/746) [`dcb10e2`](https://github.com/OpenSaasAU/stack/commit/dcb10e27c28a8a8f9a5e625f550ac5c750436eb6) Thanks [@borisno2](https://github.com/borisno2)! - Add the admin UI filter engine: a Filter spec field-builder contract and URL-driven server-side list filtering (ADR-0017).

  Fields now declare their filtering capability through a new optional `getFilterSpec` method — a peer of `getPrismaType`/`getTypeScriptType` on the field-builder contract. It reports the operators a field supports, a pure token→condition mapper, and serializable suggestion metadata. Core field types implement it (text contains + free text, integer/decimal/timestamp/calendarDay comparisons, select/checkbox equality against enumerated values, relationship by label lookup). A field without a spec — `password`, `json`, `virtual`, or any third-party field that hasn't adopted one — is simply not filterable, so the addition degrades gracefully everywhere.

  The admin list view now parses the URL filter query (the list's `search` param) through the engine and merges the result into the access-controlled query via the secured context, so filtering runs server-side and can only ever narrow — never widen — what a session may see. This replaces the previous hard-coded `type === 'text'` search; free-text behavior is now driven by each text field's Filter spec.

  Grammar (ADR-0017): implicit-AND tokens, quoted multi-word values, `>`/`>=`/`<`/`<=` comparisons on numeric/date fields, and bare words as free text. Unknown syntax degrades to free text, never errors.

  Multi-word free-text UX shift (intentional, per ADR-0017): bare words now combine with AND, so `hello world` requires each word to match separately (not the literal substring `hello world`). To match a contiguous phrase, quote it: `"hello world"`. A pasted URL such as `http://x` is treated as a single free-text token and searched verbatim — the `http:` prefix is not parsed as a field.

  New exports from `@opensaas/stack-core`:

  ```typescript
  import {
    parseFilterQuery, // (query) => FilterToken[]  — pure
    buildFilterWhere, // (tokens, specs) => where   — pure
    collectFilterSpecs, // (listConfig, listKey, config) => specs
    buildListFilterWhere, // (query, listConfig, listKey, config) => where
    collectFilterSuggestions, // serializable autocomplete metadata
  } from '@opensaas/stack-core'

  // e.g. "status:Published views:>10 author:\"Ada Lovelace\" beta"
  const where = buildListFilterWhere(query, listConfig, listKey, config)
  const rows = await context.db.post.findMany({ where }) // ANDed with the access filter
  ```

  Third-party field authors can implement `FilterSpec` (exported from `@opensaas/stack-core/extend`) to make their field filterable.

- [#760](https://github.com/OpenSaasAU/stack/pull/760) [`f8b6f02`](https://github.com/OpenSaasAU/stack/commit/f8b6f02c18322d0d04a7c3cc82e579d0ba9a2da9) Thanks [@borisno2](https://github.com/borisno2)! - Add inline cell editing to admin Relationship tables

  Cells in a to-many Relationship table on the item view are now editable in place.
  Click a cell to edit it, commit with Enter or blur, cancel with Escape. Each
  commit is a single-field update on the **related** row through the secured
  context, so the related list's own operation- and field-level update access plus
  its hooks/validation apply — never the parent's. The update is optimistic and
  reverts, with a visible reason, on a Silent failure (access denied / row gone) or
  a validation error (inline field errors surface too). Committed values re-render
  through the Cell registry, so select cells stay coloured badges.

  A field the session cannot write — or a table whose related-list update access is
  statically denied — renders read-only with no edit affordance; row-level
  (filter-scoped) denials surface at commit as a revert. Non-editable cells keep
  click-to-navigate; main list tables are unchanged (this is Relationship-table
  only).

  - `@opensaas/stack-core`: the generic server action gains a distinct
    `updateRelated` result shape (`{ updated, error?, fieldErrors? }`), and
    `checkFieldAccess` is exposed on `@opensaas/stack-core/internal` so the UI can
    decide the edit affordance without a parallel field-access evaluator.
  - `@opensaas/stack-ui`: `RelationshipTableClient` accepts `editableColumns`; the
    editable cell reuses the field-component registry for its editor and the Cell
    registry for its display (new Slots: `relationship-table-cell-display`,
    `relationship-table-cell-editor`, `relationship-table-cell-edit-trigger`,
    `relationship-table-cell-error`).

- [#757](https://github.com/OpenSaasAU/stack/pull/757) [`c05701e`](https://github.com/OpenSaasAU/stack/commit/c05701e523815b8f411a6d39e57bbb9317dc2a9d) Thanks [@borisno2](https://github.com/borisno2)! - Add a pre-linked create drawer to read-only Relationship tables (issue [#738](https://github.com/OpenSaasAU/stack/issues/738))

  The item view's read-only Relationship tables now offer a "+ Add" control that
  opens a drawer hosting the related list's create form, with the back-reference to
  the current record preset and hidden. On submit the new row is created through
  the secured context already linked to the parent, then the drawer closes and the
  table refreshes.

  Create-and-link semantics (ADR-0018): the create runs on the RELATED list, so
  the related list's own `create` access control, hooks, and field-level access
  apply — never the parent's. The back-reference is set on the server from the
  field/parent id (never trusted from the client payload). The "+ Add" is shown
  only when a back-reference exists to preset the link and the related list's
  `create` access is not statically denied; a filter/function-scoped denial
  surfaces at commit time as a generic error (no denied-vs-absent leak).

  New generic server action (`@opensaas/stack-core`):

  ```ts
  await context.serverAction({
    listKey: 'Post', // the RELATED list
    action: 'createRelated',
    data: { title: 'Hello', slug: 'hello' },
    field: 'author', // the back-reference field on Post
    parentId: user.id, // the record being edited
  })
  // → { created: true, id } | { created: false, error?, fieldErrors? }
  ```

  The drawer (`RelationshipCreateDrawer` from `@opensaas/stack-ui`) mounts on the
  existing `relationship-table-toolbar` seam and reuses the shared item-form engine
  and field-component registry, so the related list's full validation and required
  fields are enforced even when a required field is not one of the table's columns.

- [#756](https://github.com/OpenSaasAU/stack/pull/756) [`8199238`](https://github.com/OpenSaasAU/stack/commit/81992382290f356071955f16efd14f7771045a16) Thanks [@list({](https://github.com/list({)! - Add relationship-table row removal to the admin item view (ADR-0018)

  Each read-only Relationship table row now has a ✕ removal control. By default it
  **disconnects** the related row from the current record (non-destructive — the
  row survives and still appears on its own list), gated on the related list's
  update access. A per-relationship opt-in truly deletes the related row (behind a
  confirmation, gated on the related list's delete access), or hides the control
  entirely. Where the schema makes disconnect impossible (a required foreign key on
  the related side) the control is hidden unless delete is opted in. Removals run
  through the secured context, so an access-denied removal is a Silent failure: the
  row stays with a visible reason.

  Configure per relationship via `ui.itemView.removeAction`:

  ```typescript

    fields: {
      // Default: ✕ disconnects the post (it still exists).
      posts: relationship({ ref: 'Post.author', many: true }),
      // Opt in to destructive delete (confirmed).
      notes: relationship({
        ref: 'Note.owner',
        many: true,
        ui: { itemView: { removeAction: 'delete' } }, // 'disconnect' (default) | 'delete' | 'none'
      }),
    },
  })
  ```

  `@opensaas/stack-core` adds a `removeRelated` server action (distinct
  `{ removed }` result shape, like `bulkDelete`, so a redirect-on-success wrapper
  never hijacks an in-place removal) and the `RelationshipItemViewConfig.removeAction`
  option.

- [#745](https://github.com/OpenSaasAU/stack/pull/745) [`4d99e91`](https://github.com/OpenSaasAU/stack/commit/4d99e910b61c6196564a7248abf3d32b1d6be883) Thanks [@borisno2](https://github.com/borisno2)! - Add a Cell registry with default cells for core field types

  List tables now render every value through a **Cell** resolved by a
  cell-component registry that mirrors the form-field registry's priority chain:
  per-field override → custom type registry → field-type registry → plain-text
  fallback. Each core field type ships a default Cell — text (plain), integer
  (tabular figures), select (coloured Badge), timestamp (formatted date), checkbox
  (mark), and to-one relationship (Item label link). Unknown/third-party types
  without a registered Cell fall back to plain text.

  Select options gain optional, additive per-option UI metadata mapping a value to
  a badge variant. Existing options keep working unchanged; unmapped options render
  the neutral badge.

  ```typescript
  // opensaas.config.ts — colour a status value in list-table cells
  status: select({
    options: [
      { label: 'Draft', value: 'draft', ui: { variant: 'secondary' } },
      { label: 'Published', value: 'published', ui: { variant: 'success' } },
    ],
  })
  ```

  Register a Cell for a custom/third-party field exactly as you register its form
  component, or override a single field's Cell:

  ```typescript
  'use client'
  import { registerCellComponent } from '@opensaas/stack-ui'
  registerCellComponent('myField', MyCell)

  // or per-field override (highest priority)
  price: integer({ ui: { cell: CurrencyCell } })
  ```

- [#751](https://github.com/OpenSaasAU/stack/pull/751) [`20459b5`](https://github.com/OpenSaasAU/stack/commit/20459b5a7f8b2578342509442d36017cfa2f08f6) Thanks [@list({](https://github.com/list({)! - Derive the admin item view from the list shape, with read-only Relationship tables and a totals footer ([#734](https://github.com/OpenSaasAU/stack/issues/734))

  A record's edit page now derives its layout from the list's shape. Scalar and
  to-one fields stay in a details card (whole-form Save/Cancel, unchanged), and
  each to-many relationship renders as a read-only **Relationship table**: one
  to-many relationship gives a two-column split, none gives a single centered
  card, several stack. Table columns default to the related list's own column
  curation minus the back-reference to the parent, cells come from the cell
  registry, and a totals footer always shows the row count plus sums for any
  explicitly-configured numeric columns (each formatted by that column's Cell).
  Rows are fetched through the secured context, so only access-visible data shows.
  Rows are read-only here — a row click navigates to the related record.

  `@opensaas/stack-core` gains additive item-view config (no breaking changes):

  ```typescript
  lists: {

      fields: {
        posts: relationship({
          ref: 'Post.author',
          many: true,
          ui: {
            itemView: {
              // Override the Relationship table's columns…
              columns: ['title', 'status', 'viewCount'],
              // …and sum numeric columns in the totals footer.
              sum: ['viewCount'],
              // Or demote it back to the compact picker in the details card:
              // displayMode: 'picker',
            },
          },
        }),
      },
      // Reorder the Relationship-table sections:
      ui: { itemView: { order: ['posts'] } },
    }),
  }
  ```

  New `@opensaas/stack-ui` exports: `RelationshipTable`, `RelationshipTableClient`,
  and the pure `deriveItemViewLayout` helper (with `ItemViewLayout`,
  `ItemViewArrangement`, `RelationshipTableSection`). The Relationship table ships
  named Slots (`relationship-table`, `relationship-table-toolbar`,
  `relationship-table-row`, `relationship-table-cell`, `relationship-table-footer`)
  as extension seams for the follow-up inline-edit, create-drawer, and row-removal
  work.

- [#774](https://github.com/OpenSaasAU/stack/pull/774) [`62a1612`](https://github.com/OpenSaasAU/stack/commit/62a16127c7b6610a35fb239911eff3486de585be) Thanks [@borisno2](https://github.com/borisno2)! - Bound the admin item-view Relationship tables with a `take` and a "showing N of M" footer

  The read-only Relationship tables on a record's edit page (issue [#734](https://github.com/OpenSaasAU/stack/issues/734)) previously
  fetched every related row unbounded. They now fetch a bounded page of related rows
  and surface the full access-scoped total in the footer.

  - **Bounded fetch:** each to-many Relationship table fetches at most a default cap
    of related rows (`DEFAULT_ITEM_VIEW_TAKE`, 10), overridable per relationship via
    `ui.itemView.take`. Rows are still fetched through the secured context, so only
    access-visible rows come back.
  - **"Showing N of M" footer:** the totals footer now reads `Showing N of M rows`,
    where N is the rendered (bounded) count and M is the full access-scoped total,
    fetched via a filtered `_count` that folds the related list's own `query` access
    in (mirroring the list view's count columns). A fully-denied related list reads
    `Showing 0 of 0` and never leaks a true total. The row count is always shown,
    including the zero-column footer path.

  ```typescript
  sessions: relationship({
    ref: 'Session.user',
    many: true,
    // Cap this table at 5 rows; the footer still shows the full access-scoped total.
    ui: { itemView: { take: 5 } },
  })
  ```

  Core: `mergeIncludeWithAccessControl` now preserves a caller-supplied `take` on a
  to-many relation include (it only narrows the fetch, never widening past the access
  `where`), so the secured `findUnique`/`findMany` include can bound related-row reads.

- [#764](https://github.com/OpenSaasAU/stack/pull/764) [`c210319`](https://github.com/OpenSaasAU/stack/commit/c210319c3b25ff74d832d3c2ec5d3253d5d8b832) Thanks [@list({](https://github.com/list({)! - Admin list view: to-many relationship columns render an access-visible count, sort by relation count, and filter by numeric count comparisons (issue [#732](https://github.com/OpenSaasAU/stack/issues/732)). Virtual fields render via their Cell but are excluded from sorting and filtering.

  A to-many relationship used as a list column now shows the count of the related rows the session may see — fetched in the SAME query via a filtered Prisma `_count`, with the related list's `query` access folded into the count's `where`, so it never counts rows the session cannot read and issues no per-row query. Clicking the column header sorts by relation `_count`, and its Filter spec offers numeric comparisons on the count (`posts:>5`) in the filter builder and in shared URLs.

  Because Prisma cannot compare a relation count in a `where`, a to-many relationship's Filter spec emits a structured count marker that is resolved to an access-scoped `{ id: { in } }` before the query runs, through the secured context.

  New `@opensaas/stack-core` exports: `buildRelationshipCountSelect`, `resolveRelationshipCountFilters`, `isToManyRelationshipField`, and `RELATIONSHIP_COUNT_FILTER_KEY` (with the `RelationshipCountFilterMarker` type).

  ```ts
  // A to-many relationship column now shows an access-scoped count and is
  // sortable / filterable by that count — zero config:

    fields: {
      name: text(),
      posts: relationship({ ref: 'Post.author', many: true }),
    },
  })
  // List view: the `posts` column renders the count; its header sorts by count;
  // `posts:>5` filters by count in the builder and in a shared URL.
  ```

### Patch Changes

- [#773](https://github.com/OpenSaasAU/stack/pull/773) [`5a60291`](https://github.com/OpenSaasAU/stack/commit/5a602916f30535604b590b875c363f21930a109f) Thanks [@borisno2](https://github.com/borisno2)! - Harden `createRelated` server action: reject malformed calls that supply only one of `field`/`parentId`, and validate that the back-reference names a relationship field before injecting the parent connect.

- [#775](https://github.com/OpenSaasAU/stack/pull/775) [`2fcb582`](https://github.com/OpenSaasAU/stack/commit/2fcb5820bc00d9d432265d1ba01404097e296e8e) Thanks [@borisno2](https://github.com/borisno2)! - Return a generic "Action failed" message (and log the real error server-side) when a custom bulk-action handler throws an unexpected non-Prisma error, instead of surfacing its internal message to the client

- [#771](https://github.com/OpenSaasAU/stack/pull/771) [`85c7fc3`](https://github.com/OpenSaasAU/stack/commit/85c7fc3b3a0090a986cafa0e46b1798f237264da) Thanks [@borisno2](https://github.com/borisno2)! - Harden relationship count-filter resolution: preserve any sibling conditions co-present in a `_countFilter` marker's AND-member instead of replacing it wholesale, and document why the secured count read intentionally keeps its full projection (`context.db` does not honour `select`).

- [#780](https://github.com/OpenSaasAU/stack/pull/780) [`55d55e0`](https://github.com/OpenSaasAU/stack/commit/55d55e0a1ed9521b6e31283524d9194a9420059a) Thanks [@borisno2](https://github.com/borisno2)! - Fix a to-one relationship filter token (e.g. `author:Ada`) leaking related-list data by ANDing the related list's `query` access filter into the nested condition instead of running it unscoped.

- [#794](https://github.com/OpenSaasAU/stack/pull/794) [`96e1067`](https://github.com/OpenSaasAU/stack/commit/96e1067661c7ebc8e23896086fec7428e475dd03) Thanks [@borisno2](https://github.com/borisno2)! - Fix multi-column fields (e.g. storage `image()`/`file()` in Keystone-parity mode) writing an unrecognised value silently instead of failing validation. The column split now runs after `validateFieldRules`, not before, at the top-level and nested write paths.

## 0.30.0

### Minor Changes

- [#744](https://github.com/OpenSaasAU/stack/pull/744) [`5e135ef`](https://github.com/OpenSaasAU/stack/commit/5e135ef635dd7cd97ab106f46fbf808250aa079e) Thanks [@borisno2](https://github.com/borisno2)! - MCP runtime: serve plugin-registered tools, support Zod input schemas, and pass custom session fields through to access control

  - Tools registered by plugins via `registerMcpTool` (e.g. the RAG plugin's `semantic_search_*` tools) are now listed by `tools/list` and callable via `tools/call` — previously they were stored but never served.
  - Custom tool `inputSchema` may now be a Zod schema or a plain JSON Schema object. Zod schemas are converted to JSON Schema for `tools/list` and validated on `tools/call` (invalid input returns a JSON-RPC `-32602` error):

  ```typescript
  mcp: {
    customTools: [
      {
        name: 'publish_post',
        description: 'Publish a draft post',
        inputSchema: z.object({ id: z.string() }),
        handler: async ({ input, context }) => {
          return context.db.post.update({
            where: { id: input.id },
            data: { status: 'published' },
          })
        },
      },
    ]
  }
  ```

  - MCP sessions now pass custom fields through to access control. Transport fields (`accessToken`, `expiresAt`, `scopes`) are stripped; everything else — `userId` plus any fields your session provider attaches (email, role, ...) — reaches `context.session`, so session-based access rules behave consistently over MCP.

### Patch Changes

- [#741](https://github.com/OpenSaasAU/stack/pull/741) [`afa865f`](https://github.com/OpenSaasAU/stack/commit/afa865f62ed7968b494a87e0621cf71bacd36f39) Thanks [@borisno2](https://github.com/borisno2)! - Update documentation links to the restructured docs site URLs (Diátaxis layout)

## 0.29.0

### Minor Changes

- [#725](https://github.com/OpenSaasAU/stack/pull/725) [`f51cef8`](https://github.com/OpenSaasAU/stack/commit/f51cef876d6376e4e2bc8ac990229ff60e232bb1) Thanks [@borisno2](https://github.com/borisno2)! - Wire field help text through the admin renderer via `ui.description`

  Field authors can now set help/description text on a field's `ui.description`
  and have it render beneath the control in the prebuilt admin UI. `FieldRenderer`
  surfaces `ui.description` to the rendered field component as its `helpText` prop,
  which displays through the shared field-shell `FieldHelp` (data-slot="field-help").
  Previously `helpText` only worked when a field component was composed by hand.

  ```typescript
  fields: {
    slug: text({
      ui: { description: 'URL-friendly identifier, lowercase only.' },
    }),
  }
  ```

  The option is optional and non-breaking; fields without a description render no
  help text, exactly as before.

- [#713](https://github.com/OpenSaasAU/stack/pull/713) [`56e9f9b`](https://github.com/OpenSaasAU/stack/commit/56e9f9b0a4d1920662cf0564682e767993917b56) Thanks [@borisno2](https://github.com/borisno2)! - Add the theming token contract and a pure `ui.theme` compiler, proven end-to-end through Button.

  The UI package stylesheet now defines the full Theme token vocabulary as a single, un-driftable contract: the shadcn color set plus `success`/`warning` (with foregrounds) and a `gradientFrom`/`gradientTo` pair, `--font-sans`/`--font-mono`/`--font-heading` (heading defaults to sans), a single `--radius` knob with derived sm/md/lg sizes, and `--shadow-sm`/`--shadow-md`/`--shadow-lg` — all with light and dark values side by side via `light-dark()`.

  `ThemeConfig` is a clean break (ADR-0015). Colors accept any valid CSS color string and are emitted verbatim — the compiler never parses colors. Bare HSL triplets (`'220 20% 97%'`) are no longer accepted and fire a dev-mode warning suggesting an `hsl()` wrap.

  ```typescript
  ui: {
    theme: {
      preset: 'modern', // 'modern' | 'classic' | 'neon'
      colors: { primary: '#16a34a' }, // hex, oklch(...), rgb(...), hsl(...)
      darkColors: { primary: '#4ade80' },
      fonts: { sans: 'var(--font-inter), system-ui, sans-serif' }, // compose with next/font
      radius: 0.5, // rem
      shadows: { sm: 'none', md: 'none', lg: 'none' }, // flat theme
    },
  }
  ```

  The config layer compiles onto the same CSS custom properties the stylesheet declares, so the two can never drift. `Button` is restyled to consume only these tokens (color, radius, shadow, font) and carries a stable `data-slot="button"`.

  Migration: wrap any old bare-triplet color value in `hsl()` (`'220 20% 97%'` → `'hsl(220 20% 97%)'`). Preset-only configs need no changes.

## 0.28.0

### Minor Changes

- [#696](https://github.com/OpenSaasAU/stack/pull/696) [`0bcfb4a`](https://github.com/OpenSaasAU/stack/commit/0bcfb4a6f1183ee75017bee73566f5aaa3b5408e) Thanks [@borisno2](https://github.com/borisno2)! - `Plugin['runtime']` now receives a `sudo` helper as a second argument — `runtime(context, sudo)` — mirroring `StackContext.sudo()` one layer lower. Call `sudo().db` for reads/writes that must bypass access control but still run hooks, for example a plugin's identity lookup that shouldn't depend on the caller's own list access policy. `sudo` is a plain function argument, not a method on `context` (`AccessContext`) itself.

### Patch Changes

- [#690](https://github.com/OpenSaasAU/stack/pull/690) [`aec907f`](https://github.com/OpenSaasAU/stack/commit/aec907f29b31ca507831d729182938975ec4b4fa) Thanks [@borisno2](https://github.com/borisno2)! - Fix relationship live-search 500 when the target list's label field is a virtual field by ordering by `id` instead of the non-orderable virtual column

- [#695](https://github.com/OpenSaasAU/stack/pull/695) [`fd64913`](https://github.com/OpenSaasAU/stack/commit/fd64913ac65ed60440eaee210a34a6f8e3824c21) Thanks [@borisno2](https://github.com/borisno2)! - Fix a plugin's `extendList()` silently overwriting a pre-existing list's operation-level access. Per ADR-0013, an extension that carries `access.operation` for an existing list now throws a config-time error naming the plugin and the list; the auth plugin no longer forwards its own access when extending a list an app already declared.

## 0.27.1

### Patch Changes

- [#674](https://github.com/OpenSaasAU/stack/pull/674) [`1bd4f12`](https://github.com/OpenSaasAU/stack/commit/1bd4f1258f9b3ac77ca048ac657ee31b0299821f) Thanks [@borisno2](https://github.com/borisno2)! - Fix stack overflow when auto-including relationships on a cyclic readable-relationship graph. The auto-include now stops at cycle back-edges (a relation that closes a cycle is fetched flat) instead of re-descending to MAX_DEPTH.

## 0.27.0

### Minor Changes

- [#635](https://github.com/OpenSaasAU/stack/pull/635) [`18c39c8`](https://github.com/OpenSaasAU/stack/commit/18c39c8b8ffc0b0c5c4551385bb67054448e5781) Thanks [@borisno2](https://github.com/borisno2)! - Add a label seam for the admin UI: `getLabelFieldName(listConfig)` resolves the field that represents a list's rows as a single label (`ui.labelField` → `name` → `title` → `id`), and `getItemLabel(listConfig, item)` reads that field off a row, falling back to `id` when it's missing. Both are exported from the root entry point.

  ```typescript
  import { getLabelFieldName, getItemLabel } from '@opensaas/stack-core'

  Post: list({
    fields: { title: text() },
    ui: { labelField: 'title' },
  })

  getLabelFieldName(listConfig) // 'title'
  getItemLabel(listConfig, item) // item.title, or item.id if title is missing
  ```

- [#636](https://github.com/OpenSaasAU/stack/pull/636) [`a15e566`](https://github.com/OpenSaasAU/stack/commit/a15e5660d736c8ea2d4b804c5ef6891510b2ea3d) Thanks [@borisno2](https://github.com/borisno2)! - Add a relationship-options read primitive: `getRelationshipOptions(context, config, relatedListKey, { search?, take?, selectedIds? })` returns a bounded, projected `{ id, label }[]` for relationship editors. It selects only `id` and the resolved label field (via `getLabelFieldName`), so no depth-5 auto-include ever runs; `search` filters via `contains` when the label field is text; results are ordered by the label field; and currently-selected `selectedIds` are always unioned into the result even when outside the `search`/`take` window. Operation-level `query` access on the related list still applies (denied → `[]`).

  Also adds a `relationshipOptions` op on `context.serverAction` so hosts can resolve options from a client without a bespoke endpoint:

  ```typescript
  await context.serverAction({
    listKey: 'Post',
    action: 'relationshipOptions',
    field: 'author',
    search: 'ada',
    take: 20,
    selectedIds: ['user-123'],
  })
  // => { success: true, data: [{ id: 'user-123', label: 'Ada Lovelace' }, ...] }
  ```

  `getRelationshipOptions` is exported from `@opensaas/stack-core` and re-exported from `@opensaas/stack-ui` for server components that already hold a context.

### Patch Changes

- [#664](https://github.com/OpenSaasAU/stack/pull/664) [`37838ef`](https://github.com/OpenSaasAU/stack/commit/37838efbf726b27baa5e1da448d44223c6953e3f) Thanks [@borisno2](https://github.com/borisno2)! - Upgrade TypeScript to v7. `typescript` now resolves to the `@typescript/typescript6` compatibility shim (keeping the classic compiler API available for `typescript-eslint` and Next.js's build-time type-checking, neither of which support TS 7's restructured package yet), while `@typescript-eslint/eslint-plugin` is bumped to 8.63.0 to match. The CLI's Node-build compiler step (ADR-0011) now shells out to `tsc` instead of the removed synchronous `Program` API, using its own pinned native TS 7 binary via a new `@typescript/native` dependency.

- [#633](https://github.com/OpenSaasAU/stack/pull/633) [`9d9c7f8`](https://github.com/OpenSaasAU/stack/commit/9d9c7f8e5afd0b4afb01dc40cb16217f8d675354) Thanks [@borisno2](https://github.com/borisno2)! - Fix virtual fields named in `include`/`select` throwing a Prisma "Unknown field" error. Virtual field keys are now stripped from the query payload while their value is still computed via `resolveOutput`.

- [#637](https://github.com/OpenSaasAU/stack/pull/637) [`002e755`](https://github.com/OpenSaasAU/stack/commit/002e755ca405c23127b3c88378955127cc8b3f67) Thanks [@borisno2](https://github.com/borisno2)! - Fix `calendarDay` writes 500ing on Prisma 7 `@db.Date` columns — a `resolveInput` hook now coerces a `YYYY-MM-DD` string to a UTC-midnight `Date` before validation, and the field's zod schema accepts either shape.

## 0.26.0

### Minor Changes

- [#616](https://github.com/OpenSaasAU/stack/pull/616) [`322d5b6`](https://github.com/OpenSaasAU/stack/commit/322d5b64d11c3e3401493511e0c0e3a1fa20e210) Thanks [@borisno2](https://github.com/borisno2)! - Add `context.transaction()` — an interactive, hook-firing transaction

  You can now run multiple access-checked `context.db.*` operations atomically in one transaction while preserving the access/hook boundary (unlike raw `prisma.$transaction`, which bypasses both). The callback receives a full context whose `db.*` operations enforce access control and run list/field hooks, but persist against a single interactive transaction — so a throw anywhere rolls the whole transaction back.

  > **Superseded — do not copy the example below.** This entry records 0.26.0 as it was released; the API it describes is gone. `context.transaction` now takes no options, so the `isolationLevel` argument does not exist (ADR-0042), and the ORM raises no `P`-prefixed error codes, so the `code` comparison in the retry loop below matches nothing — a caller who copies it gets a loop that silently never retries and rethrows every failure on the first pass. Today a serialization failure arrives as a stack-owned error, tested with `isSerializationFailure(error)`, and a capacity gate is written by taking a row lock on the contended parent with `.forUpdate()` before counting, rather than by retrying (ADR-0047). The transaction itself, and the access/hook boundary this entry is really about, still work as described.

  Options (notably `isolationLevel`, plus `maxWait`/`timeout`) pass through to Prisma, and serialization failures (Prisma `P2034`) propagate to the caller so you own the retry loop. This makes concurrency-sensitive invariants such as a capacity gate enforceable:

  ```typescript
  async function bookSlot(context, slotId) {
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        return await context.transaction(
          async (tx) => {
            const count = await tx.db.booking.count({ where: { slotId } })
            if (count >= CAPACITY) return { booked: false }
            return { booked: true, item: await tx.db.booking.create({ data: { slotId } }) }
          },
          { isolationLevel: 'Serializable' },
        )
      } catch (err) {
        // Serialization failures propagate — retry is caller-owned.
        if (err && typeof err === 'object' && 'code' in err && err.code === 'P2034') continue
        throw err
      }
    }
    throw new Error('exceeded retry budget')
  }
  ```

  Nested `context.db` writes inside the callback join the outer transaction. New `StackContext`, `TransactionOptions`, and `TransactionIsolationLevel` types are exported from `@opensaas/stack-core`. See ADR-0012.

### Patch Changes

- [#620](https://github.com/OpenSaasAU/stack/pull/620) [`0be254e`](https://github.com/OpenSaasAU/stack/commit/0be254e2b2e6bbc0c2f168438aea49d2e1cc7f0b) Thanks [@borisno2](https://github.com/borisno2)! - Apply a field's defaultValue to omitted inputs before create validation (resolve-then-validate, matching Keystone), so isRequired + defaultValue no longer fails on create.

  Note: because an omitted-but-defaulted field is now filled into `resolvedData` before validation, that field's create-side field-level `beforeOperation`/`afterOperation` hooks (gated on the field key being present in `resolvedData`) now fire for defaulted fields where they previously would not.

## 0.25.0

### Minor Changes

- [#602](https://github.com/OpenSaasAU/stack/pull/602) [`44ec937`](https://github.com/OpenSaasAU/stack/commit/44ec9375baa4dacab4e34b03cbefb27c8aec07c9) Thanks [@borisno2](https://github.com/borisno2)! - Make `calendarDay` a `YYYY-MM-DD` string end-to-end (Keystone's CalendarDay scalar)

  `calendarDay` is now a `YYYY-MM-DD` **string** at the `context.db` boundary in
  both directions, so its type, validation, and runtime value finally agree.
  Previously the field validated a `YYYY-MM-DD` string but its TypeScript type was
  `Date`, so a typed caller passing `new Date(...)` hit a runtime `ValidationError`.
  - The field/read type and the generated `CreateInput`/`UpdateInput` input types
    are now `string`.
  - Writes accept only a `YYYY-MM-DD` string; a malformed string or a `Date` is
    rejected at runtime by validation (a `ValidationError`).
  - Storage is unchanged: `DateTime @db.Date` on Postgres/MySQL, the SQLite TEXT
    fallback as before.

  **Behavioral change (reads):** reading a `calendarDay` now returns a
  `YYYY-MM-DD` string instead of a `Date`. A field `resolveOutput` transform
  normalises the value Prisma returns from the `@db.Date` column, using UTC
  components to avoid timezone off-by-one. Consumers that previously relied on a
  `Date` on read should update to the string form:

  ```typescript
  const event = await context.db.event.findUnique({ where: { id } })
  event?.startDate // => '2025-01-15' (string, not Date)

  // Writes: pass YYYY-MM-DD strings, not Date objects
  await context.db.event.create({ data: { startDate: '2025-01-15' } })
  ```

- [#593](https://github.com/OpenSaasAU/stack/pull/593) [`fadd9db`](https://github.com/OpenSaasAU/stack/commit/fadd9dbd17085f4dd15899371a054ec46f943ce4) Thanks [@{](https://github.com/{)! - Nested relation writes now run the full hook pipeline inside one transaction ([#569](https://github.com/OpenSaasAU/stack/issues/569))

  A record written via a nested `create`, `update`, or `delete` now fires the SAME
  list- and field-level `beforeOperation`/`afterOperation` hooks as the equivalent
  top-level write — so side effects (workflows, notifications, billing) are
  identical whether a record is written nested or top-level. Previously nested
  writes ran only `resolveInput`/`validate`/field-rules and silently skipped the
  before/after side-effect hooks.
  - Nested **create** runs `beforeOperation` (create) → persist → `afterOperation`
    receiving the created `item`.
  - Nested **update** runs `afterOperation` receiving both `originalItem` (the row
    before) and the updated `item`.
  - Nested **delete** runs `beforeOperation`/`afterOperation` receiving the
    `originalItem`.

  Existing access control, validation, silent-failure, sudo-bypass, and the [#578](https://github.com/OpenSaasAU/stack/issues/578)
  nested-`connect`/`connectOrCreate` read-access + DB-reachability behavior are
  unchanged. Pass-through nested kinds (`disconnect`/`set`/`updateMany`/
  `deleteMany`) are out of scope and behave as before. See ADR-0010.

  For to-many nested creates (`create: [{A},{B}]`), each created record's
  `afterOperation` now fires exactly once against its OWN distinct row, recovered
  by id-diff against the rows that existed before the write — so a pre-existing
  sibling is never passed as the "created" item, and multiple creates no longer
  collapse to a single row.

  BEHAVIOR CHANGE — every write is now transactional, and a throwing
  `beforeOperation`/`afterOperation` (or validation) rolls the whole write back.
  The entire operation (parent + all nested writes) now runs inside one
  `prisma.$transaction`, so it is atomic. Previously an `afterOperation` that threw
  left the row committed; now it rolls back with the transaction (more
  Keystone-correct). If you relied on a thrown `afterOperation` leaving the row
  persisted, move that work to run after the write returns.

  Inside a `beforeOperation`/`afterOperation` hook, `context.db` (and
  `context.prisma`) are now bound to the write's transaction, so any `context.db`
  write a hook performs participates in — and rolls back with — the same
  transaction. Externally-visible side effects that must survive a rollback should
  not use `context.db` from within these hooks (transaction-boundary hooks for
  that are deferred — see [#590](https://github.com/OpenSaasAU/stack/issues/590)).

  ```ts
  // Nested create now fires the related list's beforeOperation/afterOperation,
  // atomically with the parent — a throw anywhere rolls the whole write back.
  await context.db.post.update({
    where: { id },
    data: {
      title: 'Updated',
   create: { name: 'New Author' } }, // User hooks fire; atomic
    },
  })
  ```

- [#594](https://github.com/OpenSaasAU/stack/pull/594) [`4f0d407`](https://github.com/OpenSaasAU/stack/commit/4f0d40721feff1a3109647a81fcbe47db5970026) Thanks [@borisno2](https://github.com/borisno2)! - Add an opt-in **Node build** of the generated `.opensaas/` bundle (ADR-0011, [#579](https://github.com/OpenSaasAU/stack/issues/579)).

  Setting `output: { buildTarget: 'node' }` in `opensaas.config.ts` makes `opensaas generate` additionally compile the bundle to a plain-Node-loadable ESM form under `.opensaas/dist/` — `.js` + `.d.ts` with a `{"type":"module"}` marker — alongside the default `.ts` bundler form. The compiled entry is `.opensaas/dist/context.js`, with the Prisma client subtree at `.opensaas/dist/prisma-client/**` and the project config compiled in as a sibling, so a live module (e.g. better-auth's Prisma adapter) can be imported in a bundler-less runtime — plain Node, a Playwright e2e helper, or a build-time script — that the default `.ts` form cannot execute.

  The Node build is purely additive: with `output.buildTarget` absent (the default), generation behaves exactly as before and no `.opensaas/dist/` is emitted.

  ```typescript
  // opensaas.config.ts
  export default config({
    output: { buildTarget: 'node' },
    // ...
  })

  // then, from a plain-Node consumer (no bundler, no tsx):
  import { createAuth } from '@opensaas/stack-auth/server'
  import { config, rawOpensaasContext } from './.opensaas/dist/context.js'

  const auth = createAuth(config, rawOpensaasContext)
  await auth.api.signUpEmail({ body: { email, password, name } })
  ```

  The compile runs via the TypeScript compiler API with `rewriteRelativeImportExtensions` (turning the bundle's `.ts`-extension imports into runnable `.js` specifiers), `declaration`, `skipLibCheck`, and `noEmitOnError: false`, so it reuses the bundle's type-clean guarantee without adding a build dependency. `'node'` is the only `buildTarget` today; the field is a string-literal union so future compiled targets can be added without a breaking change.

- [#592](https://github.com/OpenSaasAU/stack/pull/592) [`e355c05`](https://github.com/OpenSaasAU/stack/commit/e355c05a0787980b997609c4571271ab5c250f36) Thanks [@borisno2](https://github.com/borisno2)! - Make the generated `.opensaas/prisma-client` subtree statically resolvable by default and add a `db.prismaGeneratorOptions` passthrough.

  The generated `generator client { ... }` block now emits `importFileExtension = "ts"` and `moduleFormat = "esm"` by default, so the prisma-client subtree uses explicit `.ts` import extensions and matches the extension style the rest of the `.opensaas` bundle already uses — the whole import graph is statically resolvable by a bundler out of the box, no post-generation surgery required.

  A new optional `db.prismaGeneratorOptions` lets you override these values when you need a different module/extension story (e.g. emitting `.js` extensions for a plain-Node consumer). Any value you supply wins; omitted keys fall back to the `ts`/`esm` defaults. The existing `previewFeatures = ["multiSchema"]` emission (when `db.schemas` is set) is preserved and coexists with the new options.

  ```typescript
  export default config({
    db: {
      provider: 'postgresql',
      prismaGeneratorOptions: {
        importFileExtension: 'js',
        moduleFormat: 'commonjs',
      },
      // ... rest of config
    },
    // ...
  })
  ```

- [#600](https://github.com/OpenSaasAU/stack/pull/600) [`a93cebb`](https://github.com/OpenSaasAU/stack/commit/a93cebb5a6ba6550d8cdbb94f010c902ad7e29f1) Thanks [@relationship({](https://github.com/relationship({)! - Gate nested `connect` by the owning relationship field's field-level access

  Nested `connect` (and the connect branch of `connectOrCreate`) is now gated by
  the owning relationship field's create/update field-level access, in addition to
  the target list's read/query access and DB-reachability check. This completes
  the Keystone-parity rule that a connect requires both read access on the target
  AND write access on the owning relationship field. `sudo` bypasses the check.

  ```typescript
  Post: list({
    fields: {
      // A non-sudo caller can only connect an author when this field's
      // update access permits it (and the target User is readable/reachable).

        ref: 'User.posts',
        access: { update: ({ session }) => session?.role === 'editor' },
      }),
    },
  })
  ```

- [#584](https://github.com/OpenSaasAU/stack/pull/584) [`b17ec45`](https://github.com/OpenSaasAU/stack/commit/b17ec45127fe55f02437892e9fd389c67373635a) Thanks [@borisno2](https://github.com/borisno2)! - Add `findFirst` to access-controlled `context.db.<list>` delegates

  `findFirst` is sugar over the existing access-filtered `findMany` (`take: 1`), so
  it introduces no new access surface: it applies the exact same query-access checks
  and access-controlled include building as `findMany`, then returns the first
  matching row or `null`. It honours the read-side silent-failure contract — an
  access-denied query yields `null` rather than throwing.

  ```ts
  // Non-unique single-row lookup
  const account = await context.db.account.findFirst({
    where: { userId: '123' },
    orderBy: { createdAt: 'desc' },
  })

  // Narrow the single result with a query fragment
  const post = await context.db.post.findFirst({
    where: { published: true },
    query: postFragment,
  })
  // post: ResultOf<typeof postFragment> | null
  ```

  The CLI type generator now emits a `findFirst` method (and `<List>FindFirstArgs`
  type) for each list in the generated `.opensaas/types.ts`, so migrated apps that
  reach for the familiar Prisma `findFirst` pattern get full type support.

- [#601](https://github.com/OpenSaasAU/stack/pull/601) [`8f98e25`](https://github.com/OpenSaasAU/stack/commit/8f98e25fbef4ec0fc3ff0cba456ff7f2f7ba2ea8) Thanks [@borisno2](https://github.com/borisno2)! - Add `beforeTransaction` / `afterTransaction` transaction-boundary hooks (list- and field-level)

  These run OUTSIDE the write's database transaction (in addition to the in-transaction `beforeOperation`/`afterOperation`), for non-transactional side effects like external API calls that must not hold a transaction open and cannot be rolled back. They fire per `(list, operation)` involved in the write (the top-level list plus each nested create/update/delete list) and form a symmetric compensation bracket: `afterTransaction` always runs when its paired `beforeTransaction` ran, receiving the outcome (`status: 'committed' | 'rolled-back'` plus `error` on rollback). On commit it gets the persisted `item` (and `originalItem` for update/delete) **only for the top-level record** — for nested lists these are `undefined`, since the per-record persisted row is not recoverable outside the transaction; use the in-transaction `afterOperation` for per-record nested compensation. On rollback it gets no `item` so it can undo what `beforeTransaction` did. `connectOrCreate` is enumerated as a best-effort create involvement (a resolve-to-connect still fires the bracket with no write), so compensators should be idempotent.

  ```typescript
  list({
    fields: { name: text() },
    hooks: {
      // Runs before the transaction opens.
      beforeTransaction: async ({ operation, inputData }) => {
        await billing.reserveSeat(inputData.seatId)
      },
      // Always runs after the transaction settles.
      afterTransaction: async (args) => {
        if (args.status === 'rolled-back') {
          // The write did not persist (args.error explains why) — compensate.
          await billing.releaseSeat(args.inputData.seatId)
        } else {
          await billing.confirmSeat(args.item.seatId)
        }
      },
    },
  })
  ```

  A throwing `beforeTransaction` aborts the write (the transaction never opens) and fires `afterTransaction` (`rolled-back`) only for lists whose `beforeTransaction` already ran. A throwing `afterTransaction` does not stop the other compensators; errors are surfaced afterward. Sudo does not affect these hooks. This is an additive, non-Keystone extension and does not change the existing `beforeOperation`/`afterOperation` semantics.

### Patch Changes

- [#603](https://github.com/OpenSaasAU/stack/pull/603) [`be9a896`](https://github.com/OpenSaasAU/stack/commit/be9a8965ad6338c279e99cfe3bf24162e63ffb92) Thanks [@borisno2](https://github.com/borisno2)! - Enforce required json fields on create: an omitted key is now rejected while any
  present value (object, array, primitive, or null) is still accepted.

- [#583](https://github.com/OpenSaasAU/stack/pull/583) [`e39d6e9`](https://github.com/OpenSaasAU/stack/commit/e39d6e9e37be2337c8cf1979053e76877f14296c) Thanks [@borisno2](https://github.com/borisno2)! - Make non-sudo writes fail loud in `filterWritableFields` (Keystone parity).

  Undeclared `data` keys on create/update now throw instead of passing through unchecked ([#564](https://github.com/OpenSaasAU/stack/issues/564)), and fields denied by field-level access now throw instead of being silently stripped ([#568](https://github.com/OpenSaasAU/stack/issues/568)). `sudo` remains the single trusted bypass; system fields and relationship foreign keys still pass through. Raw multi-column split columns (e.g. `media_url`/`media_size` from an `image()`/`file()` field) are now gated by their owning field's write access — supplying them directly under non-sudo when that field denies the write throws, instead of bypassing the field's `access.create`/`access.update`.

  Behavioural narrowing: a list-level `resolveInput` hook that adds keys to `resolvedData` which are not declared fields will now be rejected by the undeclared-key throw. No production hook does this today.

- [#605](https://github.com/OpenSaasAU/stack/pull/605) [`ca4973b`](https://github.com/OpenSaasAU/stack/commit/ca4973b504eadb123d179e8f4d16d6ec8c9f8fc1) Thanks [@borisno2](https://github.com/borisno2)! - Required json fields now reject a present `null` during validation rather than failing later as a DB NOT NULL violation. Omitted keys on update are still allowed; the Prisma column nullability is unchanged.

- [#602](https://github.com/OpenSaasAU/stack/pull/602) [`44ec937`](https://github.com/OpenSaasAU/stack/commit/44ec9375baa4dacab4e34b03cbefb27c8aec07c9) Thanks [@borisno2](https://github.com/borisno2)! - Fix update validation rejecting omitted required fields under zod 4.4 by using key-optionality (`.optional()`) instead of `z.union([schema, z.undefined()])`. Partial updates that omit a required-on-create field now validate; present values still enforce their rules.

- [#587](https://github.com/OpenSaasAU/stack/pull/587) [`ecbf834`](https://github.com/OpenSaasAU/stack/commit/ecbf834059a072c428b0739d6ebcf4c74be8c893) Thanks [@borisno2](https://github.com/borisno2)! - Fix false denial of nested `connect` (and `connectOrCreate`'s connect branch): connect now requires read/query access on the target and evaluates filter results via DB reachability (`findFirst({ where: { AND: [connection, accessFilter] } })`), so nested-relation and `AND`/`OR`/`some`/`none`/`not` filters no longer always fail.

- [#589](https://github.com/OpenSaasAU/stack/pull/589) [`481d6e0`](https://github.com/OpenSaasAU/stack/commit/481d6e00be90b1159b0b30eff015e5079c840158) Thanks [@borisno2](https://github.com/borisno2)! - Fix row-level access bypass when an explicit `include` is passed to non-sudo `findUnique`/`findMany`. The caller's `include` is now merged with (not replaced by) the access-controlled include: denied relations are dropped, each relation's access `where` is AND-combined with any caller nested `where`, and nested includes are filtered at every level. Sudo and query-fragment paths are unchanged. When no access-controlled include is computed (inside a `resolveOutput`/virtual-field context, at max include depth, or for a list with no relationships), the caller's `include` is passed through unchanged rather than dropped — avoiding fail-closed data loss.

- [#586](https://github.com/OpenSaasAU/stack/pull/586) [`4622b5f`](https://github.com/OpenSaasAU/stack/commit/4622b5fa8fc731e2c8995011f1be0cfe341578da) Thanks [@borisno2](https://github.com/borisno2)! - Enforce unique-`where` for `context.db.<list>.findUnique` — a non-unique `where` now throws a clear error instead of silently returning a nondeterministic row. Use `findFirst` for non-unique single-row lookups.

## 0.24.0

### Minor Changes

- [#552](https://github.com/OpenSaasAU/stack/pull/552) [`66496b4`](https://github.com/OpenSaasAU/stack/commit/66496b487bae61f3cdea26fcfcaf605caaaa5520) Thanks [@borisno2](https://github.com/borisno2)! - Add list-level `ui.listView` config (mirroring Keystone) for default columns and sort

  Lists now support a `ui.listView` block in `opensaas.config.ts` that sets the
  admin list table's default column selection/order and default sort. Naming
  mirrors Keystone's `ui.listView` so migrators can map defaults directly.

  ```typescript
  lists: {
    Post: list({
      fields: {
        title: text(),
        status: text(),
        createdAt: timestamp(),
      },
      ui: {
        listView: {
          // Column selection AND order
          initialColumns: ['title', 'status'],
          // Default sort
          initialSort: { field: 'createdAt', direction: 'desc' },
        },
      },
    }),
  }
  ```

  When `ui.listView` is absent, behaviour is unchanged: the table shows all
  non-system fields and applies no default sort.

## 0.23.0

### Patch Changes

- [#535](https://github.com/OpenSaasAU/stack/pull/535) [`da4ba52`](https://github.com/OpenSaasAU/stack/commit/da4ba529161e2c8702e4c62ae1594e300f32cbb1) Thanks [@borisno2](https://github.com/borisno2)! - context.db findUnique/findMany now warn (once per list+op) when passed an ignored `select` — narrow reads via `include` or a fragment `query`.

## 0.22.0

### Minor Changes

- [#497](https://github.com/OpenSaasAU/stack/pull/497) [`be4181a`](https://github.com/OpenSaasAU/stack/commit/be4181ada3f2d6386052df4d4869ad150d360f89) Thanks [@{](https://github.com/{)! - Derive the auth plugin's Auth lists from the better-auth config

  `authPlugin` now mirrors the better-auth config a developer writes instead of hardcoding the keys `User`/`Session`/`Account`/`Verification`. Per-model `modelName` becomes the OpenSaaS list key (and a table `@@map`), and the `fields` column map becomes per-field `@map`s. The plugin only ever adds/extends its own derived keys, so an app's separate domain `User` is never overwritten. The runtime `getUser`/`getCurrentUser` helpers now resolve the user list key from the configured user model instead of a hardcoded `'user'`.

  Default behaviour (no overrides) is unchanged: the lists are still keyed `User`/`Session`/`Account`/`Verification` with the original field shapes and no `@@map`.

  ```typescript
  // Adopt existing better-auth tables without a destructive migration
  authPlugin({
   modelName: 'AuthUser', fields: { name: 'full_name' } },
    session: { modelName: 'AuthSession', fields: { userId: 'user_id' } },
    account: { modelName: 'AuthAccount' },
    verification: { modelName: 'AuthVerification' },
  })
  // -> lists keyed AuthUser/AuthSession/AuthAccount/AuthVerification
  //    with @@map + column @map matching the live tables
  ```

  Lists also gain a model-level `db.map` option, which emits a `@@map("...")` on the generated Prisma model so a list key can differ from its physical table name.

- [#498](https://github.com/OpenSaasAU/stack/pull/498) [`dc51f23`](https://github.com/OpenSaasAU/stack/commit/dc51f237323ee53a705c4b9831dd8db85efd9bc1) Thanks [@borisno2](https://github.com/borisno2)! - Add an `output` config block so `opensaas generate` can relocate the generated Prisma schema and `.opensaas` bundle (e.g. to coexist with an existing Keystone `prisma/` during migration)

  Set `output.prismaSchema` and/or `output.opensaasDir` in `opensaas.config.ts` to move where the generator writes. Defaults are unchanged (`prisma/schema.prisma`, `.opensaas/`) when the block is omitted. The generated files' cross-references follow the configured locations: `context.ts`/`prisma-extensions.ts` import `opensaas.config` from the resolved bundle, the Prisma client `generator { output }` points back at the relocated bundle, and the top-level `prisma.config.ts` references the configured schema directory so `prisma` CLI commands keep working.

  The pre-existing top-level `opensaasPath` option is preserved: the effective `.opensaas` bundle directory resolves as `output.opensaasDir` > `opensaasPath` > the default `.opensaas`. Setting `opensaasPath` alone still relocates the bundle through the CLI exactly as before; `output.opensaasDir` overrides it when both are set.

  ```typescript
  export default config({
    output: {
      prismaSchema: 'prisma-opensaas/schema.prisma',
      opensaasDir: 'generated/opensaas',
    },
    db: {/* ... */},
    lists: {/* ... */},
  })
  ```

- [#511](https://github.com/OpenSaasAU/stack/pull/511) [`696f5c0`](https://github.com/OpenSaasAU/stack/commit/696f5c08c37d4a18107e48cb6b360c9492c7425c) Thanks [@borisno2](https://github.com/borisno2)! - Add non-destructive multi-column mode to `image()` / `file()` for adopting an existing Keystone database without dropping columns (ADR-0006).

  Keystone stores an image across seven per-part columns (`_url`, `_width`, `_height`, `_filesize`, `_contentType`, `_contentDisposition`, `_pathname`) and a file across three (`_filename`, `_filesize`, `_url`). By default `image()`/`file()` still back a single `Json?` column (greenfield unchanged). Set `db.columns: 'keystone'` to map the field onto the existing per-part columns in place — assembled into an `ImageMetadata`/`FileMetadata` on read and split back on write — so a migrating project reaches a clean schema diff with no data migration and no re-upload of existing assets.

  ```typescript
  import { image, file } from '@opensaas/stack-storage/fields'

  fields: {
    // Maps onto image_url, image_width, … image_pathname in place.
    avatar: image({ storage: 'images', db: { columns: 'keystone' } }),

    // Per-part @map names are configurable for non-default column names.
    cover: image({
      storage: 'images',
      db: { columns: { mode: 'keystone', map: { url: 'cover_link' } } },
    }),

    resume: file({ storage: 'documents', db: { columns: 'keystone' } }),
  }
  ```

  No-re-upload guarantee (both modes): an already-shaped metadata value — or, in multi-column mode, populated columns — is authoritative and never triggers a storage upload; only a `File`-like input uploads.

  Adds a multi-column field-emission contract (`getPrismaColumns`) plus `getColumnNames`/`assembleColumns`/`splitColumns` to the field-authoring surface so any field can map onto several physical columns. The generator emits one `@map`-ped Prisma line per column; reads assemble the logical value from the raw columns and strip them from the result; writes split the logical value back across the columns.

- [#499](https://github.com/OpenSaasAU/stack/pull/499) [`f9e0505`](https://github.com/OpenSaasAU/stack/commit/f9e05053c75c76781751d5d9e5d1ed5cd9be635f) Thanks [@borisno2](https://github.com/borisno2)! - Add opt-in `db.keystoneCompat` mode for Keystone-compatible empty-string text defaults

  When migrating from Keystone 6, every non-null text column carries an implicit empty-string default. Set `db: { keystoneCompat: true }` to mirror that: any non-null `text()` column without an explicit `defaultValue` now generates `String @default("")`, so a migrating schema reaches parity without hand-setting `defaultValue: ''` on dozens of columns.

  The mode is off by default (greenfield schemas stay clean) and never affects nullable text, fields with an explicit `defaultValue`, or any non-text field — an explicit `text({ defaultValue: 'x' })` always wins.

  ```typescript
  export default config({
    db: {
      provider: 'postgresql',
      keystoneCompat: true, // non-null text without a default → @default("")
      prismaClientConstructor: (PrismaClient) => {
        // ... adapter setup
      },
    },
    lists: {
      Account: list({
        fields: {
          // required text → String @default("")
          name: text({ validation: { isRequired: true } }),
          // explicit default still wins → String @default("PLEASE_UPDATE")
          status: text({ validation: { isRequired: true }, defaultValue: 'PLEASE_UPDATE' }),
          // nullable text is untouched → String?
          bio: text(),
        },
      }),
    },
  })
  ```

  See ADR-0004 for the full Keystone-compatible generator defaults.

- [#501](https://github.com/OpenSaasAU/stack/pull/501) [`e30f6a1`](https://github.com/OpenSaasAU/stack/commit/e30f6a1ef69dc65ae68b37539fa74c3f97823cfd) Thanks [@borisno2](https://github.com/borisno2)! - Auto-timestamps are now OFF by default; opt in with `db.timestamps`

  The generator no longer appends `createdAt`/`updatedAt` to every model. This matches
  Keystone 6 (which never adds them automatically) and keeps Keystone → stack migrations
  non-destructive. A list opts in either by declaring the fields itself or by enabling the
  new `db.timestamps` flag. See ADR-0004.

  Note: this changes a long-standing default. Existing apps that relied on auto-injected
  timestamps should set `db: { timestamps: true }` to keep them.

  Enable globally:

  ```typescript
  export default config({
    db: {
      provider: 'postgresql',
      timestamps: true, // re-enable auto createdAt/updatedAt for all lists
      // ...
    },
    lists: {/* ... */},
  })
  ```

  Override per list (takes precedence over the global setting):

  ```typescript
  lists: {
    // Opt this one list out even though timestamps are on globally
    Production: list({
      fields: { name: text() },
      db: { timestamps: false },
    }),
    // Opt this one list in even though the global default is off
    Audited: list({
      fields: { name: text() },
      db: { timestamps: true },
    }),
  }
  ```

  When timestamps are enabled and a list already declares its own `createdAt`/`updatedAt`
  field, the auto column is skipped for the declared field(s) so Prisma never sees a
  duplicate (`P1012`):

  ```typescript
  lists: {
    Post: list({
      fields: {
        title: text(),
        createdAt: timestamp(), // kept as declared; no duplicate auto column
      },
    }),
  }
  ```

  The decision is exposed as a pure, testable predicate `resolveListTimestamps(listConfig, dbConfig)`
  from `@opensaas/stack-cli`, and `DatabaseConfig` is now re-exported from `@opensaas/stack-core`.

- [#503](https://github.com/OpenSaasAU/stack/pull/503) [`f471e3c`](https://github.com/OpenSaasAU/stack/commit/f471e3c95eee2254ac9fde04adc8c5693240e293) Thanks [@borisno2](https://github.com/borisno2)! - Add `select()` db options for Keystone schema parity: `db.isNullable` and `db.enumName`.

  `db.isNullable: true` forces the nullable `?` on the generated column even when a
  `defaultValue` is present. The default behaviour is unchanged — a select with a
  `defaultValue` still generates NOT NULL unless you opt in explicitly:

  ```typescript
  // Optional select with a default, kept nullable for data containing NULLs
  status: select({
    options: [
      { label: 'Draft', value: 'draft' },
      { label: 'Published', value: 'published' },
    ],
    defaultValue: 'draft',
    db: { isNullable: true },
  })
  // Generates: status String? @default("draft")

  // Enum-backed equivalent
  status: select({
    options: [{ label: 'Open', value: 'open' }],
    defaultValue: 'open',
    db: { type: 'enum', isNullable: true },
  })
  // Generates: status <Enum>? @default(open)
  ```

  `db.enumName` overrides the derived `<List><Field>` name of the generated Prisma
  enum for native-enum selects, renaming both the `enum` block and every reference
  to it in the owning model — useful for matching a live DB enum (e.g. Keystone's
  `…Type` suffix):

  ```typescript
  status: select({
    options: [
      { label: 'Open', value: 'open' },
      { label: 'Closed', value: 'closed' },
    ],
    db: { type: 'enum', enumName: 'AccountNoteStatusType' },
  })
  // Generates: enum AccountNoteStatusType { ... } and the column references it
  ```

- [#493](https://github.com/OpenSaasAU/stack/pull/493) [`acb6100`](https://github.com/OpenSaasAU/stack/commit/acb6100a078aca29e94a82ebe607d2d4f8683af2) Thanks [@borisno2](https://github.com/borisno2)! - Honour `defaultValue` for `text()`, `integer()`, and `json()` fields in the generated Prisma schema

  These three field builders previously dropped `defaultValue` and emitted no `@default(...)`. They now serialise the configured default into a Prisma `@default(...)` literal via a new shared, pure `formatPrismaDefault` module, matching Keystone 6 conventions. The nullable `?` modifier is preserved independently of the default, and fields without a `defaultValue` still emit no `@default(...)`.

  ```typescript
  fields: {
    // Int @default(3550)
    quota: integer({ defaultValue: 3550 }),
    // String @default("PLEASE_UPDATE")
    status: text({ defaultValue: 'PLEASE_UPDATE' }),
    // Json? @default("[1,2,3,4,5]") — Keystone's space-free JSON literal
    limits: json({ defaultValue: [1, 2, 3, 4, 5] }),
    // Json? @default("[]")
    tags: json({ defaultValue: [] }),
  }
  ```

  See ADR-0004 for the Keystone-compatibility rationale.

- [#502](https://github.com/OpenSaasAU/stack/pull/502) [`593390c`](https://github.com/OpenSaasAU/stack/commit/593390c57d9844ca7ada8f45b340c849f1d8d647) Thanks [@{](https://github.com/{)! - Add `authPlugin` schema placement so Auth lists can adopt an existing non-`public` better-auth layout (clean-diff adoption)

  The auth lists can now be placed in a non-`public` Postgres schema (e.g. `auth`) so they diff CLEAN against a separate-schema better-auth installation. A plugin-level `schema` option applies `@@schema(...)` to all generated Auth lists, with a per-list override.

  ```typescript
  authPlugin({
    schema: 'auth', // all Auth lists get @@schema("auth")
   modelName: 'AuthUser' },
    session: { modelName: 'AuthSession' },
    account: { modelName: 'AuthAccount' },
    // per-model override: relocate one list to a different schema
    verification: { modelName: 'AuthVerification', schema: 'auth_internal' },
  })
  ```

  The plugin's `beforeGenerate` hook wires the datasource `schemas` array (always including `public`) and defaults any list without an explicit `db.schema` to `public`, producing a valid multi-schema Prisma schema. With no `schema` option the output is unchanged (greenfield default stays in `public`, no `@@schema`).

  Core support added for this (mirroring the `db.map` → `@@map` work):
  - List-level `db.schema` → the Prisma generator emits `@@schema("...")` on the model.
  - Database-level `db.schemas` → the generator emits the datasource `schemas = [...]` array and enables the `multiSchema` preview feature.

  ```typescript
  // Core/generator building blocks
  db: { provider: 'postgresql', schemas: ['public', 'auth'] }
  AuthUser: list({ fields: { ... }, db: { map: 'AuthUser', schema: 'auth' } })
  // Generates: model AuthUser { ... @@map("AuthUser") @@schema("auth") }
  ```

### Patch Changes

- [#500](https://github.com/OpenSaasAU/stack/pull/500) [`309c666`](https://github.com/OpenSaasAU/stack/commit/309c666388b71e2bfbe16b7da3ee0f923b3bf716) Thanks [@borisno2](https://github.com/borisno2)! - Re-export the fragment query API (`defineFragment`, `runQuery`, `runQueryOne`, and the `ResultOf`, `RelationSelector`, `QueryArgs` types) from the package root so the documented `import { defineFragment, runQuery, runQueryOne, type ResultOf } from '@opensaas/stack-core'` resolves.

- [#511](https://github.com/OpenSaasAU/stack/pull/511) [`696f5c0`](https://github.com/OpenSaasAU/stack/commit/696f5c08c37d4a18107e48cb6b360c9492c7425c) Thanks [@borisno2](https://github.com/borisno2)! - Fix field-level write-access bypass for multi-column `image()`/`file()` fields. The per-part column split now respects the field's own `create`/`update` access (denied fields write none of their columns), matching single-column behaviour.

  Note the known lossy multi-column round-trip when assembling legacy Keystone columns: `originalFilename` collapses to `filename`, `uploadedAt` is `''`, and a NULL `contentType` reads back as `application/octet-stream`.

- [#518](https://github.com/OpenSaasAU/stack/pull/518) [`d152203`](https://github.com/OpenSaasAU/stack/commit/d1522035e21b6ad7ad1b89b05264c54c13dadcf1) Thanks [@borisno2](https://github.com/borisno2)! - Remove leftover debug console.log statements from runtime code (password field resolveInput and MCP tool call handler)

## 0.21.0

### Minor Changes

- [#415](https://github.com/OpenSaasAU/stack/pull/415) [`8980ff3`](https://github.com/OpenSaasAU/stack/commit/8980ff36ffb0879d8f4409740493dd940572cc9d) Thanks [@borisno2](https://github.com/borisno2)! - Curate the `@opensaas/stack-core` public surface into clearly-scoped entry points

  The root entry point now exposes only the everyday consumer surface — `config`,
  `list`, `getContext`, the naming helpers (`getDbKey`, `getUrlKey`,
  `getListKeyFromUrl`), `ValidationError`, and the config/access types you annotate
  with. Plugin and field authoring contracts move to a new `/extend` path, and the
  plumbing shared with sibling packages and generated code moves to `/internal`.

  ```typescript
  // Everyday usage (unchanged)
  import { config, list, getContext } from '@opensaas/stack-core'

  // Authoring a plugin or a third-party field package
  import type { Plugin, BaseFieldConfig, TypeInfo } from '@opensaas/stack-core/extend'
  ```

  `@opensaas/stack-core/internal` carries no semver guarantees; application code
  should never import from it. `Session` stays on the root entry point because it is
  the module-augmentation target.

  Removed from the public surface (zero callers): the nine `*HookArgs` types and the
  callerless typed-query runtime types. The other `@opensaas/*` packages and the CLI
  generator are updated to import from the new paths.

- [#416](https://github.com/OpenSaasAU/stack/pull/416) [`841a836`](https://github.com/OpenSaasAU/stack/commit/841a836494e2647f390ae19a8c4121d38ebd2fa4) Thanks [@borisno2](https://github.com/borisno2)! - Move field-config types to `@opensaas/stack-core/fields`, beside their builders

  The concrete field-config types (`TextField`, `IntegerField`, `CheckboxField`,
  `TimestampField`, `PasswordField`, `SelectField`, `RelationshipField`,
  `JsonField`, `VirtualField`, plus `DecimalField`, `CalendarDayField`, and
  `PrismaRelationResult`) now live on the `/fields` entry point alongside the
  builders that produce them, instead of the root barrel. One concept, one import
  path:

  ```typescript
  import { text, decimal } from '@opensaas/stack-core/fields'
  import type { TextField, DecimalField } from '@opensaas/stack-core/fields'
  ```

  `DecimalField` and `CalendarDayField` were previously defined but exported from
  nowhere — they are now public, and the CLI's lists generator maps `decimal`/
  `calendarDay` fields to their precise types instead of the generic
  `BaseFieldConfig` fallback. The umbrella `FieldConfig` stays on the root entry
  point and `BaseFieldConfig` stays on `/extend`.

### Patch Changes

- [#441](https://github.com/OpenSaasAU/stack/pull/441) [`bc20bf4`](https://github.com/OpenSaasAU/stack/commit/bc20bf447cf724bd0ee153ea9a69d54cc26a6bb2) Thanks [@borisno2](https://github.com/borisno2)! - Validate field self-containment at config load instead of failing deep in generation

  Core now exports `validateFieldConfig(field, fieldKey, listKey?)` and `validateConfigFields(config)` (plus the `FieldConfigValidationError` type). They check each field implements its generation contract — `getPrismaType`, `getTypeScriptType`, and `getZodSchema` (or `getPrismaRelation` for relationships; virtual fields skip `getPrismaType`) — and return structured per-field errors. `opensaas generate` runs this first and fails fast with a clear message naming the list, field, and missing method, rather than throwing an opaque stack trace mid-generation.

- [#428](https://github.com/OpenSaasAU/stack/pull/428) [`50371ea`](https://github.com/OpenSaasAU/stack/commit/50371ea3dd134f6b3718f347fed2c0d3b7dc63ce) Thanks [@borisno2](https://github.com/borisno2)! - Fix outdated SQLite adapter guidance to match the installed `@prisma/adapter-better-sqlite3` API (`PrismaBetterSqlite3` constructed with `{ url }`), so copied examples actually run. Updates the CLI "missing adapter" error message and the migration config it generates, plus the `prismaClientConstructor` JSDoc example.

- [#440](https://github.com/OpenSaasAU/stack/pull/440) [`70b4f53`](https://github.com/OpenSaasAU/stack/commit/70b4f538d380bbf546af50a985d29b48a71d3b4d) Thanks [@borisno2](https://github.com/borisno2)! - Refactor nested-operation dispatch into a handler registry (internal, no behaviour change)

- [#397](https://github.com/OpenSaasAU/stack/pull/397) [`8e394ab`](https://github.com/OpenSaasAU/stack/commit/8e394abe9df2da53ba23b93836853516bb4e25d5) Thanks [@borisno2](https://github.com/borisno2)! - Move relationship Prisma schema generation into the relationship field builder

  The relationship field now exposes a `getPrismaRelation()` method that returns its complete Prisma schema contribution (FK line, relation line, synthetic back-relation). The Prisma generator delegates to this method instead of special-casing relationships, keeping it a neutral coordinator. Generated schemas are unchanged.

- [#455](https://github.com/OpenSaasAU/stack/pull/455) [`d3fdf2a`](https://github.com/OpenSaasAU/stack/commit/d3fdf2a2e5374302bc7fe1fe814cb0f567a349df) Thanks [@borisno2](https://github.com/borisno2)! - Exclude `**/dist/**` from Vitest test discovery and gate coverage on `src/access`, `src/context`, and `src/validation` via per-file thresholds.

- [#403](https://github.com/OpenSaasAU/stack/pull/403) [`0f9c644`](https://github.com/OpenSaasAU/stack/commit/0f9c644a115ad747e338e6138b4762b4a48a9144) Thanks [@borisno2](https://github.com/borisno2)! - Split the access engine into named two-phase-read modules: Access Filter (pre-query), Field Visibility (post-query), and a shared field-access evaluator. No behaviour or public API change.

- [#411](https://github.com/OpenSaasAU/stack/pull/411) [`96258b0`](https://github.com/OpenSaasAU/stack/commit/96258b00bb762d9e38cfb83eacae65ce670b161f) Thanks [@borisno2](https://github.com/borisno2)! - Deduplicate field-level hook execution helpers by promoting them to `hooks/index.ts`, and remove a stray `console.log` that ran on every create/update.

- [#439](https://github.com/OpenSaasAU/stack/pull/439) [`898e477`](https://github.com/OpenSaasAU/stack/commit/898e47747abc02e457a54e2a78939450d16da5fb) Thanks [@borisno2](https://github.com/borisno2)! - Internal refactor: extract the write transform+validate span into a single Hook Pipeline that the Write Pipeline delegates to. No behaviour change.

- [#438](https://github.com/OpenSaasAU/stack/pull/438) [`29966b2`](https://github.com/OpenSaasAU/stack/commit/29966b23597199bcf4233298b1d0de6401b91acd) Thanks [@borisno2](https://github.com/borisno2)! - Refactor the write path into a single Write Pipeline. The canonical secured write sequence (hooks, validation, access, writable-field filtering, nested operations, persistence, after-hooks, Field Visibility) now lives in one module; create/update/delete are thin adapters over it parameterised by a per-operation strategy. Internal refactor only — no public API or behaviour change.

## 0.20.1

## 0.20.0

### Minor Changes

- [#359](https://github.com/OpenSaasAU/stack/pull/359) [`28be231`](https://github.com/OpenSaasAU/stack/commit/28be23183bc7a9a072f86b3b7286c9c2109fdb11) Thanks [@authorFragment,](https://github.com/authorFragment,)! - Add fragment-based, type-safe query utilities and integrate them into `context.db` operations

  OpenSaaS Stack now ships `defineFragment`, `ResultOf`, and `RelationSelector` — composable query helpers that give you the same benefits as Keystone's GraphQL fragments (reuse, type inference, nesting) without a GraphQL runtime.

  **Define reusable fragments:**

  ```ts
  import type { User, Post } from '.prisma/client'
  import { defineFragment, type ResultOf } from '@opensaas/stack-core'

  const authorFragment = defineFragment<User>()({ id: true, name: true } as const)

  const postFragment = defineFragment<Post>()({
    id: true,
    title: true,
    // nested relationship
  } as const)

  // Types are inferred — no codegen step required
  type PostData = ResultOf<typeof postFragment>
  // → { id: string; title: string; author: { id: string; name: string } | null }
  ```

  **Pass fragments directly to `context.db` operations (primary API):**

  ```ts
  // List — typed to ResultOf<typeof postFragment>[]
  const posts = await context.db.post.findMany({
    query: postFragment,
    where: { published: true },
    orderBy: { publishedAt: 'desc' },
    take: 10,
  })

  // Single record — typed to ResultOf<typeof postFragment> | null
  const post = await context.db.post.findUnique({
    where: { id: postId },
    query: postFragment,
  })
  if (!post) return notFound()
  ```

  **Nested relationship filtering with `RelationSelector`:**

  ```ts
  const commentFragment = defineFragment<Comment>()({ id: true, body: true } as const)

  const postWithComments = defineFragment<Post>()({
    id: true,
    title: true,
    comments: {
      query: commentFragment,
      where: { approved: true },
      orderBy: { createdAt: 'desc' },
      take: 5,
    },
  } as const)

  const posts = await context.db.post.findMany({ query: postWithComments })
  ```

  **Standalone helpers also available** for use in hooks and utilities:

  ```ts
  import { runQuery, runQueryOne } from '@opensaas/stack-core'

  const posts = await runQuery(context, 'Post', postFragment, { where: { published: true } })
  const post = await runQueryOne(context, 'Post', postFragment, { id: postId })
  ```

  Fragments compose freely and can be nested to any depth. Access control is always enforced — the `query` parameter only controls the include structure and field shape, not security. `orderBy` is now also supported in `context.db.<list>.findMany()`.

  See `specs/keystone-migration.md` for a full migration guide from Keystone's `context.graphql.run`.

## 0.19.1

## 0.19.0

### Minor Changes

- [#353](https://github.com/OpenSaasAU/stack/pull/353) [`28f2834`](https://github.com/OpenSaasAU/stack/commit/28f2834b199b93200c74cefb1594ba3704f0a839) Thanks [@borisno2](https://github.com/borisno2)! - Add `db.isNullable` and `db.nativeType` support to all field types

  All field types now support two new `db` configuration options that were previously only available in Keystone 6:

  ### `db.isNullable`

  Controls DB-level nullability independently of `validation.isRequired`. This allows you to:
  - Make a field non-nullable at the DB level without making it API-required
  - Explicitly mark a field as nullable regardless of other settings

  ```typescript
  fields: {
    // DB non-nullable, but API optional (relies on a default value or hook)
    phoneNumber: text({
      db: { isNullable: false }
      // Generates: phoneNumber String (non-nullable)
    }),

    // DB nullable, explicitly set
    lastMessagePreview: text({
      db: { isNullable: true }
      // Generates: lastMessagePreview String? (nullable)
    }),

    // DB non-nullable without API validation (field must always be set via hooks or defaults)
    internalCode: integer({
      db: { isNullable: false }
      // Generates: internalCode Int (non-nullable)
    })
  }
  ```

  ### `db.nativeType`

  Overrides the native database column type. Generates a `@db.<nativeType>` attribute in the Prisma schema. Available types depend on your database provider.

  ```typescript
  fields: {
    // PostgreSQL: use TEXT instead of VARCHAR for long content
    medical: text({
      db: { isNullable: true, nativeType: 'Text' }
      // Generates: medical String? @db.Text
    }),

    // PostgreSQL: use SMALLINT for small numbers
    score: integer({
      db: { nativeType: 'SmallInt' }
      // Generates: score Int? @db.SmallInt
    }),

    // PostgreSQL: use TIMESTAMPTZ for timezone-aware timestamps
    scheduledAt: timestamp({
      db: { nativeType: 'Timestamptz' }
      // Generates: scheduledAt DateTime? @db.Timestamptz
    })
  }
  ```

  Both options are supported on `text`, `integer`, `password`, `json`, `timestamp`, `checkbox` (isNullable only), `decimal`, and `calendarDay` fields.

- [#348](https://github.com/OpenSaasAU/stack/pull/348) [`5410cb6`](https://github.com/OpenSaasAU/stack/commit/5410cb604198e087762e39c8aec87fe3736d8c01) Thanks [@borisno2](https://github.com/borisno2)! - Add `db.type: 'enum'` support to the `select` field for native database enum storage

  The `select` field now supports `db.type: 'enum'` to store values as a native Prisma enum type rather than a plain string. This generates an `enum` block in the Prisma schema and uses the enum type in the model, matching Keystone 6's enum select behaviour.

  ```typescript
  import { select } from '@opensaas/stack-core/fields'

  lists: {
    Post: list({
      fields: {
        status: select({
          options: [
            { label: 'Draft', value: 'draft' },
            { label: 'Published', value: 'published' },
            { label: 'Archived', value: 'archived' },
          ],
          db: { type: 'enum' },   // generates a Prisma enum
          defaultValue: 'draft',
        }),
      },
    }),
  }
  ```

  This generates the following Prisma schema:

  ```prisma
  enum PostStatus {
    draft
    published
    archived
  }

  model Post {
    id        String     @id @default(cuid())
    status    PostStatus @default(draft)
    createdAt DateTime   @default(now())
    updatedAt DateTime   @default(now()) @updatedAt
  }
  ```

  **Notes:**
  - The enum name is derived from `<ListName><FieldName>` in PascalCase (e.g. `PostStatus`, `UserRole`)
  - Default values use unquoted Prisma enum syntax (`@default(draft)` not `@default("draft")`)
  - Enum option values must be valid Prisma identifiers: start with a letter, contain only letters, digits, and underscores (e.g. `in_progress` is valid, `in-progress` is not)
  - The TypeScript union type (`'draft' | 'published'`) is generated identically to a string select field
  - Omitting `db.type` or setting `db.type: 'string'` (the default) preserves the existing `String` column behaviour

### Patch Changes

- [#352](https://github.com/OpenSaasAU/stack/pull/352) [`bd41b1e`](https://github.com/OpenSaasAU/stack/commit/bd41b1e75b78c2e9748422352e6a500ed26df4e9) Thanks [@borisno2](https://github.com/borisno2)! - Fix singleton lists to use `Int @id @default(1)` matching Keystone 6 behaviour

  Singleton lists now generate `Int @id @default(1)` in the Prisma schema instead of
  `String @id @default(cuid())`. This matches Keystone 6's behaviour where singleton
  records always use integer primary key `1`, making migration from Keystone 6 straightforward
  without data loss.

  **Migration guide for existing singleton lists:**

  If you have an existing database with singleton models that use `String @id`, you will need
  to run an SQL migration to convert the id column from text to integer:

  ```sql
  -- Example for PostgreSQL (adjust table name as needed)
  ALTER TABLE "EmailSettings" ALTER COLUMN id TYPE INTEGER USING id::integer;
  UPDATE "EmailSettings" SET id = 1;
  ```

  For SQLite (which does not support ALTER COLUMN):

  ```sql
  -- Recreate the table with Int id
  CREATE TABLE "EmailSettings_new" (id INTEGER PRIMARY KEY DEFAULT 1, ...);
  INSERT INTO "EmailSettings_new" SELECT 1, ... FROM "EmailSettings";
  DROP TABLE "EmailSettings";
  ALTER TABLE "EmailSettings_new" RENAME TO "EmailSettings";
  ```

  New projects and fresh databases will work automatically without any migration steps.
  Fixes #350.

## 0.18.2

### Patch Changes

- [#329](https://github.com/OpenSaasAU/stack/pull/329) [`0b0f322`](https://github.com/OpenSaasAU/stack/commit/0b0f3223e3703014164d49c8f3b455752a6468c1) Thanks [@borisno2](https://github.com/borisno2)! - Fix infinite loop when virtual field resolveOutput hooks make database queries

  When a virtual field's resolveOutput hook called context.db methods, it could cause an infinite loop if the query included relationships back to the original entity. This is now prevented by tracking resolveOutput hook execution depth and skipping auto-inclusion of relationships when inside a hook.

## 0.18.1

### Patch Changes

- [#327](https://github.com/OpenSaasAU/stack/pull/327) [`3f59454`](https://github.com/OpenSaasAU/stack/commit/3f59454e03976f7ff4f401c661624d1934910a17) Thanks [@borisno2](https://github.com/borisno2)! - Fix async resolveOutput hooks not being awaited in filterReadableFields

  The `resolveOutput` hooks for fields (especially virtual fields) were being called but not awaited, causing Promise objects to appear in output instead of resolved values. This fix properly awaits async `resolveOutput` hooks using `Promise.resolve()` wrapper for backwards compatibility with sync hooks.

## 0.18.0

## 0.17.0

### Minor Changes

- [#315](https://github.com/OpenSaasAU/stack/pull/315) [`538bc20`](https://github.com/OpenSaasAU/stack/commit/538bc20698b7d0f3c6600741f4553306008dec64) Thanks [@borisno2](https://github.com/borisno2)! - Add `createMany` and `updateMany` batch operations to `context.db`

  You can now use `createMany` to create multiple items at once:

  ```typescript
  await context.db.billItem.createMany({
    data: [
      { billId: '1', name: 'Item 1', quantity: 2, amount: 100 },
      { billId: '1', name: 'Item 2', quantity: 1, amount: 50 },
      { billId: '1', name: 'Item 3', quantity: 3, amount: 75 },
    ],
  })
  ```

  And `updateMany` to update multiple items based on a filter:

  ```typescript
  await context.db.bill.updateMany({
    where: { id: { in: ['1', '2', '3'] } },
    data: { status: 'PAID' },
  })
  ```

  Both methods run individual operations in a loop to ensure all hooks and access control rules are properly executed for each item, maintaining data integrity and security.

## 0.16.0

### Minor Changes

- [#311](https://github.com/OpenSaasAU/stack/pull/311) [`85b067b`](https://github.com/OpenSaasAU/stack/commit/85b067b2d10bddaffccf519025aeae2dbc00fa85) Thanks [@borisno2](https://github.com/borisno2)! - Add customizable join table naming for many-to-many relationships

  **New Features:**
  1. **Global Keystone Naming:** Set `joinTableNaming: 'keystone'` for automatic KeystoneJS-compatible naming across all M2M relationships
  2. **Per-Field Relation Names:** Use `db.relationName` on individual relationship fields for fine-grained control
  3. **Hybrid Support:** Combine both options - per-field names override global setting

  **Use Cases:**
  - **KeystoneJS Migration:** Preserve existing join table names to prevent data loss
  - **Custom Naming:** Specify exact relation names for specific relationships
  - **Mixed Projects:** Use Keystone naming for migrations while customizing specific tables

  **Configuration Options:**

  **Option 1: Global Keystone Naming**

  ```typescript
  export default config({
    db: {
      provider: 'postgresql',
      joinTableNaming: 'keystone', // Auto-apply to all M2M relationships
    },
    lists: {
      Lesson: {
        fields: {
          teachers: relationship({ ref: 'Teacher.lessons', many: true }),
          // → Creates implicit join table _Lesson_teachers
        },
      },
    },
  })
  ```

  **Option 2: Per-Field Relation Name**

  ```typescript
  lists: {
    Lesson: {
      fields: {
        teachers: relationship({
          ref: 'Teacher.lessons',
          many: true,
          db: { relationName: 'Lesson_teachers' }, // Only set on ONE side
        }),
      },
    },
    Teacher: {
      fields: {
        lessons: relationship({ ref: 'Lesson.teachers', many: true }),
        // Automatically uses same relationName from other side
      },
    },
  }
  ```

  **Option 3: Hybrid (per-field overrides global)**

  ```typescript
  export default config({
    db: {
      joinTableNaming: 'keystone', // Default for most relationships
    },
    lists: {
      Lesson: {
        fields: {
          students: relationship({ ref: 'Student.lessons', many: true }),
          // → Uses global Keystone naming: _Lesson_students
          teachers: relationship({
            ref: 'Teacher.lessons',
            many: true,
            db: { relationName: 'CustomTeachers' }, // Override for this one
          }),
          // → Uses custom name: _CustomTeachers
        },
      },
    },
  })
  ```

  **How It Works:**

  Prisma automatically creates implicit join tables when you use `@relation("name")` on both sides of a many-to-many relationship. The join table is named `_name`. No explicit join table models are generated - Prisma handles this automatically.

  **Migration Guide:**
  1. Identify all M2M relationships in your Keystone schema
  2. Choose strategy:
     - Full migration: Use `joinTableNaming: 'keystone'`
     - Selective: Use per-field `db.relationName`
  3. Run `pnpm generate`
  4. Verify relation names match (check for `@relation("name")`)
  5. Use `prisma db push` to sync

  **Validation:**
  - Both sides of bidirectional M2M must use matching `relationName` if both specify it
  - Only need to set on one side - automatically propagates to other side
  - Per-field takes precedence over global setting

## 0.15.0

### Minor Changes

- [#310](https://github.com/OpenSaasAU/stack/pull/310) [`19f04b1`](https://github.com/OpenSaasAU/stack/commit/19f04b1c5e0b172257936c366bd28d56aa825a24) Thanks [@relationship({](https://github.com/relationship({), [@relationship({](https://github.com/relationship({), [@relationship({](https://github.com/relationship({), [@relationship({](https://github.com/relationship({)! - Add automatic foreign key indexing for relationship fields (matching Keystone behavior)

  Relationship fields now automatically generate `@@index` directives on their foreign key fields by default. This matches Keystone's behavior and prevents performance regression when migrating from Keystone.

  **Default behavior (indexed):**

  ```typescript
   ref: 'User.posts' })
  // Generates: @@index([authorId])
  ```

  **Explicit control:**

  ```typescript
  // Force indexing
   ref: 'User.posts', isIndexed: true })

  // Unique constraint (for one-to-one)
   ref: 'User.posts', isIndexed: 'unique' })

  // Disable indexing (not recommended)
   ref: 'User.posts', isIndexed: false })
  ```

  This resolves the issue where migrations from Keystone would drop all foreign key indexes, causing performance degradation on queries filtering or joining on foreign keys.

## 0.14.0

### Minor Changes

- [#298](https://github.com/OpenSaasAU/stack/pull/298) [`5f1bfb5`](https://github.com/OpenSaasAU/stack/commit/5f1bfb5d286b3b43c61fceeae6d78588c126d488) Thanks [@borisno2](https://github.com/borisno2)! - Add field-level `extendPrismaSchema` support for relationship fields

  Relationship fields now support `extendPrismaSchema` in their `db` config, allowing granular modification of generated Prisma schema lines. This is useful for self-referential relationships that need custom `onDelete` or `onUpdate` actions.

  ```typescript
  parent: relationship({
    ref: 'Category.children',
    db: {
      foreignKey: true,
      extendPrismaSchema: ({ fkLine, relationLine }) => ({
        fkLine,
        relationLine: relationLine.replace(
          '@relation(',
          '@relation(onDelete: SetNull, onUpdate: Cascade, ',
        ),
      }),
    },
  })
  ```

  The function receives `fkLine` (the foreign key field line, only present for single relationships that own the FK) and `relationLine` (the relation field line), and returns the modified lines.

  Fixes #284

- [#295](https://github.com/OpenSaasAU/stack/pull/295) [`6f8d37a`](https://github.com/OpenSaasAU/stack/commit/6f8d37a0761d50b9b9b707f26b39176304428770) Thanks [@borisno2](https://github.com/borisno2)! - Add singleton lists support for single-record tables

  You can now create singleton lists (lists that should only ever have one record) by setting `isSingleton: true`. This is useful for Settings, Configuration, or other global single-record tables.

  Features:
  - Prevents creating multiple records (throws error on second create)
  - Auto-creates record with field defaults on first access (configurable)
  - Provides a `get()` method for easy access to the singleton record
  - Blocks `delete` and `findMany` operations on singleton lists
  - Works with all existing access control and hooks

  Usage:

  ```typescript
  import { config, list } from '@opensaas/stack-core'
  import { text, checkbox, integer } from '@opensaas/stack-core/fields'

  export default config({
    lists: {
      Settings: list({
        fields: {
          siteName: text({ defaultValue: 'My Site' }),
          maintenanceMode: checkbox({ defaultValue: false }),
          maxUploadSize: integer({ defaultValue: 10 }),
        },
        access: {
          operation: {
            query: () => true,
            update: isAdmin,
          },
        },
        isSingleton: true, // Enable singleton mode
      }),
    },
  })
  ```

  Access the singleton record:

  ```typescript
  // Auto-creates with defaults if no record exists
  const settings = await context.db.settings.get()

  // Update the singleton
  await context.db.settings.update({
    where: { id: settings.id },
    data: { siteName: 'Updated Site' },
  })
  ```

  Disable auto-create:

  ```typescript
  Settings: list({
    fields: {/* ... */},
    isSingleton: {
      autoCreate: false, // Must manually create the record
    },
  })
  ```

- [#291](https://github.com/OpenSaasAU/stack/pull/291) [`ed25cc5`](https://github.com/OpenSaasAU/stack/commit/ed25cc5aba43709d40ad256c982364ca8a8b0f2e) Thanks [@borisno2](https://github.com/borisno2)! - Add access control function shorthand to ListConfig

  List configurations now support a function shorthand for access control that applies to all operations:

  ```typescript
  // Instead of this:
  Post: list({
    fields: { title: text() },
    access: {
      operation: {
        query: isAuthenticated,
        create: isAuthenticated,
        update: isAuthenticated,
        delete: isAuthenticated,
      },
    },
  })

  // You can now write:
  Post: list({
    fields: { title: text() },
    access: isAuthenticated,
  })
  ```

  The `list()` function normalizes the shorthand to the object form at runtime, so existing code continues to work unchanged.

  New exports:
  - `ListAccessControl<T>` - Union type accepting either a function or operation object
  - `ListConfigInput<TTypeInfo>` - Input type for `list()` function with flexible access control

  Fixes #285.

- [#297](https://github.com/OpenSaasAU/stack/pull/297) [`c2263d2`](https://github.com/OpenSaasAU/stack/commit/c2263d21cc7a4eaffc0b06af04eb7b3a1a3ce437) Thanks [@borisno2](https://github.com/borisno2)! - Add inputData parameter to field-level access control functions

  Field-level access control functions now receive an `inputData` parameter for create and update operations, allowing you to validate incoming data before it's written to the database.

  This is particularly useful for validating relationship connections:

  ```typescript
  lists: {
    Student: list({
      fields: {
        account: relationship({
          ref: 'Account.students',
          access: {
            create: ({ inputData, session }) => {
              // Ensure students can only connect to their own account
              if (session?.data?.role !== 'ADMIN') {
                return inputData?.account?.connect?.id === session?.data?.accountId
              }
              return true
            },
          },
        }),
      },
    }),
  }
  ```

  The `inputData` parameter contains the original input data passed to create/update operations:
  - For **create** operations: contains all input data including relationship connection syntax
  - For **update** operations: contains only the fields being updated
  - For **read** operations: `inputData` is undefined

  **Backward compatibility:**
  - Existing field access control functions continue to work without modification since `inputData` is optional
  - `AccessControl` functions (operation-level) can be reused in field-level contexts for convenience
  - If a filter is returned from field-level access, it's ignored and defaults to allowing access (only boolean results are used)

- [#293](https://github.com/OpenSaasAU/stack/pull/293) [`0c66ebc`](https://github.com/OpenSaasAU/stack/commit/0c66ebc4492fac47f2028569b080d496328c18bf) Thanks [@borisno2](https://github.com/borisno2)! - Export hook argument types for better TypeScript support

  You can now import and use hook argument types to annotate your hook parameters, eliminating implicit `any` errors with strict TypeScript settings:

  **List-level hooks:**

  ```typescript
  import type { AfterOperationHookArgs } from '@opensaas/stack-core'

  Post: list({
    hooks: {
      afterOperation: async (args: AfterOperationHookArgs) => {
        if (args.operation === 'update') {
          console.log('Updated:', args.item)
        }
      },
    },
  })
  ```

  **Field-level hooks:**

  ```typescript
  import type { FieldValidateHookArgs } from '@opensaas/stack-core'

  fields: {
    email: text({
      hooks: {
        validate: async (args: FieldValidateHookArgs) => {
          if (!args.resolvedData.email?.includes('@')) {
            args.addValidationError('Invalid email')
          }
        },
      },
    })
  }
  ```

  **Available types:**
  - List-level: `ResolveInputHookArgs`, `ValidateHookArgs`, `BeforeOperationHookArgs`, `AfterOperationHookArgs`
  - Field-level: `FieldResolveInputHookArgs`, `FieldValidateHookArgs`, `FieldBeforeOperationHookArgs`, `FieldAfterOperationHookArgs`, `FieldResolveOutputHookArgs`

  Additionally, field-level hooks now support `validateInput` as a deprecated alias for `validate` for backwards compatibility with Keystone patterns.

## 0.13.0

### Minor Changes

- [#281](https://github.com/OpenSaasAU/stack/pull/281) [`b979df4`](https://github.com/OpenSaasAU/stack/commit/b979df458ea39ce763dd92aa212fc70be207c416) Thanks [@borisno2](https://github.com/borisno2)! - Update hooks API to comply with Keystone hooks specification

  The hooks system now fully complies with Keystone's hooks API specification. Hook arguments have been updated to include additional context and follow consistent naming conventions.

  **List-level hooks now receive:**
  - `listKey` - The name of the list being operated on
  - `inputData` - The original data passed to the operation (before transformations)
  - `resolvedData` - The data after transformations
  - `validate` hook replaces `validateInput` (backward compatible via alias)

  **Field-level hooks now receive:**
  - `listKey` - The name of the list
  - `fieldKey` - The name of the field (replaces `fieldName` in most hooks)
  - `inputData` - The original input data
  - `resolvedData` - The transformed data
  - All hooks now support `validate` hook for field-level validation

  **Migration for existing hooks:**

  ```typescript
  // Before - List-level resolveInput
  resolveInput: async ({ resolvedData, item }) => {
    return { ...resolvedData, updatedAt: new Date() }
  }

  // After - List-level resolveInput
  resolveInput: async ({ listKey, operation, inputData, resolvedData, item, context }) => {
    return { ...resolvedData, updatedAt: new Date() }
  }

  // Before - Field-level resolveInput
  resolveInput: async ({ inputValue, operation, item }) => {
    return hashPassword(inputValue)
  }

  // After - Field-level resolveInput
  resolveInput: async ({
    listKey,
    fieldKey,
    operation,
    inputData,
    item,
    resolvedData,
    context,
  }) => {
    const fieldValue = resolvedData[fieldKey]
    return hashPassword(fieldValue)
  }

  // Before - validateInput
  validateInput: async ({ resolvedData, addValidationError }) => {
    if (resolvedData.title?.includes('spam')) {
      addValidationError('Title cannot contain spam')
    }
  }

  // After - validate (validateInput still works as alias)
  validate: async ({
    listKey,
    operation,
    inputData,
    resolvedData,
    item,
    context,
    addValidationError,
  }) => {
    if (operation === 'delete') return
    if (resolvedData.title?.includes('spam')) {
      addValidationError('Title cannot contain spam')
    }
  }
  ```

  **Key changes:**
  1. All hooks now receive `listKey` and `context` parameters
  2. Write operation hooks receive both `inputData` (original) and `resolvedData` (transformed)
  3. `afterOperation` hooks receive `originalItem` for comparing before/after state
  4. Field hooks use `fieldKey` parameter and access values via `resolvedData[fieldKey]`
  5. The `validate` hook is now the standard name (replaces `validateInput`, which remains as deprecated alias)

  See the updated CLAUDE.md documentation for complete hook argument specifications.

## 0.12.1

## 0.12.0

### Minor Changes

- [#277](https://github.com/OpenSaasAU/stack/pull/277) [`152e3bc`](https://github.com/OpenSaasAU/stack/commit/152e3bc7e7c703ad981ad54d32f5f7251233e66d) Thanks [@borisno2](https://github.com/borisno2)! - Add `db.nativeType` and `db.isNullable` options to text field

  You can now specify Prisma native database type attributes and control nullability independently:

  ```typescript
  // Use PostgreSQL Text type instead of default String
  fields: {
    description: text({
      validation: { isRequired: true },
      db: {
        nativeType: 'Text',
        isNullable: false,
      },
    }),
  }
  ```

  This generates:

  ```prisma
  description String @db.Text
  ```

  The `db.nativeType` option allows you to override the default Prisma type for your database provider (e.g., `Text`, `VarChar(255)`, `MediumText`), while `db.isNullable` lets you control nullability independently from the `isRequired` validation.

- [#275](https://github.com/OpenSaasAU/stack/pull/275) [`02e9ab1`](https://github.com/OpenSaasAU/stack/commit/02e9ab1578741e9fd32cbc3a7938c66002c4d5f6) Thanks [@borisno2](https://github.com/borisno2)! - Add calendarDay field type for date-only values in ISO8601 format

  You can now use the `calendarDay` field for storing date values without time components:

  ```typescript
  import { calendarDay } from '@opensaas/stack-core/fields'

  fields: {
    birthDate: calendarDay({
      validation: { isRequired: true }
    }),
    startDate: calendarDay({
      defaultValue: '2025-01-01',
      db: { map: 'start_date' }
    }),
    eventDate: calendarDay({
      isIndexed: true
    })
  }
  ```

  The field:
  - Stores dates in ISO8601 format (YYYY-MM-DD)
  - Uses native DATE type on PostgreSQL/MySQL via `@db.Date`
  - Uses string representation on SQLite
  - Supports all standard field options (validation, database mapping, indexing)

## 0.11.0

### Minor Changes

- [#271](https://github.com/OpenSaasAU/stack/pull/271) [`ec53708`](https://github.com/OpenSaasAU/stack/commit/ec53708898579dcc7de80eb9fc9a3a99c45367c9) Thanks [@borisno2](https://github.com/borisno2)! - Add decimal field type for precise numeric values

  You can now use the `decimal()` field type for storing precise decimal numbers, ideal for currency, measurements, and financial calculations:

  ```typescript
  import { decimal } from '@opensaas/stack-core/fields'

  fields: {
    price: decimal({
      precision: 10,
      scale: 2,
      validation: {
        isRequired: true,
        min: '0',
        max: '999999.99'
      }
    }),
    latitude: decimal({
      precision: 18,
      scale: 8,
      db: { map: 'lat' }
    })
  }
  ```

  Features:
  - Configurable precision (default: 18) and scale (default: 4)
  - Min/max validation with string values for precision
  - Database column mapping via `db.map`
  - Nullability control via `db.isNullable`
  - Index support (`isIndexed: true` or `isIndexed: 'unique'`)
  - Uses Prisma's Decimal type backed by decimal.js for precision
  - Generates proper TypeScript types with `import('decimal.js').Decimal`

- [#270](https://github.com/OpenSaasAU/stack/pull/270) [`8a476a5`](https://github.com/OpenSaasAU/stack/commit/8a476a563761f3b268ad43269058267871e43b73) Thanks [@relationship({](https://github.com/relationship({)! - Add support for custom database column names via `db.map`

  You can now customize database column names using Prisma's @map attribute, following Keystone's pattern:

  **Regular fields:**

  ```typescript
  fields: {
    firstName: text({
      db: { map: 'first_name' }
    }),
    email: text({
      isIndexed: 'unique',
      db: { map: 'email_address' }
    })
  }
  ```

  **Relationship foreign keys:**

  ```typescript
  fields: {

      ref: 'User.posts',
      db: { foreignKey: { map: 'author_user_id' } },
    })
  }
  ```

  Foreign key columns now default to the field name (not `fieldNameId`) for better consistency with Keystone's behavior.

- [#273](https://github.com/OpenSaasAU/stack/pull/273) [`bbe7f05`](https://github.com/OpenSaasAU/stack/commit/bbe7f051428013b327cbadc5fda7920d5885a6bc) Thanks [@borisno2](https://github.com/borisno2)! - Add `originalItem` parameter to `afterOperation` hooks for comparing previous and new values

  Both field-level and list-level `afterOperation` hooks now receive an `originalItem` parameter containing the item's state before the operation. This enables use cases like detecting field changes, cleaning up old files, tracking state transitions, and sending conditional notifications.

  Usage in list-level hooks:

  ```typescript
  Post: list({
    hooks: {
      afterOperation: async ({ operation, item, originalItem, context }) => {
        if (operation === 'update' && originalItem) {
          // Compare previous and new values
          if (originalItem.status !== item.status) {
            await notifyStatusChange(originalItem.status, item.status)
          }
        }
      },
    },
  })
  ```

  Usage in field-level hooks:

  ```typescript
  fields: {
    thumbnail: text({
      hooks: {
        afterOperation: async ({ operation, value, item, originalItem }) => {
          if (operation === 'update' && originalItem) {
            const oldValue = originalItem.thumbnail
            if (oldValue !== value && oldValue) {
              // Clean up old file when thumbnail changes
              await deleteFromCDN(oldValue)
            }
          }
        },
      },
    })
  }
  ```

  The `originalItem` parameter is:
  - `undefined` for `create` and `query` operations (no previous state)
  - The item before the update for `update` operations
  - The item before deletion for `delete` operations

### Patch Changes

- [#269](https://github.com/OpenSaasAU/stack/pull/269) [`ba9bfa8`](https://github.com/OpenSaasAU/stack/commit/ba9bfa80e88f125d00d621e3b7fe8e39ffaeb145) Thanks [@borisno2](https://github.com/borisno2)! - Fix select field ignoring validation.isRequired in Prisma schema generation

- [#274](https://github.com/OpenSaasAU/stack/pull/274) [`38337cc`](https://github.com/OpenSaasAU/stack/commit/38337ccc17a9c3e78b3767bf2422d0ca9ea16230) Thanks [@borisno2](https://github.com/borisno2)! - Fix hook argument types for operations

## 0.10.0

### Minor Changes

- [#259](https://github.com/OpenSaasAU/stack/pull/259) [`9aa5d8f`](https://github.com/OpenSaasAU/stack/commit/9aa5d8f60578abfdf7c36f3460b61b2fcfea6066) Thanks [@list({](https://github.com/list({), [@relationship({](https://github.com/relationship({)! - Add db.foreignKey configuration for one-to-one relationships

  Fixes issue #258 where one-to-one relationships generated invalid Prisma schemas with foreign keys on both sides. You can now explicitly control which side of a one-to-one relationship stores the foreign key.

  **Usage:**

  ```typescript
  // Specify which side has the foreign key
  lists: {

      fields: {
        account: relationship({
          ref: 'Account.user',
          db: { foreignKey: true }
        })
      }
    }),
    Account: list({
      fields: {
   ref: 'User.account' })
      }
    })
  }
  ```

  **Default behavior (without explicit db.foreignKey):**

  For one-to-one relationships without explicit configuration, the foreign key is placed on the alphabetically first list name. For example, in a `User ↔ Profile` relationship, the `Profile` model will have the `userId` foreign key.

  **Generated Prisma schema:**

  ```prisma
  model User {
    id        String   @id @default(cuid())
    accountId String?  @unique
    account   Account? @relation(fields: [accountId], references: [id])
  }

  model Account {
    id   String @id @default(cuid())
    user User?
  }
  ```

  **Validation:**
  - `db.foreignKey` can only be used on single relationships (not many-side)
  - Cannot be set to `true` on both sides of a one-to-one relationship
  - Only applies to bidirectional relationships (with target field specified)

## 0.9.0

### Minor Changes

- [#255](https://github.com/OpenSaasAU/stack/pull/255) [`8489a01`](https://github.com/OpenSaasAU/stack/commit/8489a01623fa61c1590509b88fee40071a18b0ca) Thanks [@borisno2](https://github.com/borisno2)! - Add `extendPrismaSchema` function to database configuration

  You can now modify the generated Prisma schema before it's written to disk using the `extendPrismaSchema` function in your database config. This is useful for advanced Prisma features not directly supported by the config API.

  Example usage - Add multi-schema support for PostgreSQL:

  ```typescript
  export default config({
    db: {
      provider: 'postgresql',
      prismaClientConstructor: (PrismaClient) => {
        const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })
        const adapter = new PrismaPg(pool)
        return new PrismaClient({ adapter })
      },
      extendPrismaSchema: (schema) => {
        let modifiedSchema = schema

        // Add schemas array to datasource
        modifiedSchema = modifiedSchema.replace(
          /(datasource db \{[^}]+provider\s*=\s*"postgresql")/,
          '$1\n  schemas = ["public", "auth"]',
        )

        // Add @@schema("public") to all models
        modifiedSchema = modifiedSchema.replace(
          /^(model \w+\s*\{[\s\S]*?)(^}$)/gm,
          (match, modelContent) => {
            if (!modelContent.includes('@@schema')) {
              return `${modelContent}\n  @@schema("public")\n}`
            }
            return match
          },
        )

        return modifiedSchema
      },
    },
    // ... rest of config
  })
  ```

  Common use cases:
  - Multi-schema support for PostgreSQL
  - Custom model or field attributes
  - Prisma preview features
  - Output path modifications

## 0.8.0

### Minor Changes

- [#253](https://github.com/OpenSaasAU/stack/pull/253) [`595aa82`](https://github.com/OpenSaasAU/stack/commit/595aa82ccd93e11454b2a70cbd90e5ace2bb5ae3) Thanks [@list({](https://github.com/list({), [@relationship({](https://github.com/relationship({)! - Add support for flexible relationship refs (list-only refs)

  You can now specify relationship refs using just the list name, without requiring a corresponding field on the target list. This matches Keystone's behavior and simplifies one-way relationships.

  **Bidirectional refs** (existing behavior, still works):

  ```typescript
  lists: {

      fields: {
        posts: relationship({ ref: 'Post.author', many: true }),
      },
    }),
    Post: list({
      fields: {
   ref: 'User.posts' }),
      },
    }),
  }
  ```

  **List-only refs** (new feature):

  ```typescript
  lists: {
    Category: list({
      fields: {
        name: text(),
        // No relationship field needed!
      },
    }),
    Post: list({
      fields: {
        title: text(),
        // Just reference the list name
        category: relationship({ ref: 'Category' }),
      },
    }),
  }
  ```

  The generator automatically creates a synthetic field `from_Post_category` on the Category model with a named Prisma relation to avoid ambiguity. This is useful when you only need one-way access to the relationship.

## 0.7.0

### Minor Changes

- [#251](https://github.com/OpenSaasAU/stack/pull/251) [`6717469`](https://github.com/OpenSaasAU/stack/commit/6717469344f08e1250fed8342a05dd4b08208e92) Thanks [@borisno2](https://github.com/borisno2)! - Add support for custom scalar types in virtual fields

  Virtual fields now support custom scalar types (like Decimal for financial precision) through three approaches:

  **1. Primitive type strings (existing, unchanged):**

  ```typescript
  fields: {
    fullName: virtual({
      type: 'string',
      hooks: {
        resolveOutput: ({ item }) => `${item.firstName} ${item.lastName}`,
      },
    })
  }
  ```

  **2. Import strings:**

  ```typescript
  fields: {
    totalPrice: virtual({
      type: "import('decimal.js').Decimal",
      hooks: {
        resolveOutput: ({ item }) => new Decimal(item.price).times(item.quantity),
      },
    })
  }
  ```

  **3. Type descriptor objects (recommended):**

  ```typescript
  import Decimal from 'decimal.js'

  fields: {
    totalPrice: virtual({
      type: { value: Decimal, from: 'decimal.js' },
      hooks: {
        resolveOutput: ({ item }) => new Decimal(item.price).times(item.quantity),
      },
    })
  }
  ```

  The TypeScript type generator automatically collects and generates the necessary import statements. This enables precise financial calculations and integration with third-party types while maintaining full type safety.

## 0.6.2

## 0.6.1

## 0.6.0

## 0.5.0

## 0.4.0

### Minor Changes

- [#190](https://github.com/OpenSaasAU/stack/pull/190) [`527b677`](https://github.com/OpenSaasAU/stack/commit/527b677ab598070185e23d163a9e99bc20f03c49) Thanks [@borisno2](https://github.com/borisno2)! - Fix nested operations to respect sudo mode, preventing access control checks when using context.sudo()

  When using `context.sudo()`, nested relationship operations (create, connect, update, connectOrCreate) were still enforcing access control checks, causing "Access denied" errors even when sudo mode should bypass all access control.

  This fix adds `context._isSudo` checks to all four nested operation functions in `packages/core/src/context/nested-operations.ts`:
  - `processNestedCreate()` - Now skips create access control in sudo mode
  - `processNestedConnect()` - Now skips update access control in sudo mode
  - `processNestedUpdate()` - Now skips update access control in sudo mode
  - `processNestedConnectOrCreate()` - Now skips update access control in sudo mode

  The fix ensures that when `context.sudo()` is used, all nested operations bypass access control checks while still executing hooks and validation.

  Comprehensive tests have been added to `packages/core/tests/sudo.test.ts` to verify nested operations work correctly in sudo mode.

  Fixes #134

- [#172](https://github.com/OpenSaasAU/stack/pull/172) [`929a2a9`](https://github.com/OpenSaasAU/stack/commit/929a2a9a2dfa80b1d973d259dd87828d644ea58d) Thanks [@list<Lists.User.TypeInfo>({](https://github.com/list<Lists.User.TypeInfo>({), [@list<Lists.User.TypeInfo>({](https://github.com/list<Lists.User.TypeInfo>({)! - Improve TypeScript type inference for field configs and list-level hooks by automatically passing TypeInfo from list level down

  This change eliminates the need to manually specify type parameters on field builders when using features like virtual fields, and fixes a critical bug where list-level hooks weren't receiving properly typed parameters.

  ## Field Type Inference Improvements

  Previously, users had to write `virtual<Lists.User.TypeInfo>({...})` to get proper type inference. Now TypeScript automatically infers the correct types from the list-level type parameter.

  **Example:**

  ```typescript
  // Before

    fields: {
      displayName: virtual<Lists.User.TypeInfo>({
        type: 'string',
        hooks: {
          resolveOutput: ({ item }) => `${item.name} (${item.email})`,
        },
      }),
    },
  })

  // After

    fields: {
      displayName: virtual({
        type: 'string',
        hooks: {
          resolveOutput: ({ item }) => `${item.name} (${item.email})`,
        },
      }),
    },
  })
  ```

  ## List-Level Hooks Type Inference Fix

  Fixed a critical type parameter mismatch where `Hooks<TTypeInfo>` was passing the entire TypeInfo object as the first parameter instead of properly destructuring it into three required parameters:
  1. `TOutput` - The item type (what's stored in DB)
  2. `TCreateInput` - Prisma create input type
  3. `TUpdateInput` - Prisma update input type

  **Impact:**
  - `resolveInput` now receives proper Prisma input types (e.g., `PostCreateInput`, `PostUpdateInput`)
  - `validateInput` has access to properly typed input data
  - `beforeOperation` and `afterOperation` have correct item types
  - All list-level hook callbacks now get full IntelliSense and type checking

  **Example:**

  ```typescript
  Post: list<Lists.Post.TypeInfo>({
    fields: { title: text(), content: text() },
    hooks: {
      resolveInput: async ({ operation, resolvedData }) => {
        // ✅ resolvedData is now properly typed as PostCreateInput or PostUpdateInput
        // ✅ Full autocomplete for title, content, etc.
        if (operation === 'create') {
          console.log(resolvedData.title) // TypeScript knows this is string | undefined
        }
        return resolvedData
      },
      beforeOperation: async ({ operation, item }) => {
        // ✅ item is now properly typed as Post with all fields
        if (operation === 'update' && item) {
          console.log(item.title) // TypeScript knows this is string
          console.log(item.createdAt) // TypeScript knows this is Date
        }
      },
    },
  })
  ```

  ## Breaking Changes
  - Field types now accept full `TTypeInfo extends TypeInfo` instead of just `TItem`
  - `FieldsWithItemType` utility replaced with `FieldsWithTypeInfo`
  - All field builders updated to use new type signature
  - List-level hooks now receive properly typed parameters (may reveal existing type errors)

  ## Benefits
  - ✨ Cleaner code without manual type parameter repetition
  - 🎯 Better type inference in both field-level and list-level hooks
  - 🔄 Consistent type flow from list configuration down to individual fields
  - 🛡️ Maintained full type safety with improved DX
  - 💡 Full IntelliSense support in all hook callbacks

- [#170](https://github.com/OpenSaasAU/stack/pull/170) [`3c4db9d`](https://github.com/OpenSaasAU/stack/commit/3c4db9d8318fc73d291991d8bdfa4f607c3a50ea) Thanks [@list({](https://github.com/list({)! - Add support for virtual fields with proper TypeScript type generation

  Virtual fields are computed fields that don't exist in the database but are added to query results at runtime. This feature enables derived or computed values to be included in your API responses with full type safety.

  **New Features:**
  - Added `virtual()` field type for defining computed fields in your schema
  - Virtual fields are automatically excluded from database schema and input types
  - Virtual fields appear in output types with full TypeScript autocomplete
  - Virtual fields support `resolveOutput` hooks for custom computation logic

  **Type System Improvements:**
  - Generated Context type now properly extends AccessContext from core
  - Separate Input and Output types (e.g., `UserOutput` includes virtual fields, `UserCreateInput` does not)
  - UI components now accept `AccessContext<any>` for better compatibility with custom context types
  - Type aliases provide convenience (e.g., `User = UserOutput`)

  **Example Usage:**

  ```typescript
  import { list, text, virtual } from '@opensaas/stack-core'

  export default config({
    lists: {

        fields: {
          name: text(),
          email: text(),
          displayName: virtual({
            type: 'string',
            hooks: {
              resolveOutput: async ({ item }) => {
                return `${item.name} (${item.email})`
              },
            },
          }),
        },
      }),
    },
  })
  ```

  The `displayName` field will automatically appear in query results with full TypeScript support, but won't be part of create/update operations or the database schema.

## 0.3.0

## 0.2.0

### Minor Changes

- [#132](https://github.com/OpenSaasAU/stack/pull/132) [`fcf5cb8`](https://github.com/OpenSaasAU/stack/commit/fcf5cb8bbd55d802350b8d97e342dd7f6368163b) Thanks [@borisno2](https://github.com/borisno2)! - Upgrade to Prisma 7 with database adapter support

  ## Breaking Changes

  ### Required `prismaClientConstructor`

  Prisma 7 requires database adapters. All configs must now include `prismaClientConstructor`:

  ```typescript
  import { PrismaBetterSQLite3 } from '@prisma/adapter-better-sqlite3'
  import Database from 'better-sqlite3'

  export default config({
    db: {
      provider: 'sqlite',
      prismaClientConstructor: (PrismaClient) => {
        const db = new Database(process.env.DATABASE_URL || './dev.db')
        const adapter = new PrismaBetterSQLite3(db)
        return new PrismaClient({ adapter })
      },
    },
  })
  ```

  ### Removed `url` from `DatabaseConfig`

  The `url` field has been removed from the `DatabaseConfig` type. Database connection URLs are now passed directly to adapters in `prismaClientConstructor`:

  ```typescript
  // ❌ Before (Prisma 6)
  db: {
    provider: 'sqlite',
    url: 'file:./dev.db',  // url in config
  }

  // ✅ After (Prisma 7)
  db: {
    provider: 'sqlite',
    prismaClientConstructor: (PrismaClient) => {
      const adapter = new PrismaBetterSQLite3({ url: './dev.db' })  // url in adapter
      return new PrismaClient({ adapter })
    },
  }
  ```

  ### Generated Schema Changes
  - Generator provider changed from `prisma-client-js` to `prisma-client`
  - Removed `url` field from datasource block
  - Database URL now passed via adapter in `prismaClientConstructor`

  ### Required Dependencies

  Install the appropriate adapter for your database:
  - **SQLite**: `@prisma/adapter-better-sqlite3` + `better-sqlite3`
  - **PostgreSQL**: `@prisma/adapter-pg` + `pg`
  - **MySQL**: `@prisma/adapter-mysql` + `mysql2`

  ## Migration Steps
  1. Install Prisma 7 and adapter:

     ```bash
     pnpm add @prisma/client@7 @prisma/adapter-better-sqlite3 better-sqlite3
     pnpm add -D prisma@7
     ```

  2. Update your `opensaas.config.ts` to include `prismaClientConstructor` (see example above)
  3. Regenerate schema and client:

     ```bash
     pnpm generate
     npx prisma generate
     ```

  4. Push schema to database:
     ```bash
     pnpm db:push
     ```

  See the updated documentation in CLAUDE.md for more examples including PostgreSQL and custom adapters.

- [#121](https://github.com/OpenSaasAU/stack/pull/121) [`3851a3c`](https://github.com/OpenSaasAU/stack/commit/3851a3cf72e78dc6f01a73c6fff97deca6fad043) Thanks [@borisno2](https://github.com/borisno2)! - Add strongly-typed session support via module augmentation

  This change enables developers to define custom session types with full TypeScript autocomplete and type safety throughout their OpenSaas applications using the module augmentation pattern.

  **Core Changes:**
  - Converted `Session` from `type` to `interface` to enable module augmentation
  - Updated all session references to properly handle `Session | null`
  - Added comprehensive JSDoc documentation with module augmentation examples
  - Updated `AccessControl`, `AccessContext`, and access control engine to support nullable sessions
  - Added "Session Typing" section to core package documentation

  **Auth Package:**
  - Added "Session Type Safety" section to documentation
  - Documented how Better Auth users can create session type declarations
  - Provided step-by-step guide for matching sessionFields to TypeScript types
  - Created `getSession()` helper pattern for transforming Better Auth sessions

  **Developer Experience:**

  Developers can now augment the `Session` interface to get autocomplete everywhere:

  ```typescript
  // types/session.d.ts
  import '@opensaas/stack-core'

  declare module '@opensaas/stack-core' {
    interface Session {
      userId?: string
      email?: string
      role?: 'admin' | 'user'
    }
  }
  ```

  This provides autocomplete in:
  - Access control functions
  - Hooks (resolveInput, validateInput, etc.)
  - Context object
  - Server actions

  **Benefits:**
  - Zero boilerplate - module augmentation provides types everywhere automatically
  - Full type safety for session properties
  - Autocomplete in all contexts that use session
  - Developer controls session shape (no assumptions about structure)
  - Works with any auth provider (Better Auth, custom, etc.)
  - Fully backward compatible - existing code continues to work
  - Follows TypeScript best practices (similar to NextAuth.js pattern)

  **Example:**

  ```typescript
  // Before: No autocomplete
  const isAdmin: AccessControl = ({ session }) => {
    return session?.role === 'admin' // ❌ 'role' is 'unknown'
  }

  // After: Full autocomplete and type checking
  const isAdmin: AccessControl = ({ session }) => {
    return session?.role === 'admin' // ✅ Autocomplete + type checking
    //             ↑ Shows: userId, email, role
  }
  ```

  **Migration:**

  No migration required - this is a fully backward compatible change. Existing projects continue to work with untyped sessions. Projects can opt-in to typed sessions by creating a `types/session.d.ts` file with module augmentation.

### Patch Changes

- [#107](https://github.com/OpenSaasAU/stack/pull/107) [`f4f3966`](https://github.com/OpenSaasAU/stack/commit/f4f3966faedba07d2cf412fab826d81e30c63a6c) Thanks [@borisno2](https://github.com/borisno2)! - Add strict typing for plugin runtime services

  This change implements fully typed plugin runtime services, providing autocomplete and type safety for `context.plugins` throughout the codebase.

  **Core Changes:**
  - Extended `Plugin` type with optional `runtimeServiceTypes` metadata for type-safe code generation
  - Converted `OpenSaasConfig` and `AccessContext` from `type` to `interface` to enable module augmentation
  - Plugins can now declare their runtime service type information

  **Auth Plugin:**
  - Added `AuthRuntimeServices` interface defining runtime service types
  - Exported runtime types from package
  - Users now get full autocomplete for `context.plugins.auth.getUser()` and `context.plugins.auth.getCurrentUser()`

  **RAG Plugin:**
  - Added `RAGRuntimeServices` interface defining runtime service types
  - Exported runtime types from package
  - Users now get full autocomplete for `context.plugins.rag.generateEmbedding()` and `context.plugins.rag.generateEmbeddings()`

  **CLI Generator:**
  - Enhanced plugin types generator to import and use plugin runtime service types
  - Generated `.opensaas/plugin-types.ts` now includes proper type imports
  - `PluginServices` interface extends `Record<string, Record<string, any> | undefined>` for type compatibility
  - Maintains backwards compatibility with plugins that don't provide type metadata

  **UI Package:**
  - Updated `AdminUI` props to accept contexts with typed plugin services
  - Ensures compatibility between generated context types and UI components

  **Benefits:**
  - Full TypeScript autocomplete for all plugin runtime methods
  - Compile-time type checking catches errors early
  - Better IDE experience with hover documentation and jump-to-definition
  - Backwards compatible - third-party plugins without type metadata continue to work
  - Zero type errors in examples

  **Example:**

  ```typescript
  const context = await getContext()

  // Fully typed with autocomplete
  context.plugins.auth.getUser('123') // (userId: string) => Promise<unknown>
  context.plugins.rag.generateEmbedding('text') // (text: string, providerName?: string) => Promise<number[]>
  ```

## 0.1.7

### Patch Changes

- 372d467: Add sudo to context to bypass access control

## 0.1.6

### Patch Changes

- 39996ca: Fix missing StoredEmbedding type import in generated types. Fields can now declare TypeScript imports needed for their types via the new `getTypeScriptImports()` method. This resolves the type error where `StoredEmbedding` was referenced but not imported in the generated `.opensaas/types.ts` file.
- 39996ca: Add plugin mechanism

## 0.1.5

### Patch Changes

- 17eaafb: Update package urls

## 0.1.4

### Patch Changes

- d013859: **BREAKING CHANGE**: Migrate MCP functionality into core and auth packages

  The `@opensaas/stack-mcp` package has been deprecated and its functionality has been split into:
  - `@opensaas/stack-core/mcp` - Auth-agnostic MCP runtime and handlers
  - `@opensaas/stack-auth/mcp` - Better Auth OAuth adapter

  **Migration required:**

  ```typescript
  // Before
  import { createMcpHandlers } from '@opensaas/stack-mcp'
  const { GET, POST, DELETE } = createMcpHandlers({ config, auth, getContext })

  // After
  import { createMcpHandlers } from '@opensaas/stack-core/mcp'
  import { createBetterAuthMcpAdapter } from '@opensaas/stack-auth/mcp'
  const { GET, POST, DELETE } = createMcpHandlers({
    config,
    getSession: createBetterAuthMcpAdapter(auth),
    getContext,
  })
  ```

  **Why this change?**
  - Reduces package count in the monorepo
  - Core package handles auth-agnostic MCP protocol
  - Auth package provides Better Auth specific adapter
  - Better-auth is no longer a dependency of core
  - Enables support for custom auth providers beyond Better Auth

  **New features:**
  - `McpSessionProvider` type for custom auth integration
  - More generic `McpAuthConfig` type supporting custom auth providers
  - Core MCP functionality available without auth dependencies

## 0.1.3

## 0.1.2

## 0.1.1

### Patch Changes

- 9a3fda5: Add JSON field
- f8ebc0e: Add base mcp server
- 045c071: Add field and image upload
