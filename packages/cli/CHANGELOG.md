# @opensaas/stack-cli

## 0.52.0

### Patch Changes

- Updated dependencies []:
  - @opensaas/stack-core@0.52.0

## 0.51.1

### Patch Changes

- Updated dependencies [[`54bc190`](https://github.com/OpenSaasAU/stack/commit/54bc190492b4e38482d3bd17ac0a8eceeaa57013)]:
  - @opensaas/stack-core@0.51.1

## 0.51.0

### Minor Changes

- [#3063](https://github.com/OpenSaasAU/stack/pull/3063) [`728d04f`](https://github.com/OpenSaasAU/stack/commit/728d04f2ce1c695c5dc99c56175729b1f9821458) Thanks [@borisno2](https://github.com/borisno2)! - Ship the stack's rules with each release, and add `opensaas rules check` and `opensaas rules changes`

  End each of your app's rules that depends on the stack with the version you reviewed it against, such as `Holds for stack 0.50.`, and run the check in CI after the install:

  ```bash
  opensaas rules check AGENTS.md docs/rules.md
  ```

  After an upgrade it fails with each rule to review. To see which of the stack's own rules were added, removed or reworded since a version:

  ```bash
  opensaas rules changes --from 0.50
  ```

### Patch Changes

- Updated dependencies [[`771501a`](https://github.com/OpenSaasAU/stack/commit/771501a7196e87d5f9c71bf8b42a5963f8d513ee), [`1de6cb2`](https://github.com/OpenSaasAU/stack/commit/1de6cb2ee79cdb2f7ad85fc69811812349cbfc38), [`2df6b31`](https://github.com/OpenSaasAU/stack/commit/2df6b31ce933c134763d7ebebdefc1527f902681)]:
  - @opensaas/stack-core@0.51.0

## 0.50.0

### Minor Changes

- [#3051](https://github.com/OpenSaasAU/stack/pull/3051) [`632e2c5`](https://github.com/OpenSaasAU/stack/commit/632e2c5036977e1830e40054801813d086ee78db) Thanks [@borisno2](https://github.com/borisno2)! - `db.suppliedByHook` lets a create leave out a required field that a hook fills

      account: relationship({
        ref: 'Account',
        db: { isNullable: false, suppliedByHook: true },
      })

  The generated create type, the MCP create tool and the admin's create form no longer ask for the field. The column stays `NOT NULL`, and a create where no `resolveInput` hook fills it is refused by name.

  A required field declared `access: { write: 'hooks' }`, which no caller may send, is now optional in the generated create type too. Run `opensaas generate` to update your types.

### Patch Changes

- [#3046](https://github.com/OpenSaasAU/stack/pull/3046) [`7c81fc5`](https://github.com/OpenSaasAU/stack/commit/7c81fc51b33e6d0e2bb811c40d3bdf1d6cd5639b) Thanks [@borisno2](https://github.com/borisno2)! - The CLI installs a `minimatch` that has the fixes for five security advisories. It pinned 11.0.10, which ruled every patched version out; it now accepts `^11.0.25`.
- Updated dependencies [[`586cc6f`](https://github.com/OpenSaasAU/stack/commit/586cc6f684cc8caa50f6fbbad29a6dbcf26fc592), [`9bb03f7`](https://github.com/OpenSaasAU/stack/commit/9bb03f785b219711ba631cfdd92bc2d18ea06040), [`c3207b6`](https://github.com/OpenSaasAU/stack/commit/c3207b693861b7041ee93111d4a0206d69484dd3), [`632e2c5`](https://github.com/OpenSaasAU/stack/commit/632e2c5036977e1830e40054801813d086ee78db), [`d44be55`](https://github.com/OpenSaasAU/stack/commit/d44be55625547af7a1c874e8af6039770f4a7cca), [`3c3985e`](https://github.com/OpenSaasAU/stack/commit/3c3985e5d6ce40e90397b3f202b33f4770acec69)]:
  - @opensaas/stack-core@0.50.0

## 0.49.0

### Patch Changes

- [#3030](https://github.com/OpenSaasAU/stack/pull/3030) [`1fd0612`](https://github.com/OpenSaasAU/stack/commit/1fd0612abf3a9651ef5730650bdd23ef5a3b1568) Thanks [@borisno2](https://github.com/borisno2)! - Error messages from `opensaas generate` no longer cite decision records that have been retired, and the generators guide lists every file generate writes
- Updated dependencies [[`fc7243c`](https://github.com/OpenSaasAU/stack/commit/fc7243c9ec91d1753bade0b8675118826fadfe55), [`90e52d5`](https://github.com/OpenSaasAU/stack/commit/90e52d5062d9cd580e73714e40d974fc89518b7e), [`0e394fe`](https://github.com/OpenSaasAU/stack/commit/0e394feb98db5f72bb4ccf62344ab6bcdbb1cfdd), [`1fd0612`](https://github.com/OpenSaasAU/stack/commit/1fd0612abf3a9651ef5730650bdd23ef5a3b1568)]:
  - @opensaas/stack-core@0.49.0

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

- Updated dependencies [[`a390dba`](https://github.com/OpenSaasAU/stack/commit/a390dba41bbc6a5e0ad9e5a9840bec8d52e09c8d), [`ef6fb1d`](https://github.com/OpenSaasAU/stack/commit/ef6fb1d17d43725cbad95fcc30914db8d0f227fd), [`8e74439`](https://github.com/OpenSaasAU/stack/commit/8e744393840fb829fea19ea4614b47218a94931b), [`59dc97f`](https://github.com/OpenSaasAU/stack/commit/59dc97f961dcb21a9c999c46ba830d4c47cbbf3a), [`9ee71c0`](https://github.com/OpenSaasAU/stack/commit/9ee71c076d27333d8fb5b686060dde3ebd6fd22d)]:
  - @opensaas/stack-core@0.48.0

## 0.47.0

### Minor Changes

- [#3001](https://github.com/OpenSaasAU/stack/pull/3001) [`c1dc93f`](https://github.com/OpenSaasAU/stack/commit/c1dc93f2652fea9535305730f64e92ce8d6dec17) Thanks [@borisno2](https://github.com/borisno2)! - A scenario table can name a fact for its readers: `factLabels: { movedTo: 'New stage' }`. The name is part of the fingerprint and is published with the table. A table that names no fact keeps its fingerprint.

### Patch Changes

- Updated dependencies [[`c1dc93f`](https://github.com/OpenSaasAU/stack/commit/c1dc93f2652fea9535305730f64e92ce8d6dec17)]:
  - @opensaas/stack-core@0.47.0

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

### Patch Changes

- Updated dependencies [[`6c33784`](https://github.com/OpenSaasAU/stack/commit/6c33784814d8d180bd56b6a790d1d57cd508bb77)]:
  - @opensaas/stack-core@0.46.0

## 0.45.0

### Minor Changes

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

### Patch Changes

- [#2993](https://github.com/OpenSaasAU/stack/pull/2993) [`42887e1`](https://github.com/OpenSaasAU/stack/commit/42887e12fc7aa372364c285648c686633bfc80c6) Thanks [@borisno2](https://github.com/borisno2)! - Run `opensaas graph access` in UTC on every machine, so a rule built on local midnight is written the same way on a laptop as in CI
- Updated dependencies [[`dc8511c`](https://github.com/OpenSaasAU/stack/commit/dc8511cd757c941df2ff1e5022146fa878dff446), [`70878c5`](https://github.com/OpenSaasAU/stack/commit/70878c545fa461eb9e0ea29428c655b66914c074)]:
  - @opensaas/stack-core@0.45.0

## 0.44.2

### Patch Changes

- Updated dependencies []:
  - @opensaas/stack-core@0.44.2

## 0.44.1

### Patch Changes

- Updated dependencies []:
  - @opensaas/stack-core@0.44.1

## 0.44.0

### Minor Changes

- [#2841](https://github.com/OpenSaasAU/stack/pull/2841) [`28ff927`](https://github.com/OpenSaasAU/stack/commit/28ff9277f97110193d389d62eeb29111a272838c) Thanks [@borisno2](https://github.com/borisno2)! - 0.44 generates for Prisma 8. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

  **Breaking**

  - `opensaas generate` writes a TypeScript Contract module, runs `prisma contract emit` for the committed contract artifacts, and writes `prisma.config.ts`, each Extension pack's migration space and the `.opensaas/` bundle. No Prisma schema file is written, and `output.contractModule` replaces `output.prismaSchema`.
  - The package has no root import. Use the `opensaas` binary.
  - The MCP server's feature wizard is replaced by recipes. `opensaas_list_recipes` and `opensaas_get_recipe` serve tested diffs, and `opensaas_validate_config` replaces `opensaas_validate_feature`.
  - Node.js 22.18 or later is required, and an older one is refused by name.

  **New**

  - `opensaas dev` starts the Dev database, reconciles the schema and runs the app. A change that would lose data is held back with the commands to apply it, including a rename that keeps the column's data.
  - `opensaas db update` applies a held-back change, and `opensaas db plan` writes the next migration package offline.
  - `opensaas migrate junction-ids` and `opensaas migrate fk-renames` help adopt a 0.43 database.
  - `opensaas graph` indexes a repository's imports, runs pattern checks over them, compares two commits and publishes the results.
  - The MCP server runs on the v2 MCP SDK.

### Patch Changes

- Updated dependencies [[`28ff927`](https://github.com/OpenSaasAU/stack/commit/28ff9277f97110193d389d62eeb29111a272838c)]:
  - @opensaas/stack-core@0.44.0

## 0.44.0-rc.29

### Patch Changes

- Updated dependencies [[`046b18f`](https://github.com/OpenSaasAU/stack/commit/046b18fb9f3f5c6929bf228ce6eec2cdaf5ed6e4), [`71534ae`](https://github.com/OpenSaasAU/stack/commit/71534ae3360b26838ef1c61b5a69a23c35d7b7e1)]:
  - @opensaas/stack-core@0.44.0-rc.29

## 0.44.0-rc.28

### Patch Changes

- Updated dependencies [[`94e8358`](https://github.com/OpenSaasAU/stack/commit/94e8358c069e34b96ee2f75e9581029572abbe59)]:
  - @opensaas/stack-core@0.44.0-rc.28

## 0.44.0-alpha.27

### Minor Changes

- [#2968](https://github.com/OpenSaasAU/stack/pull/2968) [`c9aa1cb`](https://github.com/OpenSaasAU/stack/commit/c9aa1cb32c04d433b18c9ca74d5de96433cd0fde) Thanks [@borisno2](https://github.com/borisno2)! - Move to Prisma 8.0.1, the first stable Prisma 8

  The stack now accepts any Prisma 8 release from 8.0.1 instead of one exact release candidate. Give `prisma` and every `@prisma/orm-*` entry in your `package.json` the same range, then install:

      "@prisma/orm-postgres": "^8.0.1",
      "prisma": "^8.0.1"

  From 8.0.0-rc.30 there is nothing to generate, migrate or sign. From an earlier release candidate, follow the deploy guide.

### Patch Changes

- Updated dependencies [[`c9aa1cb`](https://github.com/OpenSaasAU/stack/commit/c9aa1cb32c04d433b18c9ca74d5de96433cd0fde)]:
  - @opensaas/stack-core@0.44.0-alpha.27

## 0.44.0-alpha.26

### Minor Changes

- [#2956](https://github.com/OpenSaasAU/stack/pull/2956) [`9aa1ebf`](https://github.com/OpenSaasAU/stack/commit/9aa1ebfdb5c75a3e2f84cb9a1024db143312eebb) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas graph publish` sends type-only imports

  The published `graph.edges` now holds type-only imports of the repository's own files, each with `typeOnly: true`. Runtime edges carry `typeOnly: false`. A results store must keep `typeOnly`, or it will count these as runtime imports. Pattern results and the files a rule applies to do not change.

### Patch Changes

- Updated dependencies [[`c3d393e`](https://github.com/OpenSaasAU/stack/commit/c3d393ef8a6dfe71ac48626ad782d9aebc193879)]:
  - @opensaas/stack-core@0.44.0-alpha.26

## 0.44.0-alpha.25

### Minor Changes

- [#2950](https://github.com/OpenSaasAU/stack/pull/2950) [`b2843c6`](https://github.com/OpenSaasAU/stack/commit/b2843c6f93f1dc482e49bd3e3405c8ce92d683c2) Thanks [@borisno2](https://github.com/borisno2)! - Defaults no longer surprise a create, and `where` refuses what the engine refuses

  - **A `defaultValue` is not a caller write.** A session that may not set a field can now create a row that takes the field's default. Sending the field is still refused. `FieldAccess.allowCreateDefault` did this per field and is removed, so delete it where you set it. To run the rule on an omitted field too, keep `evaluateCreateWhenOmitted: true`. MCP create tools follow the same rule.
  - **A nullable `checkbox()` with no `defaultValue` has no default.** `checkbox({ db: { isNullable: true } })` stores `null` when a create leaves it out, not `false`, and the admin shows it as empty. Pass `defaultValue: false` to keep the old behaviour.
  - **`{ kind: 'now' }` and automatic `createdAt` default to `clock_timestamp()`.** Rows created in one transaction get increasing times. With `now()` they all shared the transaction's start time. The next `opensaas db plan` sets the new default on each of these columns and changes no stored value.
  - **`where` no longer accepts a `from_<List>_<field>` back-relation in its type.** The engine always refused it. `include` still takes it. Run `opensaas generate` to pick up the change.

- [#2954](https://github.com/OpenSaasAU/stack/pull/2954) [`76ab8c1`](https://github.com/OpenSaasAU/stack/commit/76ab8c1a4d7dfef5456245a665ade83b01ac0baa) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas dev` prints one line for a config save that applied

  ```text
  Config changed: applying it...
  Schema applied: Add column "colour" to "Product".
  ```

  A held-back plan or a failure still prints in full, and the first run prints the generator's steps once. Start the loop with `opensaas dev --verbose` to see every generation step and the SQL on each save.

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

- [#2955](https://github.com/OpenSaasAU/stack/pull/2955) [`c6cc0f4`](https://github.com/OpenSaasAU/stack/commit/c6cc0f4da7e09eaaac5275762120af343db03a8e) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas graph index` records type-only imports, and every edge says whether it is `typeOnly`

  `import type`, inline `type` specifiers, `export type` and `import type x = require()` are now edges with `typeOnly: true`. A statement that mixes both gives a runtime edge and a type-only edge.

  A pattern's `graph.edges` and `graph.edgesFrom(file)` still hold runtime imports only, so existing patterns report the same results. Read `graph.allEdges` or `graph.allEdgesFrom(file)` to see type-only imports too:

  ```ts
  const importers = graph.allEdges.filter((edge) => edge.names.includes('getContext'))
  const atRuntime = importers.filter((edge) => !edge.typeOnly)
  ```

  `graph publish` leaves type-only edges out for now.

- [#2963](https://github.com/OpenSaasAU/stack/pull/2963) [`71a6eec`](https://github.com/OpenSaasAU/stack/commit/71a6eec5576e9b4ccfe6a99a800a1455f7ee50d6) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas graph rules` accepts a rule that has no ADR

  In the ADR cell, link the document that owns the rule's area and name it by its path from the repository root:

  ```md
  | [docs/topics/billing.md](../topics/billing.md) | One rule. Why: a reason | uncovered | No check found |
  ```

  The rule is published with that path as its `adr`. The command fails when the document does not exist.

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

- [#2931](https://github.com/OpenSaasAU/stack/pull/2931) [`48b5674`](https://github.com/OpenSaasAU/stack/commit/48b5674d6fe21987a810f56d7cf3866af90d6fd2) Thanks [@borisno2](https://github.com/borisno2)! - The migration docs search also reads a project's `AGENTS.md`.

- [#2954](https://github.com/OpenSaasAU/stack/pull/2954) [`76ab8c1`](https://github.com/OpenSaasAU/stack/commit/76ab8c1a4d7dfef5456245a665ade83b01ac0baa) Thanks [@borisno2](https://github.com/borisno2)! - Keep the app stopped with a message when an edit made after a held-back change fails to generate or plan

- [#2958](https://github.com/OpenSaasAU/stack/pull/2958) [`8f791dd`](https://github.com/OpenSaasAU/stack/commit/8f791ddd5cef5d0904f8816e8cf9adb69826a5cb) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas graph rules` accepts a rule whose ADR cell links to an `https` URL, so a retired ADR's rules can stay in the table

- [#2959](https://github.com/OpenSaasAU/stack/pull/2959) [`6c82858`](https://github.com/OpenSaasAU/stack/commit/6c8285811c0accdbc3102c23dc53cfbe902ce480) Thanks [@borisno2](https://github.com/borisno2)! - `db.indexFilename` is refused at generate on a column that is not `jsonb`, and `opensaas dev` prints config warnings when it holds a change back at start.
  A duplicate value names its fields in the log when the database gives no constraint name, and a blocked delete no longer derives the contract each time.
- Updated dependencies [[`f79a850`](https://github.com/OpenSaasAU/stack/commit/f79a8505462edba58cfafbe24097e4c9bb62d083), [`f79a850`](https://github.com/OpenSaasAU/stack/commit/f79a8505462edba58cfafbe24097e4c9bb62d083), [`cb35ddb`](https://github.com/OpenSaasAU/stack/commit/cb35ddb7273e467b19453e447d8c92448e49be3b), [`f79a850`](https://github.com/OpenSaasAU/stack/commit/f79a8505462edba58cfafbe24097e4c9bb62d083), [`b2843c6`](https://github.com/OpenSaasAU/stack/commit/b2843c6f93f1dc482e49bd3e3405c8ce92d683c2), [`b68838d`](https://github.com/OpenSaasAU/stack/commit/b68838dfd9131659461150314ab1210ef40a909f), [`76ab8c1`](https://github.com/OpenSaasAU/stack/commit/76ab8c1a4d7dfef5456245a665ade83b01ac0baa), [`b084c54`](https://github.com/OpenSaasAU/stack/commit/b084c543215556f4a30ff148bd17bad939ff2c3a), [`62d20ac`](https://github.com/OpenSaasAU/stack/commit/62d20ac6a270a19dd6ff397cef34086ba6889827), [`59aee91`](https://github.com/OpenSaasAU/stack/commit/59aee91962d009bda1e997a62722589ca0047115), [`623ddbc`](https://github.com/OpenSaasAU/stack/commit/623ddbccbb0bf6207386b1c09483fa1a5593536b), [`b084c54`](https://github.com/OpenSaasAU/stack/commit/b084c543215556f4a30ff148bd17bad939ff2c3a), [`c635384`](https://github.com/OpenSaasAU/stack/commit/c63538483f54a0f1a507008973219ed70c267292), [`f79a850`](https://github.com/OpenSaasAU/stack/commit/f79a8505462edba58cfafbe24097e4c9bb62d083), [`f79a850`](https://github.com/OpenSaasAU/stack/commit/f79a8505462edba58cfafbe24097e4c9bb62d083), [`e2dad4e`](https://github.com/OpenSaasAU/stack/commit/e2dad4e4c1420a680cfae097b47f8bb46db25539), [`6c82858`](https://github.com/OpenSaasAU/stack/commit/6c8285811c0accdbc3102c23dc53cfbe902ce480), [`5f9cf79`](https://github.com/OpenSaasAU/stack/commit/5f9cf7978bdc63464762c91948ecda427ee70c04)]:
  - @opensaas/stack-core@0.44.0-alpha.25

## 0.44.0-alpha.24

### Minor Changes

- [#2911](https://github.com/OpenSaasAU/stack/pull/2911) [`9d1c8f6`](https://github.com/OpenSaasAU/stack/commit/9d1c8f6637e8708e6130038bce749daff275a52f) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas dev` offers a rename when a change is held back, and the app says why it stopped ([#2879](https://github.com/OpenSaasAU/stack/issues/2879), [#2880](https://github.com/OpenSaasAU/stack/issues/2880))

  Renaming a field used to plan as a drop and an add, and accepting it lost the data. The loop now prints a command that keeps it:

  ```bash
  pnpm db:update --plan <id> --rename Product.stock:Product.quantity
  ```

  While a change is held back, the app answers with those commands in place of unrelated ORM errors.

- [#2907](https://github.com/OpenSaasAU/stack/pull/2907) [`ee4256f`](https://github.com/OpenSaasAU/stack/commit/ee4256f5dd2c4a46ad7c892ad6cdea8132c59044) Thanks [@borisno2](https://github.com/borisno2)! - The MCP server serves small tested recipes in place of the feature wizard ([#2882](https://github.com/OpenSaasAU/stack/issues/2882))

  `opensaas_list_recipes` lists them and `opensaas_get_recipe` returns one: roles, comments, tags, file upload and semantic search. Each is a set of diffs and new files for the auth starter, and CI applies every recipe to it, then lints, type-checks and runs it as several people.

  ```
  opensaas_get_recipe({ id: "comments" })
  ```

  Removed: `opensaas_implement_feature`, `opensaas_answer_feature`, `opensaas_answer_followup`, `opensaas_list_features`, `opensaas_suggest_features` and `opensaas_get_example`. `opensaas_validate_config` no longer takes `feature`.

### Patch Changes

- [#2919](https://github.com/OpenSaasAU/stack/pull/2919) [`af4c4cb`](https://github.com/OpenSaasAU/stack/commit/af4c4cbf429c51857bd05525b632ebef5f85089a) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas graph publish --rules` now sends a repo-wide rule with an empty `appliesTo` instead of dropping it, so a store can still find it by its text. The printed line now starts `No files listed for` instead of `Left out`.
- Updated dependencies [[`994c6c6`](https://github.com/OpenSaasAU/stack/commit/994c6c6a5d91af5e5089a7557b40869da3f15f11), [`9d1c8f6`](https://github.com/OpenSaasAU/stack/commit/9d1c8f6637e8708e6130038bce749daff275a52f), [`3f6c69b`](https://github.com/OpenSaasAU/stack/commit/3f6c69bd081734bb907eb992d312a317d2b0327f), [`3f6c69b`](https://github.com/OpenSaasAU/stack/commit/3f6c69bd081734bb907eb992d312a317d2b0327f), [`0c5ab54`](https://github.com/OpenSaasAU/stack/commit/0c5ab54dd79d5c4717a98d1242a258106386c3af), [`8ef8de1`](https://github.com/OpenSaasAU/stack/commit/8ef8de1b202d4e45369c5e35f3dcaed916749415), [`1df9c8b`](https://github.com/OpenSaasAU/stack/commit/1df9c8b03a9990b65c7fdc344808b1a818a2fc15), [`1d6964b`](https://github.com/OpenSaasAU/stack/commit/1d6964bc64f7d48b93407fd9bed334091cfa7589), [`3dc1d5c`](https://github.com/OpenSaasAU/stack/commit/3dc1d5c0c2da61c1a9939233b629cd6cebb99dda), [`3f6c69b`](https://github.com/OpenSaasAU/stack/commit/3f6c69bd081734bb907eb992d312a317d2b0327f), [`29117cd`](https://github.com/OpenSaasAU/stack/commit/29117cd17812a208d5e8dbfad344098d5061cfb7)]:
  - @opensaas/stack-core@0.44.0-alpha.24

## 0.44.0-alpha.23

### Minor Changes

- [#2836](https://github.com/OpenSaasAU/stack/pull/2836) [`bd06c2d`](https://github.com/OpenSaasAU/stack/commit/bd06c2d98b3e01d51138bfcabda08903589ea491) Thanks [@borisno2](https://github.com/borisno2)! - Add `opensaas graph rules`, which builds the rules file `graph publish --rules` reads from a rule-coverage markdown table, so the file is generated rather than hand-edited

  The table has a `## Every rule and its check` section with `| ADR | Rule | Class | Checked by |` rows and a `## Totals by class` section. A `Checked by` cell of a path in backticks becomes `{ file }`, ``ESLint `<id>` `` becomes `{ eslint }`, ``ESLint allow-list `<id>` except `a/**` `` becomes `{ eslint, appliesTo: 'exempted', exceptFiles }`, and a pattern row has no checks, since `graph publish` publishes the pattern itself, but must name a pattern with a module `patterns/<name>.ts`.

  ```bash
  opensaas graph rules docs/adr/rule-coverage.md --write docs/adr/rules.json
  opensaas graph rules docs/adr/rule-coverage.md --check docs/adr/rules.json
  ```

  `--write` writes the rules file and recounts the totals table; `--check` exits 1 when either has drifted from the rows.

- [#2841](https://github.com/OpenSaasAU/stack/pull/2841) [`28ff927`](https://github.com/OpenSaasAU/stack/commit/28ff9277f97110193d389d62eeb29111a272838c) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas db plan` numbers its default migration name when one planned in the same minute already exists, and `--help` says planning is offline and needs no `DATABASE_URL`:

  ```bash
  opensaas db plan --help
  opensaas db plan --name add-tags
  ```

  A failed reconcile during `opensaas dev` prints Prisma's summary and reason instead of a raw JSON envelope. The CLI package no longer has a root import entry; use the `opensaas` binary.

- [#2835](https://github.com/OpenSaasAU/stack/pull/2835) [`fca3837`](https://github.com/OpenSaasAU/stack/commit/fca3837a2e6527d4fb7d0722642e3162387f64c0) Thanks [@borisno2](https://github.com/borisno2)! - Serve MCP protocol 2026-07-28 beside the handshake-based versions

  `createMcpHandlers` now answers stateless 2026-07-28 requests, which carry their version and client capabilities in `params._meta`, on the same endpoint as `initialize`-based clients. It implements `server/discover`, checks the `MCP-Protocol-Version`, `Mcp-Method` and `Mcp-Name` headers against the body, refuses an unsupported version with `UnsupportedProtocolVersion` listing the supported ones, and adds `resultType` and the server's identity to every result. Legacy `initialize` now negotiates up to `2025-11-25`, and `notifications/initialized` is answered `202`.

  `opensaas mcp`'s local server moves from `@modelcontextprotocol/sdk` 1.x to `@modelcontextprotocol/server` 2.x and serves both eras over stdio.

- [#2845](https://github.com/OpenSaasAU/stack/pull/2845) [`7b9c434`](https://github.com/OpenSaasAU/stack/commit/7b9c43430c850102797baf3c1af7207ebfcc29f0) Thanks [@borisno2](https://github.com/borisno2)! - `graph publish --rules` now narrows a `{ file }` check to the files its test is about, so a helper the test imports from elsewhere no longer picks up the test's rules

  A check covers the imports named after it (`http.test.ts` covers `http.ts` or `http/index.ts`), else the imports in its own folder (a `__tests__` folder counts as its parent), else every import as before. The hub threshold then applies to that set. In the stack's own rules this takes `core/src/lib/database-errors.ts` from 43 rules to 6.

### Patch Changes

- [#2842](https://github.com/OpenSaasAU/stack/pull/2842) [`d5ae6a5`](https://github.com/OpenSaasAU/stack/commit/d5ae6a54d254163f2c2a3ee2b325a2a12b251ce7) Thanks [@borisno2](https://github.com/borisno2)! - The admin, storage's reference check and the type generator read foreign-key names, part columns and singleton status from the List member resolver, and a list with no `fields` no longer throws while its members are walked.

- [#1522](https://github.com/OpenSaasAU/stack/pull/1522) [`c322241`](https://github.com/OpenSaasAU/stack/commit/c322241a7a8a293ce6824df13dcb9765cd9479a2) Thanks [@borisno2](https://github.com/borisno2)! - Published tarballs drop source maps and test fixtures and include `CHANGELOG.md`, and the storage packages declare their MIT license.
- Updated dependencies [[`14a355a`](https://github.com/OpenSaasAU/stack/commit/14a355a8778bfa0b54169e2bbbfc2f5eaebea7d2), [`d1b9388`](https://github.com/OpenSaasAU/stack/commit/d1b9388a743de280d8dbde637e47f7e1ad24d9d0), [`d5ae6a5`](https://github.com/OpenSaasAU/stack/commit/d5ae6a54d254163f2c2a3ee2b325a2a12b251ce7), [`28ff927`](https://github.com/OpenSaasAU/stack/commit/28ff9277f97110193d389d62eeb29111a272838c), [`d5ae6a5`](https://github.com/OpenSaasAU/stack/commit/d5ae6a54d254163f2c2a3ee2b325a2a12b251ce7), [`4d8832a`](https://github.com/OpenSaasAU/stack/commit/4d8832a1705a6799a49f3da9f29976b5917e3244), [`d5ae6a5`](https://github.com/OpenSaasAU/stack/commit/d5ae6a54d254163f2c2a3ee2b325a2a12b251ce7), [`fca3837`](https://github.com/OpenSaasAU/stack/commit/fca3837a2e6527d4fb7d0722642e3162387f64c0), [`4d8832a`](https://github.com/OpenSaasAU/stack/commit/4d8832a1705a6799a49f3da9f29976b5917e3244), [`4d8832a`](https://github.com/OpenSaasAU/stack/commit/4d8832a1705a6799a49f3da9f29976b5917e3244), [`fca3837`](https://github.com/OpenSaasAU/stack/commit/fca3837a2e6527d4fb7d0722642e3162387f64c0), [`3e21207`](https://github.com/OpenSaasAU/stack/commit/3e212071e7ec90ea2076f9a1dc45aa1c31d8d5d8), [`3e21207`](https://github.com/OpenSaasAU/stack/commit/3e212071e7ec90ea2076f9a1dc45aa1c31d8d5d8), [`1ba766a`](https://github.com/OpenSaasAU/stack/commit/1ba766ab578e6a134c68e9b73df041b47f7c9e56), [`c322241`](https://github.com/OpenSaasAU/stack/commit/c322241a7a8a293ce6824df13dcb9765cd9479a2), [`3e21207`](https://github.com/OpenSaasAU/stack/commit/3e212071e7ec90ea2076f9a1dc45aa1c31d8d5d8), [`55f1c14`](https://github.com/OpenSaasAU/stack/commit/55f1c1455512654136c217fb43fd988a73f636e8), [`e79f276`](https://github.com/OpenSaasAU/stack/commit/e79f276d2a5ea8a49e70c018a84cd8af5fd5c231), [`3e21207`](https://github.com/OpenSaasAU/stack/commit/3e212071e7ec90ea2076f9a1dc45aa1c31d8d5d8), [`3e21207`](https://github.com/OpenSaasAU/stack/commit/3e212071e7ec90ea2076f9a1dc45aa1c31d8d5d8), [`e79f276`](https://github.com/OpenSaasAU/stack/commit/e79f276d2a5ea8a49e70c018a84cd8af5fd5c231), [`28ff927`](https://github.com/OpenSaasAU/stack/commit/28ff9277f97110193d389d62eeb29111a272838c), [`e79f276`](https://github.com/OpenSaasAU/stack/commit/e79f276d2a5ea8a49e70c018a84cd8af5fd5c231), [`5ed1a88`](https://github.com/OpenSaasAU/stack/commit/5ed1a8852b7951d54356f9add16971b6ba9382de), [`3e21207`](https://github.com/OpenSaasAU/stack/commit/3e212071e7ec90ea2076f9a1dc45aa1c31d8d5d8)]:
  - @opensaas/stack-core@0.44.0-alpha.23

## 0.44.0-alpha.22

### Minor Changes

- [#2826](https://github.com/OpenSaasAU/stack/pull/2826) [`33c1093`](https://github.com/OpenSaasAU/stack/commit/33c1093acb5ca098d840c72a607070864b310927) Thanks [@borisno2](https://github.com/borisno2)! - Upgrade to Prisma ORM 8.0.0-rc.29 and the `prisma` CLI 8.0.0-rc.45

  A `decimal` field without a precision still reads and writes decimal text, as every other `decimal` field does, rather than the `BigNumber` that Prisma's bare `Decimal` now uses.

  To upgrade an app:

  1. Before upgrading, deploy every pending migration with the release you are on.
  2. Pin every `@prisma/orm-*` package to `8.0.0-rc.29` and `prisma` to `8.0.0-rc.45`, then run `pnpm generate` to re-emit `prisma/contract.d.ts`.
  3. With pgvector (`ragPlugin` or `db.extensions`), the pack's contract space has a new hash. Delete `migrations/pgvector/` and the snapshot under `migrations/snapshots/` that its old `refs/head.json` named, then run `pnpm generate` to write them again. In the first deploy on the new release, sign each existing database once before `prisma db migrate`, as the "Upgrading to Prisma 8.0.0-rc.29" section of the deploy guide shows.
  4. Code on `context.unsafe.orm` calls `updateFirst()` and `deleteFirst()` where it called `update()` and `delete()` on a collection. Scripts that read `prisma ... --json` read one envelope from stdout (`.result`, `.error`) rather than the last line's `.envelope`.

### Patch Changes

- Updated dependencies [[`33c1093`](https://github.com/OpenSaasAU/stack/commit/33c1093acb5ca098d840c72a607070864b310927)]:
  - @opensaas/stack-core@0.44.0-alpha.22

## 0.44.0-alpha.21

### Patch Changes

- [#2794](https://github.com/OpenSaasAU/stack/pull/2794) [`c0f98a3`](https://github.com/OpenSaasAU/stack/commit/c0f98a3a10026b2970abee79074cec7230f535f3) Thanks [@dependabot](https://github.com/apps/dependabot)! - Upgrade the `prisma` CLI to 8.0.0-rc.43
- Updated dependencies [[`8fab29b`](https://github.com/OpenSaasAU/stack/commit/8fab29b54390c7d7feb55fc8995aea8ff7f6d705)]:
  - @opensaas/stack-core@0.44.0-alpha.21

## 0.44.0-alpha.20

### Minor Changes

- [#2810](https://github.com/OpenSaasAU/stack/pull/2810) [`9c98a63`](https://github.com/OpenSaasAU/stack/commit/9c98a63d9ac2d5e4a944681a7382e19c40d9d57c) Thanks [@borisno2](https://github.com/borisno2)! - Add `opensaas graph diff <base> <head> <patterns>`, which runs one set of patterns over two graphs and prints, as markdown for a pull request comment, only the violations the head adds. Violations do not fail it.

  ```bash
  opensaas graph index . --out head.json
  git checkout --detach "$BASE_SHA" && opensaas graph index . --out base.json
  opensaas graph diff base.json head.json patterns/ --out comment.md
  ```

  The first line is `<!-- opensaas-graph-diff -->`, so a workflow can find and update its own comment. A violation counts as new when no violation of the same pattern on the base has the same file and reason.

### Patch Changes

- Updated dependencies []:
  - @opensaas/stack-core@0.44.0-alpha.20

## 0.44.0-alpha.19

### Minor Changes

- [#2804](https://github.com/OpenSaasAU/stack/pull/2804) [`25083f2`](https://github.com/OpenSaasAU/stack/commit/25083f29f1cedfdcd2744ac0b7d2194de3fd6565) Thanks [@borisno2](https://github.com/borisno2)! - A graph pattern's `query` can return `guards`, the modules it guards, and `opensaas graph publish` sends them with each pattern along with every package edge that reaches one:

  ```ts
  export function query(graph: GraphQuery): PatternResult {
    return { exemplars, violations, guards: [{ packageScope: '@sentry' }] }
  }
  ```

### Patch Changes

- [#2800](https://github.com/OpenSaasAU/stack/pull/2800) [`5e6d099`](https://github.com/OpenSaasAU/stack/commit/5e6d099b2b659fed7c221197d8663e44933da842) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas generate` no longer writes narration comments into generated files; each keeps its DO NOT EDIT header and the TSDoc on its exports.

- [#2803](https://github.com/OpenSaasAU/stack/pull/2803) [`802f306`](https://github.com/OpenSaasAU/stack/commit/802f306b55c86cbdc4a7b027c95b7888dd666033) Thanks [@borisno2](https://github.com/borisno2)! - The MCP feature wizards hand back config and file snippets without comments; what they used to say is now in each feature's next steps.

- [#2802](https://github.com/OpenSaasAU/stack/pull/2802) [`04b91a1`](https://github.com/OpenSaasAU/stack/commit/04b91a15b5e6bfc6b88603754a2cde0e835692df) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas migrate` writes `opensaas.config.ts` without comments: OAuth providers, an empty `lists` and owner scoping are now next steps and warnings that link to the docs.
- Updated dependencies []:
  - @opensaas/stack-core@0.44.0-alpha.19

## 0.44.0-alpha.18

### Minor Changes

- [#2798](https://github.com/OpenSaasAU/stack/pull/2798) [`834dfa1`](https://github.com/OpenSaasAU/stack/commit/834dfa11780412655d0ec1add7e770798de9c4a9) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas graph publish --rules` no longer counts hub files as covered by a `{ file }` check

  A file more than 90 indexed files import, such as a package barrel or a shared test helper, is left out of a `{ file }` check's `appliesTo` when the check imports any file that is not a hub, so one rule's test no longer makes a hub match every rule. A check whose every import is a hub still covers them. Each hub left out is named on stdout. Set the count with `--hub-threshold`:

  ```bash
  opensaas graph publish graph.json patterns --rules docs/adr/rules.json --hub-threshold 120
  ```

### Patch Changes

- Updated dependencies []:
  - @opensaas/stack-core@0.44.0-alpha.18

## 0.44.0-alpha.17

### Minor Changes

- [#2791](https://github.com/OpenSaasAU/stack/pull/2791) [`0e2fcb2`](https://github.com/OpenSaasAU/stack/commit/0e2fcb2dc53522baee8214144e85bbf7b369d38f) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas graph index` now indexes dot directories, so a route under `app/.well-known/` is in the graph. It still skips `.git`, tool caches (`.next`, `.turbo`, `.vercel`, `.cache` and the like), `.opensaas` and any nested checkout. Every edge now carries `subpath`, the part of its specifier after the package name, so `import { start } from 'workflow/api'` records `package: 'workflow'` and `subpath: 'api'`; a pattern can tell `workflow/api` from `workflow` without parsing the specifier. A graph file written before reads back with `subpath: null`.

  `opensaas graph publish --rules` counts a file as covered by an `{ eslint }` check only when ESLint lints that file at all: ESLint's default `**/*.js`, `**/*.mjs` or `**/*.cjs`, or a block's own `files` (a pattern such as `src/**` alone does not count), outside the global ignores. A config block with no `files` no longer claims files such as a `.mts` script that no `files` pattern lints.

  An `{ eslint }` check in the rules file can now be an allow-list: `{ "eslint": "local/only-x", "appliesTo": "exempted", "exceptFiles": ["**/*.test.ts"] }` applies the rule to the linted files the config exempts from that id (an enabling block's own `ignores`, or a later block setting it to `off`), less the `exceptFiles` globs, rather than to every file the id checks. Its `checkedBy` reads `eslint:local/only-x exempted`.

- [#2782](https://github.com/OpenSaasAU/stack/pull/2782) [`db988a3`](https://github.com/OpenSaasAU/stack/commit/db988a3da38019316a22e6547d4a857371e8eef0) Thanks [@borisno2](https://github.com/borisno2)! - The generated `PluginData` uses each plugin's declared `dataType`, falling back to `Record<string, unknown>`.

- [#2783](https://github.com/OpenSaasAU/stack/pull/2783) [`6ba2653`](https://github.com/OpenSaasAU/stack/commit/6ba2653f98b90836179f55021da70276da8d3c1d) Thanks [@borisno2](https://github.com/borisno2)! - Replace the MCP `opensaas_validate_feature` checklist with `opensaas_validate_config`, which loads `opensaas.config.ts` (or `configPath`) and runs the validation `opensaas generate` runs before emitting, returning every refusal or a pass without writing files. The optional `feature` argument appends that feature's manual checklist.

### Patch Changes

- [#2787](https://github.com/OpenSaasAU/stack/pull/2787) [`89c9366`](https://github.com/OpenSaasAU/stack/commit/89c936664e00e3a03eeb17d0d05eae40c836e390) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas graph run` prints each `VIOLATION` line at column 0 and hands every pattern the same frozen copy of the graph, so no pattern can change what a later one sees.
- Updated dependencies [[`f711bba`](https://github.com/OpenSaasAU/stack/commit/f711bba3550d867e6f9ff4e67ed6e5b66d0f37a9), [`f951d47`](https://github.com/OpenSaasAU/stack/commit/f951d47d15e7c1cf2473cccba027b7a07287c758), [`cdceca1`](https://github.com/OpenSaasAU/stack/commit/cdceca1a26f9d62929eda5908e66aee8fcbeb5c2), [`db988a3`](https://github.com/OpenSaasAU/stack/commit/db988a3da38019316a22e6547d4a857371e8eef0)]:
  - @opensaas/stack-core@0.44.0-alpha.17

## 0.44.0-alpha.16

### Patch Changes

- [#2766](https://github.com/OpenSaasAU/stack/pull/2766) [`865f18b`](https://github.com/OpenSaasAU/stack/commit/865f18bfc20af6621ce08175b7a366ab6e4847b8) Thanks [@borisno2](https://github.com/borisno2)! - Raise the `graph publish --rules` limit on `appliesTo` entries per rule, after collapsing, from 500 to 2000.
- Updated dependencies [[`44c4411`](https://github.com/OpenSaasAU/stack/commit/44c4411bf4401b422f191fff8792ad4a3a3d7ad6)]:
  - @opensaas/stack-core@0.44.0-alpha.16

## 0.44.0-alpha.15

### Minor Changes

- [#2740](https://github.com/OpenSaasAU/stack/pull/2740) [`2cc040a`](https://github.com/OpenSaasAU/stack/commit/2cc040a08c769a7ff4df3eee132d6b6138df8c31) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas graph publish` takes `--rules <file>` and sends the repository's rules beside its pattern results, each with the files it applies to.

  The rules file is a JSON array, one entry per rule:

  ```json
  [
    {
      "adr": "ADR-0088",
      "rule": "No code comments",
      "class": "lint-test",
      "checks": [{ "eslint": "local/no-comments" }, { "file": "scripts/check-comments.test.ts" }]
    }
  ]
  ```

  ```bash
  opensaas graph publish graph.json patterns --rules rules.json
  ```

  The payload gains `rules: [{ adr, rule, class, checkedBy, appliesTo }]`. `checkedBy` is the checks written out (`eslint:local/no-comments, file:scripts/check-comments.test.ts`). `appliesTo` is worked out from the checks: an `{ eslint: id }` check takes the indexed files of every ESLint flat config block that enables the id, minus its ignores and the files of any later block that sets it to `off`; a `{ file: path }` check takes the repository files that test or script imports in the graph, one hop. Each rule's `appliesTo` is sorted, with a directory written as `dir/` when every indexed file under it is covered.

  The ESLint config comes from `--eslint-config <file>`, else `eslint.config.js`, `.mjs` or `.cjs` in the working directory, and is imported only when a rule has an ESLint check. `eslint.config.ts` is not supported.

  A malformed rules file fails the publish before anything is sent, naming the entry and the field. A rules file of `[]` sends `rules: []`, replacing the store's rules with none, and prints a warning to stderr naming the file. Without `--rules` the payload has no `rules` key, so the store keeps the rules it has. `GraphPublishRule` and the rules-file types are exported from `@opensaas/stack-cli/graph`.

- [#2755](https://github.com/OpenSaasAU/stack/pull/2755) [`fca75e2`](https://github.com/OpenSaasAU/stack/commit/fca75e2a8bd2e0262500540336cd815c3c8f5acf) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas graph publish --rules` leaves out a rule that applies to more than half the indexed files, so repo-wide rules no longer come back for every piece of work. Each left-out rule prints one line before `Published ...`:

  ```
  Left out ADR-0088 (No code comments): applies to 812 of 1204 indexed files, over the repo-wide threshold of 0.5
  ```

  `--repo-wide-threshold <fraction>` sets the share (default `0.5`, `1` leaves nothing out). A value that is not a number greater than 0 and at most 1 exits 1 before anything runs. The share is counted before `appliesTo` is collapsed, and a left-out rule is never held to the 500-entry limit. A rule with no checks is never left out. When every rule is left out, `rules: []` is posted after the empty-rules warning.

  `buildPublishRules` now returns `{ rules, leftOut }` and takes the threshold as a fourth argument; `LeftOutRule`, `PublishRules` and `DEFAULT_REPO_WIDE_THRESHOLD` are exported from `@opensaas/stack-cli/graph`.

### Patch Changes

- Updated dependencies [[`6bf2a0d`](https://github.com/OpenSaasAU/stack/commit/6bf2a0d2028cb0380988413d0bff6d2bb5a974cf), [`075866f`](https://github.com/OpenSaasAU/stack/commit/075866fea981164feef7f436e4f4fdf0223ec832), [`9d2bbea`](https://github.com/OpenSaasAU/stack/commit/9d2bbea702e54f45e547189be13a616e503c65d6), [`63d8d90`](https://github.com/OpenSaasAU/stack/commit/63d8d909261f72cd2963bcfe25bdd1565c592a6f), [`f194b5d`](https://github.com/OpenSaasAU/stack/commit/f194b5db0f47da501e1323beb680628083b6d131), [`8a706d0`](https://github.com/OpenSaasAU/stack/commit/8a706d0c6ab28c19c9f4c4121fe2fbde457dbdda), [`b2aae65`](https://github.com/OpenSaasAU/stack/commit/b2aae652f937eab5cccf33153275ccc0fe0f49b0)]:
  - @opensaas/stack-core@0.44.0-alpha.15

## 0.44.0-alpha.14

### Patch Changes

- Updated dependencies [[`1da91aa`](https://github.com/OpenSaasAU/stack/commit/1da91aa8ba2f2b514c5b7c62dc89555b73797a60), [`4689429`](https://github.com/OpenSaasAU/stack/commit/468942978af8cff1465b80032ee6b66968ca60de), [`1ed7a39`](https://github.com/OpenSaasAU/stack/commit/1ed7a39aabda4975647d8f4e1547188d3c47bd9b), [`789cafc`](https://github.com/OpenSaasAU/stack/commit/789cafcabfe8c96b6a2727f7283773d2a3134330)]:
  - @opensaas/stack-core@0.44.0-alpha.14

## 0.44.0-alpha.13

### Minor Changes

- [#2695](https://github.com/OpenSaasAU/stack/pull/2695) [`125850b`](https://github.com/OpenSaasAU/stack/commit/125850b5fdd22b491d43ee3f3a75d68c2d805632) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas graph index` records the names a dynamic or namespace import uses instead of `*`

  Each edge's `names` now lists the exported names the importer reads when the source shows them:

  ```ts
  const { a, b: c } = await import('./x') // names: ['a', 'b']
  import('./x').then(({ a }) => a) // names: ['a']
  const mod = await import('./x')
  mod.a() // names: ['a']

  import * as ns from './x'
  ns.a + ns.b // names: ['a', 'b']
  ```

  Any other use of the binding (passing it, spreading it, computed access, a rest element) and `require()` keep `*`, so filtering edges by name never misses an importer.

### Patch Changes

- Updated dependencies []:
  - @opensaas/stack-core@0.44.0-alpha.13

## 0.44.0-alpha.12

### Minor Changes

- [#2691](https://github.com/OpenSaasAU/stack/pull/2691) [`c685815`](https://github.com/OpenSaasAU/stack/commit/c6858153583ae94a2345059efd72d10d013e5ec8) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas graph publish` now sends the graph it was given, and gzips the body.

  `GraphPublishPayload` gains `graph: { version: 1, nodes, edges }`, in the shape `opensaas graph index` writes, with every edge whose `resolution` is `package` or `builtin` left out. Each edge keeps its imported `names`. The body is sent with `Content-Encoding: gzip`, so the results store must accept a gzipped body before you upgrade:

  ```json
  {
    "repository": "owner/name",
    "commit": "<sha>",
    "patterns": [],
    "graph": { "version": 1, "nodes": [], "edges": [] }
  }
  ```

### Patch Changes

- Updated dependencies []:
  - @opensaas/stack-core@0.44.0-alpha.12

## 0.44.0-alpha.11

### Minor Changes

- [#2687](https://github.com/OpenSaasAU/stack/pull/2687) [`57bcc66`](https://github.com/OpenSaasAU/stack/commit/57bcc6624ce310fe0e89d69d61023ea515301681) Thanks [@borisno2](https://github.com/borisno2)! - Add `opensaas graph publish <graph> <patterns>`, which runs the patterns like `graph run` and POSTs the results as JSON to a results store with `Authorization: Bearer <token>`. Violations alone do not fail it; a missing URL or token, a failed request or a non-2xx answer exits 1 with the status and body.

  The URL comes from `--url`, else `OPENSAAS_GRAPH_PUBLISH_URL`, and the token from `--token`, else `OPENSAAS_GRAPH_PUBLISH_TOKEN`; a flag wins over its variable. Prefer the variable for the token in CI, since a flag can show in logs and process lists. The repository comes from `--repository owner/name`, else `GITHUB_REPOSITORY`, and the commit from `GITHUB_SHA`, else `git rev-parse HEAD`.

  ```yaml
  - run: pnpm dlx @opensaas/stack-cli graph index . --out graph.json
  - run: pnpm dlx @opensaas/stack-cli graph publish graph.json patterns
    env:
      OPENSAAS_GRAPH_PUBLISH_URL: ${{ vars.OPENSAAS_GRAPH_PUBLISH_URL }}
      OPENSAAS_GRAPH_PUBLISH_TOKEN: ${{ secrets.OPENSAAS_GRAPH_PUBLISH_TOKEN }}
  ```

  The payload type, `GraphPublishPayload`, is exported from `@opensaas/stack-cli/graph`:

  ```json
  {
    "repository": "owner/name",
    "commit": "<sha>",
    "patterns": [
      {
        "name": "client-server",
        "description": "…",
        "exemplars": ["path/a.ts"],
        "violations": [{ "file": "path/b.ts", "chain": ["path/b.ts", "path/c.ts"], "reason": "…" }]
      }
    ]
  }
  ```

### Patch Changes

- Updated dependencies []:
  - @opensaas/stack-core@0.44.0-alpha.11

## 0.44.0-alpha.10

### Minor Changes

- [#2677](https://github.com/OpenSaasAU/stack/pull/2677) [`dafa782`](https://github.com/OpenSaasAU/stack/commit/dafa7822cf4ea8164296c74229ec4d860aae0331) Thanks [@borisno2](https://github.com/borisno2)! - Add `opensaas graph index` and `opensaas graph run`

  `graph index` writes a deterministic JSON module and import graph of a repository: one node per source file (package, `'use client'`/`'use server'` directive, runtime exports) and one edge per runtime import, resolved as local, tsconfig alias, workspace (`dist` mapped back to `src`), builtin, package or unresolved. Type-only imports are not edges. `graph run` runs pattern modules over that graph, prints each violation with its import chain, and exits 1 when any pattern has one. Neither command needs an `opensaas.config.ts`, a generated bundle or a database.

  ```bash
  opensaas graph index . --out graph.json
  opensaas graph run graph.json patterns/
  ```

  A pattern is a module exporting `name`, `description` and `query`. Its types come from `@opensaas/stack-cli/graph`, imported type-only. Files in a patterns directory that export no `name` and `query` are skipped as helpers.

  ```typescript
  import type { GraphQuery, PatternResult } from '@opensaas/stack-cli/graph'

  export const name = 'server-actions-in-lib'
  export const description = "Every 'use server' module lives under lib/"

  export function query(graph: GraphQuery): PatternResult {
    const actions = graph.nodes.filter((node) => node.directive === 'server')
    return {
      exemplars: actions.filter((n) => n.path.includes('/lib/')).map((n) => n.path),
      violations: actions
        .filter((n) => !n.path.includes('/lib/'))
        .map((n) => ({ file: n.path, chain: [n.path], reason: 'outside lib/' })),
    }
  }
  ```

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

- Updated dependencies [[`8e35ee2`](https://github.com/OpenSaasAU/stack/commit/8e35ee219a00c975f7b014a5de106e8bd29a30cf), [`a420d28`](https://github.com/OpenSaasAU/stack/commit/a420d28916d32a52e489b862d87de76fc95fe6ac)]:
  - @opensaas/stack-core@0.44.0-alpha.10

## 0.44.0-alpha.9

### Patch Changes

- [#2652](https://github.com/OpenSaasAU/stack/pull/2652) [`f1f60e7`](https://github.com/OpenSaasAU/stack/commit/f1f60e7e7139a9b29add72a066605ee88affc588) Thanks [@borisno2](https://github.com/borisno2)! - Remove leftover CLI shortcuts: no empty plugin-types augmentation, static plugin-engine import in generate, no test-only wizard getSession.
- Updated dependencies [[`d18ed78`](https://github.com/OpenSaasAU/stack/commit/d18ed789e1ae3442335ca43dbd30b061a2bbe87c)]:
  - @opensaas/stack-core@0.44.0-alpha.9

## 0.44.0-alpha.8

### Patch Changes

- [#2613](https://github.com/OpenSaasAU/stack/pull/2613) [`38c2bf2`](https://github.com/OpenSaasAU/stack/commit/38c2bf2536700870e60145d2de6579f9e6ad0aee) Thanks [@borisno2](https://github.com/borisno2)! - A config load no longer evicts modules the host process required while it ran. An edit to a project `.cjs` or `.mjs` import still needs a restart; the limit is now stated on `loadOpenSaasConfig`.

- [#2589](https://github.com/OpenSaasAU/stack/pull/2589) [`ea76b7f`](https://github.com/OpenSaasAU/stack/commit/ea76b7ff1a7ae8748b309b94f5c755e2bf70bb29) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas dev` now watches modules a failed config load had already imported, so fixing a newly imported broken module reloads the config.

- [#2643](https://github.com/OpenSaasAU/stack/pull/2643) [`193432f`](https://github.com/OpenSaasAU/stack/commit/193432f390bd6015b69b4e42732eda4796053fef) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas migrate` no longer loses data silently: a Keystone `isIndexed: 'unique'` field stays unique, a schema that exists but cannot be read stops generation instead of producing an example config, and String, Int, BigInt and Decimal literal defaults are carried over (any other default is reported by name).

- [#2598](https://github.com/OpenSaasAU/stack/pull/2598) [`3b40a78`](https://github.com/OpenSaasAU/stack/commit/3b40a7871a8fc72b2100ea674181186369a6ff0f) Thanks [@borisno2](https://github.com/borisno2)! - Fix MCP OAuth authorize flows started signed-out: `SignInForm` now forwards the signed OAuth query (`SignInInput.oauthQuery`) and follows the redirect better-auth returns.

- [#2592](https://github.com/OpenSaasAU/stack/pull/2592) [`000b0ff`](https://github.com/OpenSaasAU/stack/commit/000b0ffbe0ad7518a96659bb860d3f1bf8a93ac6) Thanks [@borisno2](https://github.com/borisno2)! - The orphan extension-pack refusal and a failed dev reconcile now name the next step (delete `.opensaas/dev-db/` locally), and the migration guide documents removing an extension pack.

- [#2595](https://github.com/OpenSaasAU/stack/pull/2595) [`2aac3f7`](https://github.com/OpenSaasAU/stack/commit/2aac3f74dc0d6f7d9cb86838ed072d6ce9603b8d) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas dev` now refuses to boot when another loop is already running in the project under the `DATABASE_URL` escape, naming the first loop's pid.

- [#2640](https://github.com/OpenSaasAU/stack/pull/2640) [`18b7a2d`](https://github.com/OpenSaasAU/stack/commit/18b7a2dd51a66b552f4f6c81ce21ba668e979b52) Thanks [@borisno2](https://github.com/borisno2)! - Remove non-API source comments; behaviour is unchanged.
- Updated dependencies [[`fc7c981`](https://github.com/OpenSaasAU/stack/commit/fc7c981ae3f76e58bfed48095af10d402fd0dc26), [`a71b9bd`](https://github.com/OpenSaasAU/stack/commit/a71b9bd256821d5be53a805f70c247d8eb84a236), [`a3d6c85`](https://github.com/OpenSaasAU/stack/commit/a3d6c85a44d84204def2b88fc970ef3ae9bd711c), [`579717e`](https://github.com/OpenSaasAU/stack/commit/579717ed37d4c33d989e3785591bd9758cc791c9), [`8286cca`](https://github.com/OpenSaasAU/stack/commit/8286cca554eb7a1700faf9faa186dd03a2117647), [`cff9269`](https://github.com/OpenSaasAU/stack/commit/cff92692c875b088d51bc1b1043f260615aad86f), [`ca879cc`](https://github.com/OpenSaasAU/stack/commit/ca879ccfcb19336f9f2fb377537310ffc1df6a0b), [`8890a28`](https://github.com/OpenSaasAU/stack/commit/8890a28578c32504c51897462cf672051076290e), [`1156e6e`](https://github.com/OpenSaasAU/stack/commit/1156e6ea933573dcf0265281273e46e16b6c779c), [`bedc0cb`](https://github.com/OpenSaasAU/stack/commit/bedc0cbae5888e8b66399f3679f692b40c581d53), [`9d1917b`](https://github.com/OpenSaasAU/stack/commit/9d1917b05fff6601bad1e9d78d6255d0a84bc534), [`e8edc48`](https://github.com/OpenSaasAU/stack/commit/e8edc4804fbd8b149f0ac5fd8f9d0563f22103b9), [`ac4a424`](https://github.com/OpenSaasAU/stack/commit/ac4a42499e942f6f2dd69b6de38bb0be045639c8), [`72d18ec`](https://github.com/OpenSaasAU/stack/commit/72d18ec14be996153a3273298bd20a0e145a6ad8)]:
  - @opensaas/stack-core@0.44.0-alpha.8

## 0.44.0-alpha.7

### Minor Changes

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

### Patch Changes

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

- [#2512](https://github.com/OpenSaasAU/stack/pull/2512) [`55275fd`](https://github.com/OpenSaasAU/stack/commit/55275fdfd917e73e34f01bff1b5fc5b46e840cea) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas db plan` treats a fork as resolved once a later package exists, so following the `--from` remedy no longer leads to an un-appliable plan.

- [#2524](https://github.com/OpenSaasAU/stack/pull/2524) [`9efa3f1`](https://github.com/OpenSaasAU/stack/commit/9efa3f1f0fb4dd7e9e540a89ccfdf68e6f366fb4) Thanks [@borisno2](https://github.com/borisno2)! - Document that a required column added to a populated table is backfilled with placeholder values without consent.

- [#2520](https://github.com/OpenSaasAU/stack/pull/2520) [`dd94f1f`](https://github.com/OpenSaasAU/stack/commit/dd94f1f39911b950baad3f452bea8cd7b290ca6b) Thanks [@borisno2](https://github.com/borisno2)! - Fix `migrate fk-renames` truncating long constraint names, give both migrate commands a clean error with no database, wrap `fk-renames --out` SQL in a transaction, and make `junction-ids` refuse composite-key tables.

- [#2426](https://github.com/OpenSaasAU/stack/pull/2426) [`a4dcb7e`](https://github.com/OpenSaasAU/stack/commit/a4dcb7e45a3aadab0251121d566520cee027b654) Thanks [@borisno2](https://github.com/borisno2)! - Fix the session vocabulary keeping stale answers: a successful write or committed transaction clears it, `rawOpensaasContext` keeps nothing, and a `resolveOutput` hook no longer waits on its own pending answer.

- [#2478](https://github.com/OpenSaasAU/stack/pull/2478) [`1b45d87`](https://github.com/OpenSaasAU/stack/commit/1b45d877684393fb2dd61ac53ac3e4176fb5b322) Thanks [@borisno2](https://github.com/borisno2)! - Internal restructuring: Field Visibility has one implementation, its single traversal; the old walks, the switch between them and the comparison harness are deleted.

- [#2469](https://github.com/OpenSaasAU/stack/pull/2469) [`2f48eab`](https://github.com/OpenSaasAU/stack/commit/2f48eab7d64911588624fe7e66741c0c0ba540a9) Thanks [@borisno2](https://github.com/borisno2)! - Add `@opensaas/stack-core/db-client`, the server-only subpath for `resolveRuntimeConnection`, and deprecate `@opensaas/stack-core/client`

  `/client` sat beside `/client-safe` and read as browser-safe, but it reaches `pg`. `opensaas generate` now emits the new subpath in `.opensaas/context.ts`. `/client` still resolves to the same bindings, marked `@deprecated`, and is removed at the next major.

  Migration — regenerate (`pnpm generate`) and update any hand-written import:

  ```typescript
  // Before
  import { resolveRuntimeConnection } from '@opensaas/stack-core/client'

  // After
  import { resolveRuntimeConnection } from '@opensaas/stack-core/db-client'
  ```

- Updated dependencies [[`9ead1d9`](https://github.com/OpenSaasAU/stack/commit/9ead1d9233bde5ce9c5396fd56b43227cbeabd7a), [`ae613f9`](https://github.com/OpenSaasAU/stack/commit/ae613f9fce8b76eaeb93354e527ad041504cb965), [`299fd83`](https://github.com/OpenSaasAU/stack/commit/299fd83a50593f4e8eee0265253b750964fd2327), [`7cb1192`](https://github.com/OpenSaasAU/stack/commit/7cb1192bc538049ec8f3cd91233a89daf9baafdf), [`4b768f2`](https://github.com/OpenSaasAU/stack/commit/4b768f232d8fed6af88b292e469e05ffb5203983), [`28ff344`](https://github.com/OpenSaasAU/stack/commit/28ff34407741a466cafd21048a8e385b7800652e), [`d7d8b10`](https://github.com/OpenSaasAU/stack/commit/d7d8b1039447305165ffbd1e302f6a320fa93b1a), [`d7d8b10`](https://github.com/OpenSaasAU/stack/commit/d7d8b1039447305165ffbd1e302f6a320fa93b1a), [`6422e97`](https://github.com/OpenSaasAU/stack/commit/6422e97c0a5e22a3ae19c5cb2fbe9a076feee34e), [`05e83be`](https://github.com/OpenSaasAU/stack/commit/05e83bed1ce8abc38675036b5eea7da32e97dcbb), [`c97bea7`](https://github.com/OpenSaasAU/stack/commit/c97bea7e07a22467c1d348b45f7b5295a204a147), [`0fe5094`](https://github.com/OpenSaasAU/stack/commit/0fe5094a919b42fb256722ec111b6d5d3d30c885), [`ba3e7ae`](https://github.com/OpenSaasAU/stack/commit/ba3e7ae4127ceea26f1bc8699c385da1412c444c), [`846f622`](https://github.com/OpenSaasAU/stack/commit/846f622c7e2f080c1d746f7ccd284fba214f5b6a), [`e790bf1`](https://github.com/OpenSaasAU/stack/commit/e790bf10fe4853fa65df5bf76ec2a4ae6bfda649), [`2867a27`](https://github.com/OpenSaasAU/stack/commit/2867a279c54d2bea13b3cccdddea7630dc403426), [`76fce00`](https://github.com/OpenSaasAU/stack/commit/76fce00b7ea85b0ac2af8d4f979757d1600912e9), [`bc97369`](https://github.com/OpenSaasAU/stack/commit/bc973693857be40587c0c6903557cf32fe118ce5), [`db8a224`](https://github.com/OpenSaasAU/stack/commit/db8a224028dcd92dc878c27f81df508069360d79), [`9774d08`](https://github.com/OpenSaasAU/stack/commit/9774d082befd990e392748487bab65fbd916c27c), [`5501533`](https://github.com/OpenSaasAU/stack/commit/5501533d6a6bd03e22fd8b6bcba95193ce0cf5fa), [`f188f16`](https://github.com/OpenSaasAU/stack/commit/f188f16f01c73358e6bd79587ff5f9a8ba8a7c64), [`dd3a77f`](https://github.com/OpenSaasAU/stack/commit/dd3a77f35ceff097fe397a56ce43839a58af2cc5), [`878c2ca`](https://github.com/OpenSaasAU/stack/commit/878c2ca8c30b0f7862ce71d639af00bacca7fa6d), [`4374e65`](https://github.com/OpenSaasAU/stack/commit/4374e651496547cafd7094fbd8330620b088a2ff), [`9f17366`](https://github.com/OpenSaasAU/stack/commit/9f17366402cb263793d2a38c8ca52791ed79be1b), [`756558e`](https://github.com/OpenSaasAU/stack/commit/756558eee7b8723827ff8770f0b346b43b4bd895), [`df46667`](https://github.com/OpenSaasAU/stack/commit/df466677dd0d9a1b3de7cda12cd3901e656b8b3a), [`e06f639`](https://github.com/OpenSaasAU/stack/commit/e06f639fb3099b71586771008bdf0be5f9a5f93d), [`a2598d5`](https://github.com/OpenSaasAU/stack/commit/a2598d5613274027b3c9500ad99f4b352547cecf), [`94e8358`](https://github.com/OpenSaasAU/stack/commit/94e8358c069e34b96ee2f75e9581029572abbe59), [`6840f89`](https://github.com/OpenSaasAU/stack/commit/6840f89e366f6e52bbe0612628169db6f83fd566), [`a4dcb7e`](https://github.com/OpenSaasAU/stack/commit/a4dcb7e45a3aadab0251121d566520cee027b654), [`dff4310`](https://github.com/OpenSaasAU/stack/commit/dff4310b1cbf901f9ba401b85f33b0200fd81179), [`5bd3fc6`](https://github.com/OpenSaasAU/stack/commit/5bd3fc6cd474acc1fea2cffa94d85209ddc913a6), [`565c4ca`](https://github.com/OpenSaasAU/stack/commit/565c4ca5de288b8c54cf2e3b5c811b44e913bf47), [`1b45d87`](https://github.com/OpenSaasAU/stack/commit/1b45d877684393fb2dd61ac53ac3e4176fb5b322), [`514a492`](https://github.com/OpenSaasAU/stack/commit/514a492e1d6c4f6c9f926f800c000e79a498f02c), [`d7d8b10`](https://github.com/OpenSaasAU/stack/commit/d7d8b1039447305165ffbd1e302f6a320fa93b1a), [`59e8d70`](https://github.com/OpenSaasAU/stack/commit/59e8d70029aa90c01373aa8600a665bc538523ce), [`5850dd6`](https://github.com/OpenSaasAU/stack/commit/5850dd64bbbda381027f344044ebc803cac76958), [`999eeae`](https://github.com/OpenSaasAU/stack/commit/999eeaeb595196b96f3068303812db790af9c370), [`21bce38`](https://github.com/OpenSaasAU/stack/commit/21bce381ec8a4459bd591c3651962c4d6b21f646), [`dc6ae19`](https://github.com/OpenSaasAU/stack/commit/dc6ae1999ef9b4e02573f308dc8f69f03dabbd8b), [`4c5d2d2`](https://github.com/OpenSaasAU/stack/commit/4c5d2d275e667287b1ae5443dfb8b41902c84b48), [`a66e95e`](https://github.com/OpenSaasAU/stack/commit/a66e95e1fdbf6fe902b70b3ecd346084647e70cf), [`b3120a1`](https://github.com/OpenSaasAU/stack/commit/b3120a1d6cc843ae53a7865a5d7e8696a3b3c935), [`e2e18be`](https://github.com/OpenSaasAU/stack/commit/e2e18be4812600f83c924e62d1ece0b05ee0f180), [`ad85f09`](https://github.com/OpenSaasAU/stack/commit/ad85f095916eae5500e6e6b7e77e1ccbff24fa36), [`2f48eab`](https://github.com/OpenSaasAU/stack/commit/2f48eab7d64911588624fe7e66741c0c0ba540a9), [`d417e3a`](https://github.com/OpenSaasAU/stack/commit/d417e3a4a1fef505587b6f83edcc6568e9db82e7), [`5621a97`](https://github.com/OpenSaasAU/stack/commit/5621a977d4d13104c72d5166301ab8a3d2c535e7), [`bab30df`](https://github.com/OpenSaasAU/stack/commit/bab30dfe01663f03ba49717d5c3d688ef0792f42), [`df9191f`](https://github.com/OpenSaasAU/stack/commit/df9191f4b8f9810cc25280a822b8786d03cca3cd), [`6e9c64f`](https://github.com/OpenSaasAU/stack/commit/6e9c64f6afa74705ac5f5a34a5d13829ff4ba4ac)]:
  - @opensaas/stack-core@0.44.0-alpha.7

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

### Patch Changes

- [#2393](https://github.com/OpenSaasAU/stack/pull/2393) [`bf9aac3`](https://github.com/OpenSaasAU/stack/commit/bf9aac34f50453ad250f09415f97eff031b4e928) Thanks [@borisno2](https://github.com/borisno2)! - Bump Prisma to 8.0.0-rc.23 (CLI 8.0.0-rc.33); decimal columns use the renamed `numericStringColumn` helper.

- [#2352](https://github.com/OpenSaasAU/stack/pull/2352) [`0f3b958`](https://github.com/OpenSaasAU/stack/commit/0f3b958d5e93636e26a77781e1be9479865db2a4) Thanks [@borisno2](https://github.com/borisno2)! - Scaffolded sign-in, sign-up and password-reset actions now go through `auth.handler` via the new `postAuthEndpoint`, so rate limiting applies.

- [#2340](https://github.com/OpenSaasAU/stack/pull/2340) [`146e649`](https://github.com/OpenSaasAU/stack/commit/146e649542ae9b773bc4892794ccfa12f9c852cc) Thanks [@borisno2](https://github.com/borisno2)! - A failed reconcile prints the CLI's own text instead of raw JSON event lines, and the boot reconcile notes that an `Advanced ref` line is Prisma's own. Scaffolds are ES modules (`"type": "module"`, `next.config.mjs`), so `pnpm dev -- tsx seed.ts` accepts top-level await.

- [#2336](https://github.com/OpenSaasAU/stack/pull/2336) [`65cd50b`](https://github.com/OpenSaasAU/stack/commit/65cd50bcc5f889fa16d61c45ec07b36158716e97) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas migrate --type` rejects unknown types, `db:update` says so when there is nothing to apply, the dev loop's config-error message no longer claims the app keeps serving, and the starter README drops the Home link that 404s.

- [#2357](https://github.com/OpenSaasAU/stack/pull/2357) [`3aeaf65`](https://github.com/OpenSaasAU/stack/commit/3aeaf65fab5d30d5433d2a00b6dfa2cfbe6ee96f) Thanks [@borisno2](https://github.com/borisno2)! - Add `opensaas db plan`, which plans each migration from the head of the app migration graph instead of the `db` ref; the starters' `pnpm migrate` now runs it.

- [#2376](https://github.com/OpenSaasAU/stack/pull/2376) [`29f3439`](https://github.com/OpenSaasAU/stack/commit/29f34394fa236d8dae4cbc35cfc3a1710cdeb0c1) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas db plan` plans from the latest package's target, so adding then removing a field no longer leaves the migration graph without a head.

- [#2379](https://github.com/OpenSaasAU/stack/pull/2379) [`2240a24`](https://github.com/OpenSaasAU/stack/commit/2240a24124538045583ea90cfbc54ae2acc5d9e2) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas dev` booted without a TTY now parks a destructive plan, serves the previous bundle and names `pnpm db:update --plan <id>`; `--yes` never consents to data loss.

- [#2142](https://github.com/OpenSaasAU/stack/pull/2142) [`bb87f3b`](https://github.com/OpenSaasAU/stack/commit/bb87f3bf253f31c9aee6b91338f54057ee923ffe) Thanks [@borisno2](https://github.com/borisno2)! - Fix the dev loop reading `accessWidening` instead of the `accessChanges` the Prisma CLI reports, so access changes now count as destructive and reach the plan id and `--allow`.

- [#2196](https://github.com/OpenSaasAU/stack/pull/2196) [`80c9ac0`](https://github.com/OpenSaasAU/stack/commit/80c9ac0f721058b566dc93dea1caf97d39c1cc94) Thanks [@borisno2](https://github.com/borisno2)! - Fix `opensaas dev` freezing on stale config after a failed load; `db update --plan <id>` now refuses a plan the current config no longer wants.

- [#2205](https://github.com/OpenSaasAU/stack/pull/2205) [`dec240b`](https://github.com/OpenSaasAU/stack/commit/dec240b2e1596cb7edfa4da21cb7c2e146d05ab4) Thanks [@borisno2](https://github.com/borisno2)! - Render the admin's Sign Out control only with an `onSignOut` handler, instead of a button that only redirected, warn the user if the handler rejects, and reload an admin page restored from the back-forward cache.
  The feature generator now emits `signOutAction` and tells you to pass it as `onSignOut`.

- [#2331](https://github.com/OpenSaasAU/stack/pull/2331) [`a4b951c`](https://github.com/OpenSaasAU/stack/commit/a4b951c348594d61023cd8fcdfcc4d19a3606893) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas mcp start` no longer leaves the MCP server running as an orphan: it forwards SIGTERM/SIGINT/SIGHUP, the server exits when stdin closes, and the child runs under `process.execPath`.

- [#2378](https://github.com/OpenSaasAU/stack/pull/2378) [`7d5f540`](https://github.com/OpenSaasAU/stack/commit/7d5f540d8837b298186c6837f559bf388ad8aead) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas` and `create-opensaas-app` now exit 1 naming Node.js 22.18 when run on an older Node (fixes [#2318](https://github.com/OpenSaasAU/stack/issues/2318)).

- [#2209](https://github.com/OpenSaasAU/stack/pull/2209) [`4a8b631`](https://github.com/OpenSaasAU/stack/commit/4a8b631e7dcfb3bf5e3eb118193722b2e31d842e) Thanks [@borisno2](https://github.com/borisno2)! - Fix `opensaas generate` failing with "gen is not defined" when a config uses the `cuid` id strategy and no list uses `uuid7`, `cuid2` or `updatedAt`

- [#2358](https://github.com/OpenSaasAU/stack/pull/2358) [`e6ef9f8`](https://github.com/OpenSaasAU/stack/commit/e6ef9f8424a2712a866b9382c6999e241a7ca7a4) Thanks [@borisno2](https://github.com/borisno2)! - The generated `prisma.config.ts` sets `skills: { check: false }`, which silences Prisma's "agent skills are out of date" notice on every command. Starter scaffolds gain a `lint` script (`tsc --noEmit`).

- [#2348](https://github.com/OpenSaasAU/stack/pull/2348) [`78e8fba`](https://github.com/OpenSaasAU/stack/commit/78e8fba88c2d40b3a5fa9ad5de4e05988e7ab496) Thanks [@borisno2](https://github.com/borisno2)! - Add `signOutAndConfirm(auth, headers)` to `@opensaas/stack-auth/server`. It throws when better-auth swallowed a failed session delete, and returns the identity provider's logout URL for the action to redirect to. The example and generated `signOutAction` use it: `redirect((await signOutAndConfirm(auth, await headers())) ?? '/sign-in')`.

- [#2146](https://github.com/OpenSaasAU/stack/pull/2146) [`28650ed`](https://github.com/OpenSaasAU/stack/commit/28650ed4cd7a8e31343732b8ff15194be0afd0dd) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas generate` now refuses to write live artifacts while an `opensaas dev` loop is running for the project, so a parked destructive change is no longer promoted over the loop's database.

- [#2326](https://github.com/OpenSaasAU/stack/pull/2326) [`239591d`](https://github.com/OpenSaasAU/stack/commit/239591db67089c6681c9786e9c5af55b3cd08812) Thanks [@dependabot](https://github.com/apps/dependabot)! - Bump `@modelcontextprotocol/sdk` to ^1.32.2
- Updated dependencies [[`bf9aac3`](https://github.com/OpenSaasAU/stack/commit/bf9aac34f50453ad250f09415f97eff031b4e928), [`eaeee36`](https://github.com/OpenSaasAU/stack/commit/eaeee363778e5717371720deec7c4518dfaa80e1), [`0933b4b`](https://github.com/OpenSaasAU/stack/commit/0933b4bb6e19f56a2629623c3e5facb28fe8af73), [`7e396ee`](https://github.com/OpenSaasAU/stack/commit/7e396ee4bfa750a71023644b2bfbc42ba4bfc185), [`98e7ab2`](https://github.com/OpenSaasAU/stack/commit/98e7ab274b009274d0b10e8cc2c3493490096930), [`e5ab353`](https://github.com/OpenSaasAU/stack/commit/e5ab353d7ec1d13c3cc73042deb8744ed95caeb2), [`357f9bb`](https://github.com/OpenSaasAU/stack/commit/357f9bbf16499fd1d7da1a02e5c9370d60ae661a), [`245ed13`](https://github.com/OpenSaasAU/stack/commit/245ed137dc768fafd83eb777bdc602af29ae0889), [`ddb9e8c`](https://github.com/OpenSaasAU/stack/commit/ddb9e8cdbf67e42467ec3fec98f22c037f2a5de2), [`3308acc`](https://github.com/OpenSaasAU/stack/commit/3308acc8871bf40f1603c4f00c9919a39596b66f), [`7f48687`](https://github.com/OpenSaasAU/stack/commit/7f4868750f71b779af228052e4deaa68505fe3a2), [`75ca96c`](https://github.com/OpenSaasAU/stack/commit/75ca96cbb3c18cb94fbb0e2d538287cb57436ad2), [`17c7ed8`](https://github.com/OpenSaasAU/stack/commit/17c7ed8276a2d2ea99cca471b39800f45e8bd4ba), [`0dd7eb4`](https://github.com/OpenSaasAU/stack/commit/0dd7eb4b4a9e5b3ec338b39f8ca83e135de36480), [`4a8b631`](https://github.com/OpenSaasAU/stack/commit/4a8b631e7dcfb3bf5e3eb118193722b2e31d842e), [`fa03c43`](https://github.com/OpenSaasAU/stack/commit/fa03c4313851a5f2caf016190843bb8a21f15f41), [`0433dd7`](https://github.com/OpenSaasAU/stack/commit/0433dd77232da5d658dcd04682b6bc2627ab7504), [`57e6e08`](https://github.com/OpenSaasAU/stack/commit/57e6e08c9785f24ccdba3a809cf1368a4aac9866), [`cb7e21d`](https://github.com/OpenSaasAU/stack/commit/cb7e21d153d26ee5edb9c4566c9f393891e3e62b), [`fb1a7a6`](https://github.com/OpenSaasAU/stack/commit/fb1a7a63429586f3ead4fbd9ab506e9aa9b50847), [`a854243`](https://github.com/OpenSaasAU/stack/commit/a85424322701f3db9682b0f54acdc51bee404912), [`b195e11`](https://github.com/OpenSaasAU/stack/commit/b195e1174f96323c1a8f7dc9429cc570a8fd7151), [`6269806`](https://github.com/OpenSaasAU/stack/commit/62698062fed9caf9640d2be03c3f25d4aba0e765), [`d348bba`](https://github.com/OpenSaasAU/stack/commit/d348bba8c21c466b1d0fa4645b12ca757be7c02f), [`af04b65`](https://github.com/OpenSaasAU/stack/commit/af04b65745d55e0e174c2b95b04f0577651f0861), [`369cbf4`](https://github.com/OpenSaasAU/stack/commit/369cbf426c944e91c867e1957969876e37a7bbe2), [`491c0dc`](https://github.com/OpenSaasAU/stack/commit/491c0dcb96e4bd3ee8d89a8174da27767a01657f), [`94ea1ee`](https://github.com/OpenSaasAU/stack/commit/94ea1ee342effcecb0b639ab0b2e1d686514b402), [`00ffa44`](https://github.com/OpenSaasAU/stack/commit/00ffa44bc8143783cb073ecb807f710028ae553d), [`3b25a56`](https://github.com/OpenSaasAU/stack/commit/3b25a567086b032cad28c50bd6eb1713d445c63d), [`93fd6c9`](https://github.com/OpenSaasAU/stack/commit/93fd6c9f4fe136b0a987ffdf436566de9f50b1ba), [`1ac5cfc`](https://github.com/OpenSaasAU/stack/commit/1ac5cfc3cabd17e3ebd0214e0d927521bdcfd0e6), [`9024abb`](https://github.com/OpenSaasAU/stack/commit/9024abb407260db26703fe5ad011bba54252be14), [`f9b3b4e`](https://github.com/OpenSaasAU/stack/commit/f9b3b4e562bd2716bce4678382e83b7854723d8b), [`4bf2987`](https://github.com/OpenSaasAU/stack/commit/4bf2987f8cf6ffcf3626a41c5953bbadfbc256c4), [`202f957`](https://github.com/OpenSaasAU/stack/commit/202f95732d7a639ef1e9a4b77c222720b3c0a158), [`ca51e67`](https://github.com/OpenSaasAU/stack/commit/ca51e67ed52a803cfeac60b2084c5409c7815f5a), [`2c93980`](https://github.com/OpenSaasAU/stack/commit/2c93980b42e65a235bb3731aee975ab1329bdfe2)]:
  - @opensaas/stack-core@0.44.0-alpha.6

## 0.44.0-alpha.5

### Patch Changes

- [#2139](https://github.com/OpenSaasAU/stack/pull/2139) [`e165820`](https://github.com/OpenSaasAU/stack/commit/e165820f6e3cd01bd7fd23aba046b7bf8321bd0c) Thanks [@borisno2](https://github.com/borisno2)! - Fix `opensaas migrate junction-ids` skipping junction lists declared with `foreignKey.map`; the planner now compares and emits physical column names.

- [#2136](https://github.com/OpenSaasAU/stack/pull/2136) [`d4ae4d3`](https://github.com/OpenSaasAU/stack/commit/d4ae4d39411da1ffc7e4463a1d3246f73bef5dc2) Thanks [@borisno2](https://github.com/borisno2)! - Raise the `zod` floor to `^4.6.6`, the release that fixes GHSA-mrhx-c7xc-m3w5.
- Updated dependencies [[`d4ae4d3`](https://github.com/OpenSaasAU/stack/commit/d4ae4d39411da1ffc7e4463a1d3246f73bef5dc2)]:
  - @opensaas/stack-core@0.44.0-alpha.5

## 0.44.0-alpha.4

### Patch Changes

- Updated dependencies []:
  - @opensaas/stack-core@0.44.0-alpha.4

## 0.44.0-alpha.3

### Patch Changes

- [#2131](https://github.com/OpenSaasAU/stack/pull/2131) [`3658488`](https://github.com/OpenSaasAU/stack/commit/36584881fa1e2aad5697bd3aa699876c9799f5cb) Thanks [@borisno2](https://github.com/borisno2)! - `migrate fk-renames` now also renames multi-column indexes and uniques whose Prisma 7 name was built from a renamed FK column.

- [#2134](https://github.com/OpenSaasAU/stack/pull/2134) [`3696834`](https://github.com/OpenSaasAU/stack/commit/369683444d97d8e68131553f02eed22056a63c62) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas migrate junction-ids` now replaces the composite `("A","B")` primary key of Prisma 6+ implicit many-to-many tables with a surrogate `id` and the pair unique, in one transaction.

- [#2132](https://github.com/OpenSaasAU/stack/pull/2132) [`d0a0bbf`](https://github.com/OpenSaasAU/stack/commit/d0a0bbf360512e8b4670eb51a0d95c5bdc378fe4) Thanks [@borisno2](https://github.com/borisno2)! - Under `db.indexNaming: 'prisma7'`, emit plain uniques as unique indexes so adopting a Prisma 7 database plans no unique drop-and-re-add and composite foreign keys apply.

- [#2133](https://github.com/OpenSaasAU/stack/pull/2133) [`79c7d2b`](https://github.com/OpenSaasAU/stack/commit/79c7d2b4698d54bde92c69353da8d22f1678d8ee) Thanks [@borisno2](https://github.com/borisno2)! - Apply `db.defaults.timestamp` to the auto `updatedAt` as well as `createdAt`, so auth lists no longer plan a type change on `updatedAt`. Adopting a database drops the `updatedAt` database default; see the config reference.
- Updated dependencies [[`d0a0bbf`](https://github.com/OpenSaasAU/stack/commit/d0a0bbf360512e8b4670eb51a0d95c5bdc378fe4), [`79c7d2b`](https://github.com/OpenSaasAU/stack/commit/79c7d2b4698d54bde92c69353da8d22f1678d8ee)]:
  - @opensaas/stack-core@0.44.0-alpha.3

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

- [#2117](https://github.com/OpenSaasAU/stack/pull/2117) [`c8ed18d`](https://github.com/OpenSaasAU/stack/commit/c8ed18d6aa4e99c86f8e5d7d9c96053f9927bd33) Thanks [@borisno2](https://github.com/borisno2)! - Fix generated `.opensaas/types.ts` importing `../prisma/contract.d.js` regardless of `output.contractModule`/`output.opensaasDir`.

- [#2124](https://github.com/OpenSaasAU/stack/pull/2124) [`bcd16e1`](https://github.com/OpenSaasAU/stack/commit/bcd16e1e46f8ca9fecbb5431791dd4675c160b9e) Thanks [@borisno2](https://github.com/borisno2)! - Quote every import specifier the generator writes and refuse a `db.extensions[].from` that is not a package name.
- Updated dependencies [[`ccc2615`](https://github.com/OpenSaasAU/stack/commit/ccc2615a9c0cfdd5e94dcfd7af9e6eb1ab6b450e), [`289ed00`](https://github.com/OpenSaasAU/stack/commit/289ed00fac642628d0b1d8db77a2eee0f3096101), [`bcd16e1`](https://github.com/OpenSaasAU/stack/commit/bcd16e1e46f8ca9fecbb5431791dd4675c160b9e)]:
  - @opensaas/stack-core@0.44.0-alpha.2

## 0.44.0-alpha.1

### Minor Changes

- [#2114](https://github.com/OpenSaasAU/stack/pull/2114) [`b0facf4`](https://github.com/OpenSaasAU/stack/commit/b0facf444455ec402ae3e8c5fe38b7b5e66b00e3) Thanks [@borisno2](https://github.com/borisno2)! - Add `opensaas migrate junction-ids` to add and backfill the surrogate `id` on existing tables a list is mapped onto that have none, such as Prisma's implicit `_X_y(A, B)` many-to-many tables (ADR-0048).
  It prints the SQL, writes it with `--out <file>`, or runs it in one transaction with `--apply`; it backfills `uuid7`, `cuid2`/`cuid` and `int autoincrement` ids, then sets the column `NOT NULL` and primary key, and is idempotent.

- [#2101](https://github.com/OpenSaasAU/stack/pull/2101) [`0aac914`](https://github.com/OpenSaasAU/stack/commit/0aac914c03cb1ae9916e47ca990ac1045ed116ca) Thanks [@borisno2](https://github.com/borisno2)! - `db.indexes` entries accept `where`, a raw SQL predicate that makes the entry a partial index (or a partial unique index with `unique: true`), so partial unique invariants are declared rather than planned away.

  ```typescript
  db: {
    indexes: [{ fields: ['twilioSid'], unique: true, where: `("twilioSid" <> ''::text)` }],
  }
  ```

- [#2113](https://github.com/OpenSaasAU/stack/pull/2113) [`5154e86`](https://github.com/OpenSaasAU/stack/commit/5154e86742ffda5643e63b8ecf04fb43e2bdd0bd) Thanks [@borisno2](https://github.com/borisno2)! - Add `db.indexNaming: 'prisma7'`, which names every derived index, unique constraint and foreign key `<Table>_<cols>_idx` / `_key` / `_fkey` (63-byte truncated), so adopting a Prisma 7 database plans no index renames.

- [#2102](https://github.com/OpenSaasAU/stack/pull/2102) [`d246c15`](https://github.com/OpenSaasAU/stack/commit/d246c15ba54fa84a23cff7a4d6eca8405bf83174) Thanks [@borisno2](https://github.com/borisno2)! - Add `opensaas migrate fk-renames` to emit the ADR-0069 `<field>` → `<field>Id` foreign-key column renames (plus default-named FK/unique/index constraints) against an existing database.
  It prints the SQL, writes it with `--out <file>`, or runs it in one transaction with `--apply`; it never drops anything, is idempotent, and refuses when both `<field>` and `<field>Id` exist.

- [#2103](https://github.com/OpenSaasAU/stack/pull/2103) [`273a682`](https://github.com/OpenSaasAU/stack/commit/273a68276223460f181b63b6dbdf8af47379f912) Thanks [@borisno2](https://github.com/borisno2)! - Add a `db.idField: 'cuid'` strategy for adopting a live database whose ids are `text` holding cuid v1 values. The column stays `text`, new rows get cuid2 values, and the id boundary accepts both cuid shapes, so no id or foreign-key column is altered.

  ```typescript
  export default config({ db: { provider: 'postgresql', idField: 'cuid' }, lists: {} })
  ```

### Patch Changes

- [#2092](https://github.com/OpenSaasAU/stack/pull/2092) [`c6f6a1b`](https://github.com/OpenSaasAU/stack/commit/c6f6a1b89f9c02dd85524a39ce37ff90694c938f) Thanks [@borisno2](https://github.com/borisno2)! - Bump `glob` to `^14.0.2` to pick up the GHSA-3g3m-2fjr-6pw4 fix.

- [#2109](https://github.com/OpenSaasAU/stack/pull/2109) [`ced2623`](https://github.com/OpenSaasAU/stack/commit/ced262398a50b4bcab8b72d8bab16255ce125d8f) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas dev` now passes `DATABASE_URL` and `DIRECT_DATABASE_URL` to the app child as empty strings instead of unsetting them, so `.env` cannot refill them and point the app at a database the loop did not reconcile. App code that tests these for `undefined` should test for an empty value.

- [#2112](https://github.com/OpenSaasAU/stack/pull/2112) [`c0612b7`](https://github.com/OpenSaasAU/stack/commit/c0612b75bc5a484e431357ecd1255b054973ef58) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas dev` against a `DATABASE_URL` database now parks every non-empty mid-session schema plan unless started with `--yes`; apply it with `pnpm db:update --plan <id>`.
- Updated dependencies [[`cd5ea44`](https://github.com/OpenSaasAU/stack/commit/cd5ea4490f83e4a29e95de82243cd8bcd646ff13), [`856b1a4`](https://github.com/OpenSaasAU/stack/commit/856b1a4ba36b0105859c030457a654028d1baa57), [`0aac914`](https://github.com/OpenSaasAU/stack/commit/0aac914c03cb1ae9916e47ca990ac1045ed116ca), [`ffd993f`](https://github.com/OpenSaasAU/stack/commit/ffd993fc02941bbd3ba31957a6d0661975f198e9), [`5970719`](https://github.com/OpenSaasAU/stack/commit/5970719e647f8d33cdb22cac3943482c680b97c5), [`5154e86`](https://github.com/OpenSaasAU/stack/commit/5154e86742ffda5643e63b8ecf04fb43e2bdd0bd), [`aa5d187`](https://github.com/OpenSaasAU/stack/commit/aa5d1876c58806762446922b48b85dfac0491bf2), [`d4a5302`](https://github.com/OpenSaasAU/stack/commit/d4a5302ac09f66f4ca77eb537c2da5977059a14a), [`de62abd`](https://github.com/OpenSaasAU/stack/commit/de62abd46fdd9642d706df960e0ad71139f0b1a1), [`0930c89`](https://github.com/OpenSaasAU/stack/commit/0930c8902260453eb230de36fced121d620c1a91), [`841c88b`](https://github.com/OpenSaasAU/stack/commit/841c88be9bd758ef8ed8bcb07ee82d83a7d0ef4c), [`84e74e2`](https://github.com/OpenSaasAU/stack/commit/84e74e2ab9056f717b28d1a1a0259872a051a192), [`273a682`](https://github.com/OpenSaasAU/stack/commit/273a68276223460f181b63b6dbdf8af47379f912), [`240fce6`](https://github.com/OpenSaasAU/stack/commit/240fce6a25f5d3fb9ddca8f37433624c5191dbd5), [`864da3a`](https://github.com/OpenSaasAU/stack/commit/864da3aba8fc322758be958a9785d19eef021714), [`e275bec`](https://github.com/OpenSaasAU/stack/commit/e275bec13258b15f9af54f3cddd874331d9bb8df)]:
  - @opensaas/stack-core@0.44.0-alpha.1

## 0.44.0-alpha.0

### Minor Changes

- 0.44 generates for Prisma 8. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

  - `opensaas generate` writes a TypeScript Contract module, runs `prisma contract emit` for the committed contract artifacts, and writes `prisma.config.ts`, each Extension pack's migration space and the `.opensaas/` bundle. No Prisma schema file is written.
  - `opensaas dev` starts the Dev database, reconciles the schema and runs the app, staging each config change until its plan applies.
  - `opensaas db update` applies a change the running loop staged, and `opensaas db plan` writes the next migration package offline.
  - `opensaas migrate fk-renames` and `opensaas migrate junction-ids` help adopt a 0.43 database.
  - The MCP server bin runs on the v2 MCP SDK.

## 0.43.0

### Patch Changes

- Updated dependencies [[`1da6535`](https://github.com/OpenSaasAU/stack/commit/1da6535a840596a7ef4ec3f7ba742da62ef117df)]:
  - @opensaas/stack-core@0.43.0

## 0.42.3

### Patch Changes

- [#1337](https://github.com/OpenSaasAU/stack/pull/1337) [`1a616c1`](https://github.com/OpenSaasAU/stack/commit/1a616c1e2ff31de1afe970a5fcfcc25ea7cbedb0) Thanks [@borisno2](https://github.com/borisno2)! - Core's `AugmentedFindUnique`/`AugmentedFindFirst`/`AugmentedFindMany` now carry the same trailing non-generic overload the generator's `CustomDB` already emits ([#1287](https://github.com/OpenSaasAU/stack/issues/1287)), and `getContext` takes a third, unconstrained, defaulted `TDb` type parameter so a caller can ask for `StackContext<TPrisma, CustomDB>` directly. The generated `.opensaas/context.ts` factory uses this to drop its `as unknown as Context<TSession>` casts down to a single, honest `as Context<TSession>`.

  Observable side effect: since `Parameters<>`/`ReturnType<>` resolve against an overloaded type's LAST member, `Parameters<AccessControlledDB<P>[K]['findMany' | 'findFirst' | 'findUnique']>[0]` now resolves to the new trailing member's argument type (Prisma's args shape minus `select`/`include`/`query`) instead of the full original Prisma args — anyone introspecting these types directly via `Parameters<>` will see this narrower shape.

- Updated dependencies [[`1a616c1`](https://github.com/OpenSaasAU/stack/commit/1a616c1e2ff31de1afe970a5fcfcc25ea7cbedb0)]:
  - @opensaas/stack-core@0.42.3

## 0.42.2

### Patch Changes

- [#1289](https://github.com/OpenSaasAU/stack/pull/1289) [`6a66454`](https://github.com/OpenSaasAU/stack/commit/6a664543345aa0e268d21ec1854a52b81a3b4953) Thanks [@borisno2](https://github.com/borisno2)! - Fix a regression from 0.42.1 ([#1264](https://github.com/OpenSaasAU/stack/issues/1264)): the generated `findUnique`/`findFirst`/`findMany` (and singleton `get`) delegates were not assignable to a plain structural seam, and `Parameters<>` over them resolved to `never`. Restores 0.42.0's behavior for both.
- Updated dependencies []:
  - @opensaas/stack-core@0.42.2

## 0.42.1

### Patch Changes

- [#1268](https://github.com/OpenSaasAU/stack/pull/1268) [`2976f57`](https://github.com/OpenSaasAU/stack/commit/2976f57a0d80687c3a27e11c3b7ec7fa9830cdb7) Thanks [@borisno2](https://github.com/borisno2)! - Fix a hook's `context.db` under-describing rows: `TypeInfo` now carries a `db` member (the generator points it at the generated `CustomDB`), so a hook reading a virtual or transformed field off `context.db.<list>` type-checks instead of failing with `TS2339`.
  Run `opensaas generate` after upgrading to pick up the new member on `Lists.<List>.TypeInfo`.

- [#1264](https://github.com/OpenSaasAU/stack/pull/1264) [`2e1ee3d`](https://github.com/OpenSaasAU/stack/commit/2e1ee3de446639f24331c5cebd01aeed37ca3e31) Thanks [@borisno2](https://github.com/borisno2)! - Fix `context.db.<list>.findUnique`/`findFirst`/`findMany` (and singleton `get`) in the generated `CustomDB` silently losing fragment narrowing: passing a `query` fragment compiled but the result stayed typed as the unnarrowed list payload instead of `ResultOf<typeof fragment>`. These methods now carry the same fragment overload as core's `AccessControlledDB`, so an unselected field is a compile error on the result.

- [#1277](https://github.com/OpenSaasAU/stack/pull/1277) [`3501b65`](https://github.com/OpenSaasAU/stack/commit/3501b653c803763801e0f1931e3bf22f9224fc0a) Thanks [@borisno2](https://github.com/borisno2)! - Fix the generated `Context`/`BaseContext` types to derive from core's `StackContext` instead of hand-restating its members, so `context.transaction(...)` now typechecks with no cast and `tx.db.<list>` carries the generated per-list types.
- Updated dependencies [[`2976f57`](https://github.com/OpenSaasAU/stack/commit/2976f57a0d80687c3a27e11c3b7ec7fa9830cdb7), [`2e1ee3d`](https://github.com/OpenSaasAU/stack/commit/2e1ee3de446639f24331c5cebd01aeed37ca3e31)]:
  - @opensaas/stack-core@0.42.1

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

### Patch Changes

- Updated dependencies [[`11ea14a`](https://github.com/OpenSaasAU/stack/commit/11ea14aee0721f662d8592994e81dbe3cfe22941)]:
  - @opensaas/stack-core@0.42.0

## 0.41.0

### Patch Changes

- Updated dependencies [[`2260539`](https://github.com/OpenSaasAU/stack/commit/2260539c5488dae0ee6e7f86ccd913e5c898ccdb), [`aa34cca`](https://github.com/OpenSaasAU/stack/commit/aa34cca65877759b9625da1538c65c53ed54385a), [`182153c`](https://github.com/OpenSaasAU/stack/commit/182153cb976b14ef67673d0eeef7925d950bfa10), [`67dce2e`](https://github.com/OpenSaasAU/stack/commit/67dce2e9d96afdc5c69f0a2f1c8b395346d4e942), [`682795f`](https://github.com/OpenSaasAU/stack/commit/682795f7c7f0d0194ffd08e993d452c368bcd847), [`73d1b6a`](https://github.com/OpenSaasAU/stack/commit/73d1b6aba9a9b789a8111105d56257a1de66a883), [`f1e8792`](https://github.com/OpenSaasAU/stack/commit/f1e8792ce580d92a5874599dfb8a8ccde4d6c8b3), [`9eb7c77`](https://github.com/OpenSaasAU/stack/commit/9eb7c7766d212e92b02d53a1ba3aaead4faf1496), [`5b478de`](https://github.com/OpenSaasAU/stack/commit/5b478de64f3564d837d2f9f912972e49008be884), [`d335122`](https://github.com/OpenSaasAU/stack/commit/d335122323b3402c0838aa50873fab0c085fbb01)]:
  - @opensaas/stack-core@0.41.0

## 0.40.0

### Minor Changes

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

- [#967](https://github.com/OpenSaasAU/stack/pull/967) [`ca20d45`](https://github.com/OpenSaasAU/stack/commit/ca20d458e969f964bb792331c9ec181314093431) Thanks [@borisno2](https://github.com/borisno2)! - Clean up stale/restating comments in migration, MCP, and commands source per CLAUDE.md's Comments rule. No behavior changes.

- [#968](https://github.com/OpenSaasAU/stack/pull/968) [`026489c`](https://github.com/OpenSaasAU/stack/commit/026489c8fe34aaf1a29a93a882d4a57cca42bce0) Thanks [@borisno2](https://github.com/borisno2)! - Clean up restating/duplicated comments in `packages/cli/src/generator/` per the CLAUDE.md Comments rule. No behavior change.
- Updated dependencies [[`8e6707a`](https://github.com/OpenSaasAU/stack/commit/8e6707adcca9d7e062bc1747ec79a29082c09ef9), [`afd1a60`](https://github.com/OpenSaasAU/stack/commit/afd1a60a6ddaa558bf14887e45fa1c007e6669b0), [`b30fa61`](https://github.com/OpenSaasAU/stack/commit/b30fa6135a6acca8c9be99fbdf5ffa7faab1959f), [`16da817`](https://github.com/OpenSaasAU/stack/commit/16da8176114826d18d6747d27abedf75de6c3262), [`51ae299`](https://github.com/OpenSaasAU/stack/commit/51ae299b7624f97e890f85b3075c62d8e114cec2), [`f85c7d1`](https://github.com/OpenSaasAU/stack/commit/f85c7d1b92e76d5e8ae090f93c0ff94e0d6c36c1), [`0f2e12a`](https://github.com/OpenSaasAU/stack/commit/0f2e12a69710e759d8749b8536fd5b31836226e9), [`05c747a`](https://github.com/OpenSaasAU/stack/commit/05c747a18284ac769860f751a660b72591570571), [`0b5b51e`](https://github.com/OpenSaasAU/stack/commit/0b5b51e52787ea9e945206a109a7a56dc38e78e5), [`4ce64b4`](https://github.com/OpenSaasAU/stack/commit/4ce64b4f9868eca0f34cc0676e46440b3d8f16ce), [`48d2762`](https://github.com/OpenSaasAU/stack/commit/48d27626dfb636c481301116e46c826ef3156124), [`9de43c8`](https://github.com/OpenSaasAU/stack/commit/9de43c80c8ef996dc6f08f68f7c1d8451aa0f10e), [`52dfdd2`](https://github.com/OpenSaasAU/stack/commit/52dfdd2c051aa2f4b4cbd96a459213c34c3bf85c)]:
  - @opensaas/stack-core@0.40.0

## 0.39.2

### Patch Changes

- [#960](https://github.com/OpenSaasAU/stack/pull/960) [`77ca919`](https://github.com/OpenSaasAU/stack/commit/77ca91931bc3de4051c1a40cc00b77158b8192e6) Thanks [@borisno2](https://github.com/borisno2)! - Remove the generated `prisma-extensions.ts` module and its unreachable `$extends` branch in the generated context factory — the guard deciding whether to apply it was always true, so the extension never actually ran (`context.db` already applies `resolveOutput` correctly). This also fixes `TS2589: Type instantiation is excessively deep` on larger schemas, since the removed branch's inferred type was the cause. No runtime behavior changes; regenerating cleans up a stale `prisma-extensions.ts` left by prior versions.
- Updated dependencies [[`77ca919`](https://github.com/OpenSaasAU/stack/commit/77ca91931bc3de4051c1a40cc00b77158b8192e6)]:
  - @opensaas/stack-core@0.39.2

## 0.39.1

### Patch Changes

- [#955](https://github.com/OpenSaasAU/stack/pull/955) [`ab2bc34`](https://github.com/OpenSaasAU/stack/commit/ab2bc34539bc06d9946933061284480185753edc) Thanks [@borisno2](https://github.com/borisno2)! - Fix `TS2589: Type instantiation is excessively deep` in the generated `Context`/`CustomDB` types once a schema grows past ~7-8 lists. `CustomDB`/`BaseContext`/`Context` are now generated as `interface`s (with each list's CRUD methods extracted to a named `{List}Crud` interface) instead of `type` aliases, so `Context.sudo()`'s self-reference no longer forces eager re-expansion of the whole database type ([#952](https://github.com/OpenSaasAU/stack/issues/952)).

- [#950](https://github.com/OpenSaasAU/stack/pull/950) [`fcc5380`](https://github.com/OpenSaasAU/stack/commit/fcc538020789e46555638b81fa7b7c11ceff08a8) Thanks [@borisno2](https://github.com/borisno2)! - Fix `resolveTsconfigAlias` corrupting resolution of `opensaas.config.ts` and its whole import closure when `tsconfig.json` has a bare `"*"` path pattern (e.g. `{ "*": ["./src/*"] }`, a common catch-all for unprefixed imports like `lib/utils`). The bare pattern now produces an empty alias key, which jiti's prefix-based resolution would otherwise match against every specifier; it is now skipped and reported as a warning like other unrepresentable path entries.
- Updated dependencies []:
  - @opensaas/stack-core@0.39.1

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

- [#932](https://github.com/OpenSaasAU/stack/pull/932) [`5400956`](https://github.com/OpenSaasAU/stack/commit/5400956c79c0e2f2bc1a70e976ad27f28be54688) Thanks [@borisno2](https://github.com/borisno2)! - Resolve `tsconfig.json` path aliases (`compilerOptions.paths`) when loading `opensaas.config.ts`, so a value import using an alias (e.g. `@/*`) works in the config and anywhere in its import closure, not just in type-only positions.

  ```typescript
  // tsconfig.json
  {
    "compilerOptions": {
      "paths": { "@/*": ["./src/*"] }
    }
  }

  // opensaas.config.ts
  import { lists } from '@/opensaas/lists' // now resolves
  ```

  Only the single-trailing-`*`, single-target form of `paths` is translated; an entry with multiple candidate targets or an unsupported pattern shape logs a warning naming the pattern and is skipped rather than failing generation. Projects without a `tsconfig.json`, or without `paths`, are unaffected. The `opensaas migrate` command's Keystone config loader resolves aliases the same way.

### Patch Changes

- [#927](https://github.com/OpenSaasAU/stack/pull/927) [`bbf8843`](https://github.com/OpenSaasAU/stack/commit/bbf8843567f0b95689589c53d3ceb9e3eb00adca) Thanks [@borisno2](https://github.com/borisno2)! - Fix migration introspector mapping Prisma/Keystone `Decimal` columns to `text()` instead of `decimal()`. Declared `@db.Decimal(precision, scale)` attributes now carry through to the generated field.

- [#931](https://github.com/OpenSaasAU/stack/pull/931) [`114302b`](https://github.com/OpenSaasAU/stack/commit/114302b95129484fadb6a1a640435ab1a5d2d102) Thanks [@borisno2](https://github.com/borisno2)! - `db.indexes` generation now fails with a descriptive error for an empty `fields` array, and for a single-field entry that duplicates a column already indexed by that field's own `isIndexed` — previously these silently produced invalid or duplicate Prisma.

- Updated dependencies [[`5e546b0`](https://github.com/OpenSaasAU/stack/commit/5e546b0fe3542ba41fc77e0a4628acc96eec13ea), [`cbb03fc`](https://github.com/OpenSaasAU/stack/commit/cbb03fc26047869d23513fbb156c6194d9be389b), [`5f00c3a`](https://github.com/OpenSaasAU/stack/commit/5f00c3a456295a1125281a4227309a8f8c6d853d), [`6f9a64d`](https://github.com/OpenSaasAU/stack/commit/6f9a64d2f25212e91181adc2b67add326a540f6a), [`9a399d6`](https://github.com/OpenSaasAU/stack/commit/9a399d68e4d3f384d4cef5ccd5fc8ec6802a40a5), [`05c9ad4`](https://github.com/OpenSaasAU/stack/commit/05c9ad40f8c4e76718d870e0c1c02511a3475943), [`4d8b654`](https://github.com/OpenSaasAU/stack/commit/4d8b654d099ce13d00893ebc4ce904fa69f2c47a), [`e0baadd`](https://github.com/OpenSaasAU/stack/commit/e0baaddade059cfea639d232f6953fc8c339f6f4), [`ab4a5dd`](https://github.com/OpenSaasAU/stack/commit/ab4a5ddd83eebcf85d4a98f210cd378b974725f5), [`94802ee`](https://github.com/OpenSaasAU/stack/commit/94802eee3b2fdc64fab4b576945820a6df9311c5), [`114302b`](https://github.com/OpenSaasAU/stack/commit/114302b95129484fadb6a1a640435ab1a5d2d102)]:
  - @opensaas/stack-core@0.39.0

## 0.38.0

### Minor Changes

- [#889](https://github.com/OpenSaasAU/stack/pull/889) [`b9b9357`](https://github.com/OpenSaasAU/stack/commit/b9b935719774b01a81cfd2082387b76806c1a484) Thanks [@borisno2](https://github.com/borisno2)! - Fix `getSessionFromAuth` to project `sessionFields` from the _resolved_ better-auth session instead of only its `user` sub-object. A `customSession` plugin's replaced shape with no `user` key is now correctly treated as a signed-in session (never misreported as anonymous), and a session-only field (e.g. the admin plugin's `impersonatedBy`) is now resolvable. Errors from the underlying session lookup now propagate instead of silently becoming `null`, and a `sessionFields` entry that can't be resolved is omitted and logs a warning (once per field, per process) instead of vanishing silently.

  The scaffolded `getSession()` — the CLI feature generator's `lib/auth.ts` template, and `examples/starter-auth`/`examples/auth-demo` — now call this single shared helper, reading `sessionFields` from the resolved config at runtime instead of baking a field list in at generation time. `examples/auth-demo`'s `getSession()` also now correctly returns `null` for an anonymous visitor (previously returned a truthy object of `undefined` values).

  ```typescript
  authPlugin({ sessionFields: ['userId', 'email', 'name', 'role'] })
  ```

  ```typescript
  // lib/auth.ts
  export async function getSession() {
    const resolvedConfig = await config
    const authConfig = resolvedConfig._pluginData?.auth as NormalizedAuthConfig | undefined
    const sessionFields = authConfig?.sessionFields ?? ['userId', 'email', 'name']
    return getSessionFromAuth(auth, sessionFields, await headers())
  }
  ```

### Patch Changes

- Updated dependencies [[`b21d8b2`](https://github.com/OpenSaasAU/stack/commit/b21d8b2af43f7a2a7ea10a89cfb39140a856bd68), [`b21d8b2`](https://github.com/OpenSaasAU/stack/commit/b21d8b2af43f7a2a7ea10a89cfb39140a856bd68), [`17eb72f`](https://github.com/OpenSaasAU/stack/commit/17eb72f0a9a4b7508e3f318da66bb8d4c6cbd705)]:
  - @opensaas/stack-core@0.38.0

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

### Patch Changes

- Updated dependencies [[`6bf9dcb`](https://github.com/OpenSaasAU/stack/commit/6bf9dcb1b8d030d57371b6b4a4f55462eb8ab2eb), [`7b6189f`](https://github.com/OpenSaasAU/stack/commit/7b6189fa60119a45082ba62dd71d915d93de529c)]:
  - @opensaas/stack-core@0.37.0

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
- Updated dependencies [[`cdca174`](https://github.com/OpenSaasAU/stack/commit/cdca17444a5259cd0d3d8604a90a2cea4566cda2), [`ebb4cd3`](https://github.com/OpenSaasAU/stack/commit/ebb4cd3515ff40f960f888e7b4147d1d089a0966)]:
  - @opensaas/stack-core@0.36.0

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

### Patch Changes

- Updated dependencies [[`d0c94a9`](https://github.com/OpenSaasAU/stack/commit/d0c94a994e8be67742c97b6757ca4dd4e454f682)]:
  - @opensaas/stack-core@0.35.0

## 0.34.0

### Patch Changes

- Updated dependencies [[`fedc858`](https://github.com/OpenSaasAU/stack/commit/fedc858f41bf5cacf001f64e7b710112f2fce20b)]:
  - @opensaas/stack-core@0.34.0

## 0.33.0

### Patch Changes

- Updated dependencies [[`0caf680`](https://github.com/OpenSaasAU/stack/commit/0caf68007e41b69f1a5d5f74fb15df2548a559dc), [`1a3f51d`](https://github.com/OpenSaasAU/stack/commit/1a3f51d5837d6e5244ccf04c3d14c41c264701c3)]:
  - @opensaas/stack-core@0.33.0

## 0.32.0

### Minor Changes

- [#813](https://github.com/OpenSaasAU/stack/pull/813) [`5a6198c`](https://github.com/OpenSaasAU/stack/commit/5a6198c9489641e4b1ad542a3181c15e750f7d85) Thanks [@borisno2](https://github.com/borisno2)! - Auth forms now submit through app-owned server actions instead of the browser `authClient`

  The pre-built auth forms (`SignInForm`, `SignUpForm`, `ForgotPasswordForm`, and the new
  `ResetPasswordForm`) no longer take an `authClient` prop that calls `/api/auth/*` from the
  browser. Instead each form takes **server action** props — `'use server'` functions the app
  defines against its own `auth` instance. This keeps the auth network surface server-side and
  matches the app's existing `lib/actions/*` convention. `createAuth` now auto-adds
  better-auth's `nextCookies` plugin, so the session cookie set inside a server action persists.
  See ADR-0020.

  The package exports the action contract types (`AuthActionResult`, `SignInInput`,
  `SignUpInput`, `RequestPasswordResetInput`, `ResetPasswordInput`, and the action aliases).
  `createClient` is unchanged for client-side session reading (`useSession`).

  Migration — define the actions in your app and pass them to the forms:

  ```typescript
  // lib/actions/auth.ts
  'use server'
  import { headers } from 'next/headers'
  import { auth } from '@/lib/auth'
  import type { AuthActionResult, SignInInput } from '@opensaas/stack-auth/ui'

  export async function signInAction(input: SignInInput): Promise<AuthActionResult> {
    try {
      await auth.api.signInEmail({
        body: { email: input.email, password: input.password },
        headers: await headers(),
      })
      return { success: true }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Sign in failed' }
    }
  }
  ```

  ```tsx
  // Before
  <SignInForm authClient={authClient} redirectTo="/admin" />

  // After
  <SignInForm signInAction={signInAction} redirectTo="/admin" />
  ```

  Social sign-in becomes a redirecting server action passed as `signInSocialAction`. The CLI
  feature-generator now scaffolds `lib/actions/auth.ts` and a `reset-password` page, and no
  longer emits `lib/auth-client.ts`.

### Patch Changes

- Updated dependencies []:
  - @opensaas/stack-core@0.32.0

## 0.31.1

### Patch Changes

- Updated dependencies []:
  - @opensaas/stack-core@0.31.1

## 0.31.0

### Patch Changes

- Updated dependencies [[`047487a`](https://github.com/OpenSaasAU/stack/commit/047487adf502f10f7f6774ff52c38c70d465f533), [`9cd06dd`](https://github.com/OpenSaasAU/stack/commit/9cd06dddb45512966affc3a6b3455e97595c0de2), [`b190813`](https://github.com/OpenSaasAU/stack/commit/b190813a4531bd01b3206845b2c531099e0a204a), [`f67cd79`](https://github.com/OpenSaasAU/stack/commit/f67cd798724712a90d7ada8f28202d3d6371693f), [`dcb10e2`](https://github.com/OpenSaasAU/stack/commit/dcb10e27c28a8a8f9a5e625f550ac5c750436eb6), [`f8b6f02`](https://github.com/OpenSaasAU/stack/commit/f8b6f02c18322d0d04a7c3cc82e579d0ba9a2da9), [`c05701e`](https://github.com/OpenSaasAU/stack/commit/c05701e523815b8f411a6d39e57bbb9317dc2a9d), [`5a60291`](https://github.com/OpenSaasAU/stack/commit/5a602916f30535604b590b875c363f21930a109f), [`2fcb582`](https://github.com/OpenSaasAU/stack/commit/2fcb5820bc00d9d432265d1ba01404097e296e8e), [`85c7fc3`](https://github.com/OpenSaasAU/stack/commit/85c7fc3b3a0090a986cafa0e46b1798f237264da), [`8199238`](https://github.com/OpenSaasAU/stack/commit/81992382290f356071955f16efd14f7771045a16), [`4d99e91`](https://github.com/OpenSaasAU/stack/commit/4d99e910b61c6196564a7248abf3d32b1d6be883), [`20459b5`](https://github.com/OpenSaasAU/stack/commit/20459b5a7f8b2578342509442d36017cfa2f08f6), [`62a1612`](https://github.com/OpenSaasAU/stack/commit/62a16127c7b6610a35fb239911eff3486de585be), [`c210319`](https://github.com/OpenSaasAU/stack/commit/c210319c3b25ff74d832d3c2ec5d3253d5d8b832), [`55d55e0`](https://github.com/OpenSaasAU/stack/commit/55d55e0a1ed9521b6e31283524d9194a9420059a), [`96e1067`](https://github.com/OpenSaasAU/stack/commit/96e1067661c7ebc8e23896086fec7428e475dd03)]:
  - @opensaas/stack-core@0.31.0

## 0.30.0

### Minor Changes

- [#744](https://github.com/OpenSaasAU/stack/pull/744) [`5e135ef`](https://github.com/OpenSaasAU/stack/commit/5e135ef635dd7cd97ab106f46fbf808250aa079e) Thanks [@borisno2](https://github.com/borisno2)! - MCP feature wizards now generate current-API code for all five features

  - `comments`, `file-upload`, and `semantic-search` wizards previously returned "coming soon" stubs — they now generate real config (Comment list with moderation/threading, storage config with local/S3/R2/Vercel Blob providers, ragPlugin with OpenAI or Ollama embeddings and `searchable()` fields).
  - The `authentication` wizard output was rewritten to the current API: `authPlugin` with `socialProviders`/`extendUserList`/`access` (ADR-0013), the required `prismaClientConstructor`, `SignInForm`/`SignUpForm` with the `authClient` prop, and `lib/auth.ts` wiring via `createAuth(config, rawOpensaasContext)`.
  - The `blog` wizard now emits valid `select()` options, wires Category/Tag relationships on both sides, and uses filter-based query access.
  - `opensaas mcp start` no longer prints its startup banner to stdout, which corrupted the MCP stdio JSON-RPC stream.
  - Removed unsupported options from wizard catalogs (Cohere/Anthropic embeddings, magic links) and fixed the docs provider's field-type guidance (`json()` mapping, `getPrismaType` modifiers).

### Patch Changes

- [#741](https://github.com/OpenSaasAU/stack/pull/741) [`afa865f`](https://github.com/OpenSaasAU/stack/commit/afa865f62ed7968b494a87e0621cf71bacd36f39) Thanks [@borisno2](https://github.com/borisno2)! - Update documentation links to the restructured docs site URLs (Diátaxis layout)

- Updated dependencies [[`afa865f`](https://github.com/OpenSaasAU/stack/commit/afa865f62ed7968b494a87e0621cf71bacd36f39), [`5e135ef`](https://github.com/OpenSaasAU/stack/commit/5e135ef635dd7cd97ab106f46fbf808250aa079e)]:
  - @opensaas/stack-core@0.30.0

## 0.29.0

### Patch Changes

- Updated dependencies [[`f51cef8`](https://github.com/OpenSaasAU/stack/commit/f51cef876d6376e4e2bc8ac990229ff60e232bb1), [`56e9f9b`](https://github.com/OpenSaasAU/stack/commit/56e9f9b0a4d1920662cf0564682e767993917b56)]:
  - @opensaas/stack-core@0.29.0

## 0.28.0

### Patch Changes

- [#696](https://github.com/OpenSaasAU/stack/pull/696) [`0bcfb4a`](https://github.com/OpenSaasAU/stack/commit/0bcfb4a6f1183ee75017bee73566f5aaa3b5408e) Thanks [@borisno2](https://github.com/borisno2)! - Note in the generated Keystone auth migration guide that Auth-injected lists now ship closed by default (ADR-0013) and how to grant them access via `authPlugin({ access: { ... } })`.

- [#691](https://github.com/OpenSaasAU/stack/pull/691) [`7f113a9`](https://github.com/OpenSaasAU/stack/commit/7f113a9c454a9c92ca4769687832da661acf250a) Thanks [@borisno2](https://github.com/borisno2)! - Fix misleading doc comment on the generated `rawOpensaasContext` export: it's a `Promise<Context>` meant to be passed to a lazy-Proxy consumer (e.g. `createAuth`), not a synchronous value.

- [#694](https://github.com/OpenSaasAU/stack/pull/694) [`529fa98`](https://github.com/OpenSaasAU/stack/commit/529fa984cccab50ba88cf22c69431e9f5f927f8a) Thanks [@borisno2](https://github.com/borisno2)! - Preserve host-added `datasource` keys (e.g. `shadowDatabaseUrl`) in `prisma.config.ts` across `generate` runs instead of overwriting the block wholesale.

- Updated dependencies [[`0bcfb4a`](https://github.com/OpenSaasAU/stack/commit/0bcfb4a6f1183ee75017bee73566f5aaa3b5408e), [`aec907f`](https://github.com/OpenSaasAU/stack/commit/aec907f29b31ca507831d729182938975ec4b4fa), [`fd64913`](https://github.com/OpenSaasAU/stack/commit/fd64913ac65ed60440eaee210a34a6f8e3824c21)]:
  - @opensaas/stack-core@0.28.0

## 0.27.1

### Patch Changes

- Updated dependencies [[`1bd4f12`](https://github.com/OpenSaasAU/stack/commit/1bd4f1258f9b3ac77ca048ac657ee31b0299821f)]:
  - @opensaas/stack-core@0.27.1

## 0.27.0

### Patch Changes

- [#664](https://github.com/OpenSaasAU/stack/pull/664) [`37838ef`](https://github.com/OpenSaasAU/stack/commit/37838efbf726b27baa5e1da448d44223c6953e3f) Thanks [@borisno2](https://github.com/borisno2)! - Upgrade TypeScript to v7. `typescript` now resolves to the `@typescript/typescript6` compatibility shim (keeping the classic compiler API available for `typescript-eslint` and Next.js's build-time type-checking, neither of which support TS 7's restructured package yet), while `@typescript-eslint/eslint-plugin` is bumped to 8.63.0 to match. The CLI's Node-build compiler step (ADR-0011) now shells out to `tsc` instead of the removed synchronous `Program` API, using its own pinned native TS 7 binary via a new `@typescript/native` dependency.

- Updated dependencies [[`37838ef`](https://github.com/OpenSaasAU/stack/commit/37838efbf726b27baa5e1da448d44223c6953e3f), [`18c39c8`](https://github.com/OpenSaasAU/stack/commit/18c39c8b8ffc0b0c5c4551385bb67054448e5781), [`9d9c7f8`](https://github.com/OpenSaasAU/stack/commit/9d9c7f8e5afd0b4afb01dc40cb16217f8d675354), [`002e755`](https://github.com/OpenSaasAU/stack/commit/002e755ca405c23127b3c88378955127cc8b3f67), [`a15e566`](https://github.com/OpenSaasAU/stack/commit/a15e5660d736c8ea2d4b804c5ef6891510b2ea3d)]:
  - @opensaas/stack-core@0.27.0

## 0.26.0

### Patch Changes

- Updated dependencies [[`322d5b6`](https://github.com/OpenSaasAU/stack/commit/322d5b64d11c3e3401493511e0c0e3a1fa20e210), [`0be254e`](https://github.com/OpenSaasAU/stack/commit/0be254e2b2e6bbc0c2f168438aea49d2e1cc7f0b)]:
  - @opensaas/stack-core@0.26.0

## 0.25.0

### Minor Changes

- [#606](https://github.com/OpenSaasAU/stack/pull/606) [`801230e`](https://github.com/OpenSaasAU/stack/commit/801230e1a95efc17c8bec46c7094f0b72956f54b) Thanks [@borisno2](https://github.com/borisno2)! - Enforce field-level scalar narrowing at the write call site, and fix `checkbox({ defaultValue: false })` optionality

  The generated `context.db.<list>.create()/update()/createMany()/updateMany()` `data`
  type now narrows scalar fields to their OpenSaaS `getTypeScriptType()` types instead of
  inheriting Prisma's wider input types. Field-level narrowing (e.g. `calendarDay` → `string`)
  is now a genuine compile-time error to violate, not just a runtime validation failure.

  ```ts
  // calendarDay is a `string` end-to-end:
  await context.db.event.create({ data: { startDate: new Date() } })
  //                                                  ^^^^^^^^^^ Type 'Date' is not assignable to type 'string'.
  await context.db.event.create({ data: { startDate: '2026-01-01' } }) // ✅ compiles
  ```

  Relationship nested writes (`connect`/`create`/`connectOrCreate`), unchecked foreign keys
  (e.g. `authorId`), and `decimal`/`json` writes are unaffected: `decimal` still accepts
  `Decimal | number | string` and `json` still accepts Prisma's `JsonNull`/`DbNull` sentinels.

  Also fixes a latent bug where `checkbox({ defaultValue: false })` (and any field with a
  falsy-but-present default) was generated as a required field on create — it is now correctly
  optional.

  Note: this may surface pre-existing type errors in consumer code that passed a `Date` to a
  `calendarDay` field. Such code already failed at runtime; it now fails at compile time. Pass a
  `YYYY-MM-DD` string instead.

- [#609](https://github.com/OpenSaasAU/stack/pull/609) [`1d79fe6`](https://github.com/OpenSaasAU/stack/commit/1d79fe6aad79a3598ebb2ca973d9936757b25c1f) Thanks [@borisno2](https://github.com/borisno2)! - Consolidate nullability between the standalone `{List}CreateInput`/`{List}UpdateInput` exports and the call-site write-`data` override into a single source of truth ([#608](https://github.com/OpenSaasAU/stack/issues/608)).

  The generated types previously described a list's create/update input shape in two places that disagreed on how a nullable scalar was represented: the write-`data` override emitted `name?: string | null` (matching Prisma's nullable-column input) while the standalone `{List}CreateInput`/`{List}UpdateInput` emitted `name?: string`. Both paths now render each scalar member through one shared helper, so a nullable scalar is consistently `name?: T | null` in every input representation. Required scalars stay required, and `decimal`/`json`/relationship/multi-column handling is unchanged.

  This is a non-breaking type refinement, but if you assigned the standalone `{List}CreateInput`/`{List}UpdateInput` types into a stricter local type, a nullable scalar may now be inferred as `T | null`:

  ```typescript
  // A nullable text() field on Post now generates:
  export type PostCreateInput = {
    title: string // required scalar — unchanged
    content?: string | null // nullable scalar — now includes `| null`
  }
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

### Patch Changes

- [#606](https://github.com/OpenSaasAU/stack/pull/606) [`801230e`](https://github.com/OpenSaasAU/stack/commit/801230e1a95efc17c8bec46c7094f0b72956f54b) Thanks [@borisno2](https://github.com/borisno2)! - Remove unused getRelatedListName helper from the types generator (dead code, no behavior change)

- [#591](https://github.com/OpenSaasAU/stack/pull/591) [`c741055`](https://github.com/OpenSaasAU/stack/commit/c74105548aadb9991a4cded3b12d9c1a5b0dcd0c) Thanks [@borisno2](https://github.com/borisno2)! - Fix `tsc` failure in generated `prisma-extensions.ts` for multi-column storage fields in `db: { columns: 'keystone' }` mode. The result extension's `needs` now references the physical part columns (e.g. `image_url`, `image_pathname`, …) derived from the field's `getColumnNames`, instead of the logical field name which has no scalar on the model (previously typed `true` against `never`). This removes the last error forcing `@ts-nocheck` on the generated bundle ([#559](https://github.com/OpenSaasAU/stack/issues/559)).

- Updated dependencies [[`44ec937`](https://github.com/OpenSaasAU/stack/commit/44ec9375baa4dacab4e34b03cbefb27c8aec07c9), [`be9a896`](https://github.com/OpenSaasAU/stack/commit/be9a8965ad6338c279e99cfe3bf24162e63ffb92), [`e39d6e9`](https://github.com/OpenSaasAU/stack/commit/e39d6e9e37be2337c8cf1979053e76877f14296c), [`fadd9db`](https://github.com/OpenSaasAU/stack/commit/fadd9dbd17085f4dd15899371a054ec46f943ce4), [`4f0d407`](https://github.com/OpenSaasAU/stack/commit/4f0d40721feff1a3109647a81fcbe47db5970026), [`e355c05`](https://github.com/OpenSaasAU/stack/commit/e355c05a0787980b997609c4571271ab5c250f36), [`ca4973b`](https://github.com/OpenSaasAU/stack/commit/ca4973b504eadb123d179e8f4d16d6ec8c9f8fc1), [`44ec937`](https://github.com/OpenSaasAU/stack/commit/44ec9375baa4dacab4e34b03cbefb27c8aec07c9), [`ecbf834`](https://github.com/OpenSaasAU/stack/commit/ecbf834059a072c428b0739d6ebcf4c74be8c893), [`a93cebb`](https://github.com/OpenSaasAU/stack/commit/a93cebb5a6ba6550d8cdbb94f010c902ad7e29f1), [`481d6e0`](https://github.com/OpenSaasAU/stack/commit/481d6e00be90b1159b0b30eff015e5079c840158), [`4622b5f`](https://github.com/OpenSaasAU/stack/commit/4622b5fa8fc731e2c8995011f1be0cfe341578da), [`b17ec45`](https://github.com/OpenSaasAU/stack/commit/b17ec45127fe55f02437892e9fd389c67373635a), [`8f98e25`](https://github.com/OpenSaasAU/stack/commit/8f98e25fbef4ec0fc3ff0cba456ff7f2f7ba2ea8)]:
  - @opensaas/stack-core@0.25.0

## 0.24.0

### Minor Changes

- [#553](https://github.com/OpenSaasAU/stack/pull/553) [`7f9b577`](https://github.com/OpenSaasAU/stack/commit/7f9b577678636d3f4d81e614ed022a03c61fe5c6) Thanks [@borisno2](https://github.com/borisno2)! - Emit explicit `.ts` import extensions in the generated `.opensaas` bundle so it's loadable by the host bundler

  The generator now appends an explicit `.ts` extension to every relative import it emits across the Generated bundle — `context.ts`, `types.ts`, `prisma-extensions.ts`, `lists.ts`, the `opensaas.config` import, and the `prisma-client/**` tree references. Previously these specifiers were extensionless (e.g. `import { PrismaClient } from './prisma-client/client'`), which only a TS-aware loader could resolve. A plain Node process or an un-aliased bundler (webpack/Next) failed to resolve the sub-imports, and pushing the bundle out of the compile graph with a `webpackIgnore`d dynamic `import()` meant `next build` never file-traced the `prisma-client/**` subtree into the serverless output.

  With explicit extensions the bundle resolves identically under `tsx`, `vitest`, plain Node type-stripping, esbuild, and webpack/Next without any consumer-side `extensionAlias`, and statically importing it compiles + file-traces under `next build`. This is the default output (no flag). See ADR-0008.

  **Consumer requirement:** the project that type-checks the bundle must set `allowImportingTsExtensions: true` in its tsconfig `compilerOptions`, otherwise the `.ts` specifiers fail the TypeScript step with TS5097. The flag is compatible with Next's `noEmit`, so it slots into the existing `next build` type-check. Projects scaffolded with `create-opensaas-app` get this flag by default.

  Generated output (before → after):

  ```typescript
  // before
  import { PrismaClient } from './prisma-client/client'
  import type { Context } from './types'
  import { prismaExtensions } from './prisma-extensions'
  import configOrPromise from '../opensaas.config'

  // after
  import { PrismaClient } from './prisma-client/client.ts'
  import type { Context } from './types.ts'
  import { prismaExtensions } from './prisma-extensions.ts'
  import configOrPromise from '../opensaas.config.ts'
  ```

  Regenerate with `pnpm generate` to pick up the new extensions. The supported production path is to statically import the bundle (e.g. `import { getContext } from '@/.opensaas/context'`) so the host build traces it — see the deployment guide for the `outputFileTracingIncludes` recipe.

### Patch Changes

- Updated dependencies [[`66496b4`](https://github.com/OpenSaasAU/stack/commit/66496b487bae61f3cdea26fcfcaf605caaaa5520)]:
  - @opensaas/stack-core@0.24.0

## 0.23.0

### Patch Changes

- Updated dependencies [[`da4ba52`](https://github.com/OpenSaasAU/stack/commit/da4ba529161e2c8702e4c62ae1594e300f32cbb1)]:
  - @opensaas/stack-core@0.23.0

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

- [#505](https://github.com/OpenSaasAU/stack/pull/505) [`238966b`](https://github.com/OpenSaasAU/stack/commit/238966b791871247efd9ed2531de73586fb72c35) Thanks [@borisno2](https://github.com/borisno2)! - Surface the canonical Keystone migration guide and the `opensaas-migration` plugin install steps from `opensaas migrate`

  `opensaas migrate` now prints the published Keystone → stack guide URL and how to install the `opensaas-migration` Claude Code plugin (its skills and commands). The same pointers are available via `opensaas migrate --help` without running a migration. The CLI links to the canonical guide rather than embedding its text.

  ```bash
  # Both surface the guide URL + plugin install steps
  opensaas migrate
  opensaas migrate --help
  ```

  Output points at:
  - Guide: https://stack.opensaas.au/docs/guides/migrating-from-keystone
  - Plugin (automatic): `npx @opensaas/stack-cli migrate --with-ai`
  - Plugin (manual, inside Claude Code):
    - `/plugin marketplace add OpenSaasAU/stack`
    - `/plugin install opensaas-migration@opensaas-stack-marketplace`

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

- [#510](https://github.com/OpenSaasAU/stack/pull/510) [`4ce9284`](https://github.com/OpenSaasAU/stack/commit/4ce92845d272474dc15360edd12f31929a40521a) Thanks [@borisno2](https://github.com/borisno2)! - Singleton lists now emit a bare `id Int @id` (no `@default(1)`) to match Keystone 6, so singletons reach Schema parity from config alone instead of needing `extendPrismaSchema` to strip the column default (see ADR-0004).

  ```ts
  lists: {
    Settings: list({
      isSingleton: true,
      fields: { siteName: text() },
    }),
  }
  ```

  Generated Prisma schema:

  ```prisma
  model Settings {
    id        Int      @id
    siteName  String
  }
  ```

  Non-singleton lists are unaffected and continue to emit `id String @id @default(cuid())`.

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

- [#526](https://github.com/OpenSaasAU/stack/pull/526) [`a09103a`](https://github.com/OpenSaasAU/stack/commit/a09103afcb471575ebbfe09a439168375d474bac) Thanks [@borisno2](https://github.com/borisno2)! - Fix migration introspectors mapping Prisma/Keystone Float columns to the non-existent `float()` builder; they now map to `decimal()` and warn about the Float→Decimal type change.

- [#519](https://github.com/OpenSaasAU/stack/pull/519) [`abf350d`](https://github.com/OpenSaasAU/stack/commit/abf350d93150c0db6ad72e2bef4610ea68e9ec22) Thanks [@borisno2](https://github.com/borisno2)! - Fix multi-schema P1012: models without `db.schema` now default to `@@schema("public")` instead of emitting no `@@schema` (mirrors the enum default). Greenfield output is unchanged.

- [#512](https://github.com/OpenSaasAU/stack/pull/512) [`31a3129`](https://github.com/OpenSaasAU/stack/commit/31a31293c36e7633d9d576c8679d3a5a6788b089) Thanks [@borisno2](https://github.com/borisno2)! - Fix multi-schema mode (db.schemas): emit @@schema on generated native enum blocks so an enum-backed select() no longer produces an invalid schema (P1012). Enums inherit their owning model's schema, defaulting to public; greenfield output is unchanged.

- [#507](https://github.com/OpenSaasAU/stack/pull/507) [`fa8d6b4`](https://github.com/OpenSaasAU/stack/commit/fa8d6b43f0261176cb36d4f52b912655b21bdd07) Thanks [@borisno2](https://github.com/borisno2)! - Fix stale migration guide link in the MCP migration wizard's config-generation failure message; it now reuses the canonical `MIGRATION_GUIDE_URL` (`https://stack.opensaas.au/docs/guides/migrating-from-keystone`) instead of the old 404 path.

- Updated dependencies [[`be4181a`](https://github.com/OpenSaasAU/stack/commit/be4181ada3f2d6386052df4d4869ad150d360f89), [`dc51f23`](https://github.com/OpenSaasAU/stack/commit/dc51f237323ee53a705c4b9831dd8db85efd9bc1), [`309c666`](https://github.com/OpenSaasAU/stack/commit/309c666388b71e2bfbe16b7da3ee0f923b3bf716), [`696f5c0`](https://github.com/OpenSaasAU/stack/commit/696f5c08c37d4a18107e48cb6b360c9492c7425c), [`696f5c0`](https://github.com/OpenSaasAU/stack/commit/696f5c08c37d4a18107e48cb6b360c9492c7425c), [`f9e0505`](https://github.com/OpenSaasAU/stack/commit/f9e05053c75c76781751d5d9e5d1ed5cd9be635f), [`d152203`](https://github.com/OpenSaasAU/stack/commit/d1522035e21b6ad7ad1b89b05264c54c13dadcf1), [`e30f6a1`](https://github.com/OpenSaasAU/stack/commit/e30f6a1ef69dc65ae68b37539fa74c3f97823cfd), [`f471e3c`](https://github.com/OpenSaasAU/stack/commit/f471e3c95eee2254ac9fde04adc8c5693240e293), [`acb6100`](https://github.com/OpenSaasAU/stack/commit/acb6100a078aca29e94a82ebe607d2d4f8683af2), [`593390c`](https://github.com/OpenSaasAU/stack/commit/593390c57d9844ca7ada8f45b340c849f1d8d647)]:
  - @opensaas/stack-core@0.22.0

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

- [#456](https://github.com/OpenSaasAU/stack/pull/456) [`8470d3e`](https://github.com/OpenSaasAU/stack/commit/8470d3e00d7c8cc62a2f773c82dc00fbd1672cd8) Thanks [@borisno2](https://github.com/borisno2)! - Generate a `prisma.config.ts` datasource that supports the production `prisma migrate` workflow.

  The generated datasource URL now prefers `DIRECT_DATABASE_URL` and falls back to `DATABASE_URL`, so migrations can use a direct (non-pooled) connection on serverless Postgres (e.g. Neon) while the running app connects through the pooled `DATABASE_URL`. Local SQLite is unaffected: with `DIRECT_DATABASE_URL` unset, the expression resolves to `DATABASE_URL`.

  ```typescript
  // generated prisma.config.ts
  import 'dotenv/config'
  import { defineConfig } from 'prisma/config'

  // Returns undefined for missing vars so the `??` fallback can take effect.
  const env = (name: string): string | undefined => process.env[name]

  export default defineConfig({
    schema: 'prisma',
    datasource: {
      url: env('DIRECT_DATABASE_URL') ?? env('DATABASE_URL'),
    },
  })
  ```

  To use a direct connection for migrations on serverless Postgres, set `DIRECT_DATABASE_URL` in your environment; `prisma migrate dev` / `prisma migrate deploy` will use it. See ADR-0003.

### Patch Changes

- [#441](https://github.com/OpenSaasAU/stack/pull/441) [`bc20bf4`](https://github.com/OpenSaasAU/stack/commit/bc20bf447cf724bd0ee153ea9a69d54cc26a6bb2) Thanks [@borisno2](https://github.com/borisno2)! - Validate field self-containment at config load instead of failing deep in generation

  Core now exports `validateFieldConfig(field, fieldKey, listKey?)` and `validateConfigFields(config)` (plus the `FieldConfigValidationError` type). They check each field implements its generation contract — `getPrismaType`, `getTypeScriptType`, and `getZodSchema` (or `getPrismaRelation` for relationships; virtual fields skip `getPrismaType`) — and return structured per-field errors. `opensaas generate` runs this first and fails fast with a clear message naming the list, field, and missing method, rather than throwing an opaque stack trace mid-generation.

- [#428](https://github.com/OpenSaasAU/stack/pull/428) [`50371ea`](https://github.com/OpenSaasAU/stack/commit/50371ea3dd134f6b3718f347fed2c0d3b7dc63ce) Thanks [@borisno2](https://github.com/borisno2)! - Fix outdated SQLite adapter guidance to match the installed `@prisma/adapter-better-sqlite3` API (`PrismaBetterSqlite3` constructed with `{ url }`), so copied examples actually run. Updates the CLI "missing adapter" error message and the migration config it generates, plus the `prismaClientConstructor` JSDoc example.

- [#415](https://github.com/OpenSaasAU/stack/pull/415) [`8980ff3`](https://github.com/OpenSaasAU/stack/commit/8980ff36ffb0879d8f4409740493dd940572cc9d) Thanks [@borisno2](https://github.com/borisno2)! - Emit `BaseFieldConfig` from `@opensaas/stack-core/extend` in generated `.opensaas/lists.ts`

  The lists generator falls back to `BaseFieldConfig` for field types it doesn't
  map explicitly (e.g. plugin-contributed fields like `embedding`, and the
  `calendarDay`/`decimal` built-ins). That symbol now lives on the `/extend`
  authoring entry point, so generated code imports it from there instead of the
  root, fixing a `has no exported member 'BaseFieldConfig'` type error.

- [#414](https://github.com/OpenSaasAU/stack/pull/414) [`f03e5ac`](https://github.com/OpenSaasAU/stack/commit/f03e5ac32d5a38ef31c895b200b1a4f7a5e50c9c) Thanks [@borisno2](https://github.com/borisno2)! - Fix docs to use the canonical `authPlugin()`/`ragPlugin()` config pattern instead of the non-existent `withAuth()`/`authConfig()`/`withRAG()`/`ragConfig()` wrappers

- [#397](https://github.com/OpenSaasAU/stack/pull/397) [`8e394ab`](https://github.com/OpenSaasAU/stack/commit/8e394abe9df2da53ba23b93836853516bb4e25d5) Thanks [@borisno2](https://github.com/borisno2)! - Move relationship Prisma schema generation into the relationship field builder

  The relationship field now exposes a `getPrismaRelation()` method that returns its complete Prisma schema contribution (FK line, relation line, synthetic back-relation). The Prisma generator delegates to this method instead of special-casing relationships, keeping it a neutral coordinator. Generated schemas are unchanged.

- Updated dependencies [[`8980ff3`](https://github.com/OpenSaasAU/stack/commit/8980ff36ffb0879d8f4409740493dd940572cc9d), [`841a836`](https://github.com/OpenSaasAU/stack/commit/841a836494e2647f390ae19a8c4121d38ebd2fa4), [`bc20bf4`](https://github.com/OpenSaasAU/stack/commit/bc20bf447cf724bd0ee153ea9a69d54cc26a6bb2), [`50371ea`](https://github.com/OpenSaasAU/stack/commit/50371ea3dd134f6b3718f347fed2c0d3b7dc63ce), [`70b4f53`](https://github.com/OpenSaasAU/stack/commit/70b4f538d380bbf546af50a985d29b48a71d3b4d), [`8e394ab`](https://github.com/OpenSaasAU/stack/commit/8e394abe9df2da53ba23b93836853516bb4e25d5), [`d3fdf2a`](https://github.com/OpenSaasAU/stack/commit/d3fdf2a2e5374302bc7fe1fe814cb0f567a349df), [`0f9c644`](https://github.com/OpenSaasAU/stack/commit/0f9c644a115ad747e338e6138b4762b4a48a9144), [`96258b0`](https://github.com/OpenSaasAU/stack/commit/96258b00bb762d9e38cfb83eacae65ce670b161f), [`898e477`](https://github.com/OpenSaasAU/stack/commit/898e47747abc02e457a54e2a78939450d16da5fb), [`29966b2`](https://github.com/OpenSaasAU/stack/commit/29966b23597199bcf4233298b1d0de6401b91acd)]:
  - @opensaas/stack-core@0.21.0

## 0.20.1

### Patch Changes

- [#386](https://github.com/OpenSaasAU/stack/pull/386) [`fcb04d6`](https://github.com/OpenSaasAU/stack/commit/fcb04d6916ab5451080cface330431866b52826c) Thanks [@borisno2](https://github.com/borisno2)! - Fix missing `query` parameter in generated `FindManyArgs` and `FindUniqueArgs` types

  Passing a fragment to `context.db.post.findMany({ query: fragment })` or `context.db.post.findUnique({ where: { id }, query: fragment })` no longer produces a TypeScript error. The generator now emits `query?: Fragment<PostOutput, FieldSelection<PostOutput>>` in the relevant args types.

- [#384](https://github.com/OpenSaasAU/stack/pull/384) [`6b7284a`](https://github.com/OpenSaasAU/stack/commit/6b7284adc828d115aeb25416db45d2be1e68f828) Thanks [@borisno2](https://github.com/borisno2)! - Fix virtual fields typed as `never` when mixed with relation fields in `select` or when using `include`

- Updated dependencies []:
  - @opensaas/stack-core@0.20.1

## 0.20.0

### Patch Changes

- Updated dependencies [[`28be231`](https://github.com/OpenSaasAU/stack/commit/28be23183bc7a9a072f86b3b7286c9c2109fdb11)]:
  - @opensaas/stack-core@0.20.0

## 0.19.1

### Patch Changes

- [#356](https://github.com/OpenSaasAU/stack/pull/356) [`6d771d1`](https://github.com/OpenSaasAU/stack/commit/6d771d11750eb4454b263b3db5bb1b44615be454) Thanks [@borisno2](https://github.com/borisno2)! - Fix regression where list-only many-to-many relationships no longer generated synthetic back-reference fields on the target model, causing Prisma schema validation errors

- Updated dependencies []:
  - @opensaas/stack-core@0.19.1

## 0.19.0

### Minor Changes

- [#346](https://github.com/OpenSaasAU/stack/pull/346) [`aa5edec`](https://github.com/OpenSaasAU/stack/commit/aa5edecfbd2fc2dcab67479088d4c6ff2dd24600) Thanks [@borisno2](https://github.com/borisno2)! - Improve KeystoneJS migration guidance for virtual fields and context.graphql patterns

  The Keystone migration guide now covers two areas that require changes beyond a simple import swap:

  **Virtual fields** — detected automatically; the generated guide shows how to replace `graphql.field({ resolve })` with `hooks: { resolveOutput }` and a `type` declaration:

  ```diff
  - fullName: virtual({
  -   field: graphql.field({
  -     type: graphql.String,
  -     resolve: (item) => `${item.firstName} ${item.lastName}`,
  -   }),
  - })
  + fullName: virtual({
  +   type: 'string',
  +   hooks: {
  +     resolveOutput: ({ item }) => `${item.firstName} ${item.lastName}`,
  +   },
  + })
  ```

  **context.graphql calls** — the guide now includes a step showing how to replace `context.graphql.run()` and `context.query.*` with `context.db.{listName}.{method}()`:

  ```diff
  - const { posts } = await context.graphql.run({
  -   query: `query { posts(where: { status: { equals: published } }) { id title } }`,
  - })
  + const posts = await context.db.post.findMany({
  +   where: { status: { equals: 'published' } },
  + })
  ```

  The introspector warning for virtual fields is also updated to give clearer guidance.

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

- [#342](https://github.com/OpenSaasAU/stack/pull/342) [`94b0df6`](https://github.com/OpenSaasAU/stack/commit/94b0df65c860348441200d914dbf37bda3bd25cf) Thanks [@borisno2](https://github.com/borisno2)! - Improve KeystoneJS migration agent with side-by-side examples and targeted update guidance

  The Keystone migration wizard and agent now produce a targeted migration guide instead of
  regenerating the entire config. Since Keystone and OpenSaaS Stack share the same
  `list()`/field/hook/access API, only imports, the database adapter config, and auth setup
  need to change.

  Key improvements:
  - The migration agent prompt now includes side-by-side Keystone vs OpenSaaS examples for
    config structure, imports, access control, hooks, auth, and many-to-many join tables
  - The wizard uses a minimal fast-path for Keystone projects (just 3 questions: db provider,
    auth, auth methods) instead of the full question flow
  - The generator produces a diff-style migration guide for Keystone showing exactly what to
    change, rather than regenerating list definitions the user already has
  - Many-to-many join table naming is now surfaced automatically when M2M relations are
    detected, with `joinTableNaming: 'keystone'` guidance to preserve existing data

### Patch Changes

- [#345](https://github.com/OpenSaasAU/stack/pull/345) [`c815d2f`](https://github.com/OpenSaasAU/stack/commit/c815d2f02a81b16189e8eea0e635ea1aa0a1d6ec) Thanks [@borisno2](https://github.com/borisno2)! - Fix `migrate --with-ai` generating `path` instead of `repo` in Claude marketplace settings

- [#345](https://github.com/OpenSaasAU/stack/pull/345) [`c815d2f`](https://github.com/OpenSaasAU/stack/commit/c815d2f02a81b16189e8eea0e635ea1aa0a1d6ec) Thanks [@borisno2](https://github.com/borisno2)! - Fix broken migration guide URL in `migrate` console output (missing `/docs` prefix)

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

- [#344](https://github.com/OpenSaasAU/stack/pull/344) [`c259030`](https://github.com/OpenSaasAU/stack/commit/c259030dab3cdc641a9f40dd21746a1bd46fb76d) Thanks [@borisno2](https://github.com/borisno2)! - Fix updatedAt field to include @default(now()) in generated Prisma schema to prevent migration failures on databases with existing data

- Updated dependencies [[`bd41b1e`](https://github.com/OpenSaasAU/stack/commit/bd41b1e75b78c2e9748422352e6a500ed26df4e9), [`28f2834`](https://github.com/OpenSaasAU/stack/commit/28f2834b199b93200c74cefb1594ba3704f0a839), [`5410cb6`](https://github.com/OpenSaasAU/stack/commit/5410cb604198e087762e39c8aec87fe3736d8c01)]:
  - @opensaas/stack-core@0.19.0

## 0.18.2

### Patch Changes

- Updated dependencies [[`0b0f322`](https://github.com/OpenSaasAU/stack/commit/0b0f3223e3703014164d49c8f3b455752a6468c1)]:
  - @opensaas/stack-core@0.18.2

## 0.18.1

### Patch Changes

- Updated dependencies [[`3f59454`](https://github.com/OpenSaasAU/stack/commit/3f59454e03976f7ff4f401c661624d1934910a17)]:
  - @opensaas/stack-core@0.18.1

## 0.18.0

### Minor Changes

- [#324](https://github.com/OpenSaasAU/stack/pull/324) [`a05db98`](https://github.com/OpenSaasAU/stack/commit/a05db983f1579038c0542b13e4438496022c1ac1) Thanks [@borisno2](https://github.com/borisno2)! - Add `createMany` and `updateMany` types to generated type definitions

  The type generator now includes properly typed `createMany` and `updateMany` methods in the `CustomDB` type, matching the implementation added in PR #315.

  ```typescript
  // createMany - bulk create with full type safety
  const posts = await context.db.post.createMany({
    data: [
      { title: 'Post 1', content: 'Content 1' },
      { title: 'Post 2', content: 'Content 2' },
    ],
    select: { id: true, title: true },
  })

  // updateMany - bulk update with where filter
  const updated = await context.db.post.updateMany({
    where: { status: 'draft' },
    data: { status: 'published' },
  })
  ```

  Also fixes hook types to use locally defined `BaseContext` instead of importing `AccessContext` from core, giving hooks access to the properly typed `CustomDB` with virtual fields and all operations.

### Patch Changes

- Updated dependencies []:
  - @opensaas/stack-core@0.18.0

## 0.17.0

### Minor Changes

- [#322](https://github.com/OpenSaasAU/stack/pull/322) [`9032dca`](https://github.com/OpenSaasAU/stack/commit/9032dca163bcaa51d3b2386a8e76b28e6c712cbb) Thanks [@borisno2](https://github.com/borisno2)! - Add BaseContext type for shared services between hooks and server actions

  The type generator now exports a `BaseContext` type that contains only the core context properties (`db`, `session`, `storage`, `plugins`, `_isSudo`). This allows services to accept a base context type that works with both:
  - **Field hooks** (which receive `AccessContext`)
  - **Server actions** (which receive full `Context`)

  Previously, services had to choose between accepting `Context` (incompatible with hooks) or using type assertions. Now you can write services that work in both contexts:

  ```typescript
  // In your generated .opensaas/types.ts, you'll now have both:
  export type BaseContext<TSession extends OpensaasSession = OpensaasSession> = {
    db: CustomDB
    session: TSession
    // ... other base properties
  }

  export type Context<TSession extends OpensaasSession = OpensaasSession> =
    BaseContext<TSession> & {
      serverAction: (props: ServerActionProps) => Promise<unknown>
      sudo: () => Context<TSession>
    }
  ```

  **Usage example:**

  ```typescript
  // Service that works with both hooks and server actions
  export class ScheduleService {
    private context: BaseContext // ✅ Accepts BaseContext instead of Context

    constructor(context: BaseContext) {
      this.context = context
    }

    async checkConflicts(userId: string) {
      // Only uses db and session - works everywhere
      return this.context.db.schedule.findMany({
        where: { userId },
      })
    }
  }

  // Factory function
  export function createScheduleService(context: BaseContext): ScheduleService {
    return new ScheduleService(context)
  }

  // ✅ Works in field hooks
  fields: {
    schedule: relationship({
      ref: 'Schedule',
      hooks: {
        validateInput: async ({ context, addValidationError }) => {
          const service = createScheduleService(context) // No type error!
          const hasConflict = await service.checkConflicts(userId)
          if (hasConflict) {
            addValidationError('Schedule conflict detected')
          }
        },
      },
    })
  }

  // ✅ Also works in server actions
  export async function checkSchedule(context: Context, userId: string) {
    const service = createScheduleService(context) // Also works!
    return service.checkConflicts(userId)
  }
  ```

  This resolves the type incompatibility issue where services needed to use type assertions or duplicate code to work in both hooks and server actions.

- [#323](https://github.com/OpenSaasAU/stack/pull/323) [`247a259`](https://github.com/OpenSaasAU/stack/commit/247a2590f699b0e27b3661942295064d640e225f) Thanks [@borisno2](https://github.com/borisno2)! - Add full Prisma filter operator support to WhereInput types

  The generated `WhereInput` types now expose all of Prisma's filter operators instead of just `equals` and `not`. This resolves GitHub issue #318.

  **String fields** now support:

  ```typescript
  const where: PostWhereInput = {
    title: {
      contains: 'search',
      startsWith: 'Hello',
      endsWith: '!',
      in: ['Post 1', 'Post 2'],
      notIn: ['Spam'],
      mode: 'insensitive', // case-insensitive search
    },
  }
  ```

  **Number fields** now support:

  ```typescript
  const where: PostWhereInput = {
    viewCount: {
      gte: 100, // greater than or equal
      lte: 1000, // less than or equal
      gt: 50, // greater than
      lt: 500, // less than
      in: [10, 20, 30],
      notIn: [0],
    },
  }
  ```

  **DateTime fields** now support:

  ```typescript
  const where: PostWhereInput = {
    publishDate: {
      gte: new Date('2024-01-01'),
      lte: new Date('2024-12-31'),
    },
  }
  ```

  **Boolean operators** now match Prisma's structure:

  ```typescript
  const where: PostWhereInput = {
    // AND can be single object OR array
    AND: { status: { equals: 'published' } },
    // OR is array-only
    OR: [{ status: { in: ['published', 'draft'] } }, { title: { contains: 'important' } }],
    // NOT can be single object OR array
    NOT: { status: { equals: 'archived' } },
  }
  ```

  No migration required - this change is fully backward compatible. Existing code using `equals` and `not` will continue to work.

### Patch Changes

- [#317](https://github.com/OpenSaasAU/stack/pull/317) [`69b7af6`](https://github.com/OpenSaasAU/stack/commit/69b7af631c784e7ca0fbe4d1c3979b12fc8c9afe) Thanks [@borisno2](https://github.com/borisno2)! - Fix synthetic field generation for one-sided relationships when using joinTableNaming: 'keystone'

- [#321](https://github.com/OpenSaasAU/stack/pull/321) [`834d437`](https://github.com/OpenSaasAU/stack/commit/834d437ab47f6246d58f1aa005847321796bfdc3) Thanks [@borisno2](https://github.com/borisno2)! - Fix select type narrowing to properly include virtual fields and nested relations in query results

- Updated dependencies [[`538bc20`](https://github.com/OpenSaasAU/stack/commit/538bc20698b7d0f3c6600741f4553306008dec64)]:
  - @opensaas/stack-core@0.17.0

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

### Patch Changes

- [#314](https://github.com/OpenSaasAU/stack/pull/314) [`c6b66e2`](https://github.com/OpenSaasAU/stack/commit/c6b66e229a6e16838cf5833e973e5060379aa874) Thanks [@borisno2](https://github.com/borisno2)! - Fix TypeScript errors when selecting virtual fields on nested relationships

- Updated dependencies [[`85b067b`](https://github.com/OpenSaasAU/stack/commit/85b067b2d10bddaffccf519025aeae2dbc00fa85)]:
  - @opensaas/stack-core@0.16.0

## 0.15.0

### Minor Changes

- [#306](https://github.com/OpenSaasAU/stack/pull/306) [`e7b3542`](https://github.com/OpenSaasAU/stack/commit/e7b354246e40c6d91c459a50791f6eef12f9521d) Thanks [@borisno2](https://github.com/borisno2)! - Add GetPayload helper types for virtual fields

  Virtual fields are now fully type-safe in Prisma select queries. The type generator now creates `{ListName}GetPayload<T>` helper types that conditionally include virtual fields based on selection.

  Before this change, virtual fields were not recognized in Prisma select types:

  ```typescript
  import { Prisma } from '@/.opensaas/prisma-client/client'

  const select = {
    id: true,
    age: true, // ❌ TS Error: 'age' does not exist in type 'StudentSelect'
  } satisfies Prisma.StudentSelect
  ```

  After this change, you can use the generated types from `.opensaas/types`:

  ```typescript
  import { StudentSelect, StudentGetPayload } from '@/.opensaas/types'

  const studentSelect = {
    id: true,
    firstName: true,
    age: true, // ✅ Virtual field - fully typed!
  } satisfies StudentSelect

  type StudentDetail = StudentGetPayload<{ select: typeof studentSelect }>
  // ✅ StudentDetail includes: { id: string, firstName: string, age: number }
  ```

  The helper type only includes virtual fields that are explicitly selected:

  ```typescript
  const basicSelect = {
    id: true,
    firstName: true,
    // age NOT selected
  } satisfies StudentSelect

  type BasicStudent = StudentGetPayload<{ select: typeof basicSelect }>
  // ✅ BasicStudent includes: { id: string, firstName: string }
  // age is NOT included
  ```

  No migration needed - this is purely additive. Existing code continues to work, and you can adopt the new types incrementally by:
  1. Running `pnpm generate` to regenerate types
  2. Importing from `.opensaas/types` instead of `@/.opensaas/prisma-client/client`
  3. Using `{ListName}Select` and `{ListName}GetPayload<T>` for type-safe virtual field queries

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

### Patch Changes

- Updated dependencies [[`19f04b1`](https://github.com/OpenSaasAU/stack/commit/19f04b1c5e0b172257936c366bd28d56aa825a24)]:
  - @opensaas/stack-core@0.15.0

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

- [#294](https://github.com/OpenSaasAU/stack/pull/294) [`fdda49d`](https://github.com/OpenSaasAU/stack/commit/fdda49dfb63feaa37d01c0c0bf2f79df8be8ae9e) Thanks [@{](https://github.com/{), [@{](https://github.com/{), [@{](https://github.com/{)! - Add relationship field support to WhereInput types

  Generated WhereInput types now include relationship fields, enabling access control filters that traverse relationships:

  ```typescript
  // One-to-many relationships use some/every/none
  const userFilter: UserWhereInput = {
    posts: {
      some: {
        status: { equals: 'published' },
      },
    },
  }

  // Many-to-one relationships use direct nesting
  const postFilter: PostWhereInput = {

      email: { equals: 'user@example.com' },
    },
  }

  // Complex nested filters are now possible
  const complexFilter: PostWhereInput = {
    AND: [
      { status: { equals: 'published' } },
      {

          posts: {
            some: { status: { equals: 'published' } },
          },
        },
      },
    ],
  }
  ```

  This enables common access control patterns like filtering students by their account's user:

  ```typescript
  export function studentFilter({ session }: { session: Session | null }): StudentWhereInput {
    return {
      account: {
   id: { equals: session?.userId } },
      },
    }
  }
  ```

- [#296](https://github.com/OpenSaasAU/stack/pull/296) [`71584da`](https://github.com/OpenSaasAU/stack/commit/71584da61b89e66685d7e1b7c3e22adaa57b7490) Thanks [@borisno2](https://github.com/borisno2)! - Add Select and Include types with virtual field support

  Virtual fields are now included in generated Select and Include types, enabling proper TypeScript type checking when selecting virtual fields:

  ```typescript
  import type { UserSelect } from '@/.opensaas/types'

  // Before: This would cause a type error
  const select = {
    id: true,
    name: true,
    displayName: true, // Error: 'displayName' does not exist in Prisma.UserSelect
  } satisfies Prisma.UserSelect

  // After: Virtual fields work correctly
  const select = {
    id: true,
    name: true,
    displayName: true, // ✓ Works! Virtual field is included in UserSelect
  } satisfies UserSelect
  ```

  For lists without virtual fields, the generated types simply re-export Prisma's types:

  ```typescript
  export type PostSelect = Prisma.PostSelect
  export type PostInclude = Prisma.PostInclude
  ```

  For lists with virtual fields, the types extend Prisma's types:

  ```typescript
  export type UserSelect = Prisma.UserSelect & {
    displayName?: boolean
  }
  ```

  This resolves the issue where virtual fields couldn't be used in select/include objects with the `satisfies` operator.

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

### Patch Changes

- Updated dependencies [[`5f1bfb5`](https://github.com/OpenSaasAU/stack/commit/5f1bfb5d286b3b43c61fceeae6d78588c126d488), [`6f8d37a`](https://github.com/OpenSaasAU/stack/commit/6f8d37a0761d50b9b9b707f26b39176304428770), [`ed25cc5`](https://github.com/OpenSaasAU/stack/commit/ed25cc5aba43709d40ad256c982364ca8a8b0f2e), [`c2263d2`](https://github.com/OpenSaasAU/stack/commit/c2263d21cc7a4eaffc0b06af04eb7b3a1a3ce437), [`0c66ebc`](https://github.com/OpenSaasAU/stack/commit/0c66ebc4492fac47f2028569b080d496328c18bf)]:
  - @opensaas/stack-core@0.14.0

## 0.13.0

### Patch Changes

- Updated dependencies [[`b979df4`](https://github.com/OpenSaasAU/stack/commit/b979df458ea39ce763dd92aa212fc70be207c416)]:
  - @opensaas/stack-core@0.13.0

## 0.12.1

### Patch Changes

- [#279](https://github.com/OpenSaasAU/stack/pull/279) [`da903a2`](https://github.com/OpenSaasAU/stack/commit/da903a2024993348944017b30155a693c276a53a) Thanks [@borisno2](https://github.com/borisno2)! - make prisma config point to prisma folder

- Updated dependencies []:
  - @opensaas/stack-core@0.12.1

## 0.12.0

### Minor Changes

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

### Patch Changes

- Updated dependencies [[`152e3bc`](https://github.com/OpenSaasAU/stack/commit/152e3bc7e7c703ad981ad54d32f5f7251233e66d), [`02e9ab1`](https://github.com/OpenSaasAU/stack/commit/02e9ab1578741e9fd32cbc3a7938c66002c4d5f6)]:
  - @opensaas/stack-core@0.12.0

## 0.11.0

### Minor Changes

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

- [#265](https://github.com/OpenSaasAU/stack/pull/265) [`27a211d`](https://github.com/OpenSaasAU/stack/commit/27a211dbb8c9c3d462cdc8cf2c717386b76548b6) Thanks [@borisno2](https://github.com/borisno2)! - Add automatic Prisma schema formatting after generation

  The `opensaas generate` command now automatically runs `prisma format` after generating the schema file. This ensures consistent formatting of the generated `prisma/schema.prisma` file.

  The formatting step is non-critical - if it fails (e.g., due to missing environment variables or network issues), generation will continue with a warning instead of failing.

  No action required - formatting happens automatically during `pnpm generate`.

### Patch Changes

- Updated dependencies [[`ec53708`](https://github.com/OpenSaasAU/stack/commit/ec53708898579dcc7de80eb9fc9a3a99c45367c9), [`8a476a5`](https://github.com/OpenSaasAU/stack/commit/8a476a563761f3b268ad43269058267871e43b73), [`bbe7f05`](https://github.com/OpenSaasAU/stack/commit/bbe7f051428013b327cbadc5fda7920d5885a6bc), [`ba9bfa8`](https://github.com/OpenSaasAU/stack/commit/ba9bfa80e88f125d00d621e3b7fe8e39ffaeb145), [`38337cc`](https://github.com/OpenSaasAU/stack/commit/38337ccc17a9c3e78b3767bf2422d0ca9ea16230)]:
  - @opensaas/stack-core@0.11.0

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

### Patch Changes

- Updated dependencies [[`9aa5d8f`](https://github.com/OpenSaasAU/stack/commit/9aa5d8f60578abfdf7c36f3460b61b2fcfea6066)]:
  - @opensaas/stack-core@0.10.0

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

### Patch Changes

- Updated dependencies [[`8489a01`](https://github.com/OpenSaasAU/stack/commit/8489a01623fa61c1590509b88fee40071a18b0ca)]:
  - @opensaas/stack-core@0.9.0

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

### Patch Changes

- Updated dependencies [[`595aa82`](https://github.com/OpenSaasAU/stack/commit/595aa82ccd93e11454b2a70cbd90e5ace2bb5ae3)]:
  - @opensaas/stack-core@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [[`6717469`](https://github.com/OpenSaasAU/stack/commit/6717469344f08e1250fed8342a05dd4b08208e92)]:
  - @opensaas/stack-core@0.7.0

## 0.6.2

### Patch Changes

- [#227](https://github.com/OpenSaasAU/stack/pull/227) [`6d7c1a2`](https://github.com/OpenSaasAU/stack/commit/6d7c1a2aee112c3b60588f89bcabd8aeb28886f0) Thanks [@borisno2](https://github.com/borisno2)! - Fix Claude settings format in migrate command to use object for enabledPlugins and path for GitHub marketplace source

- Updated dependencies []:
  - @opensaas/stack-core@0.6.2

## 0.6.1

### Patch Changes

- [#224](https://github.com/OpenSaasAU/stack/pull/224) [`d90b8c0`](https://github.com/OpenSaasAU/stack/commit/d90b8c00ec3b94683e2be8fa80e7ae497c71ae7a) Thanks [@borisno2](https://github.com/borisno2)! - Migrate plugin installation to marketplace architecture, removing need for separate .mcp.json file

- Updated dependencies []:
  - @opensaas/stack-core@0.6.1

## 0.6.0

### Minor Changes

- [#223](https://github.com/OpenSaasAU/stack/pull/223) [`7f7270e`](https://github.com/OpenSaasAU/stack/commit/7f7270e5fa8e7ba6df4d4dedb9dfa1351756312a) Thanks [@borisno2](https://github.com/borisno2)! - Migrate AI migration assistant to Claude Code plugin system

  The `opensaas migrate --with-ai` command now uses a Claude Code plugin instead of writing templated files to the user's `.claude/` directory. This provides several benefits:

  **What changed:**
  - Migration assistant is now distributed as a plugin within `@opensaas/stack-cli`
  - CLI writes project metadata to `.claude/opensaas-project.json` instead of templated files
  - Plugin is automatically configured in `.claude/settings.json`

  **Benefits:**
  - Migration assistant content can be updated by upgrading `@opensaas/stack-cli`
  - Cleaner separation between generic content and project-specific data
  - Easier to maintain and update migration logic

  **Usage remains the same:**

  ```bash
  npx @opensaas/stack-cli migrate --with-ai
  ```

  Then open the project in Claude Code and ask: "Help me migrate to OpenSaaS Stack"

  The migration assistant agent will read your project metadata and guide you through the migration wizard as before.

### Patch Changes

- [#219](https://github.com/OpenSaasAU/stack/pull/219) [`f2d78e5`](https://github.com/OpenSaasAU/stack/commit/f2d78e5946c28be0b9ae61dae76ee2534b9a4efc) Thanks [@borisno2](https://github.com/borisno2)! - Fix MCP configuration and add agent/skill support to migration wizard

  **MCP Configuration:**
  - Fixed MCP server configuration to use correct `.mcp.json` format at project root
  - Added `type: 'stdio'` field and proper structure
  - Added `-y` flag to npx command for auto-accepting prompts

  **Migration Assistant Agent:**
  - Added required YAML frontmatter with `name`, `description`, `model`, and `skills` fields
  - Agent is now properly discoverable by Claude Code
  - Auto-loads the `opensaas-migration` skill for expert knowledge

  **Migration Skill:**
  - Created comprehensive `opensaas-migration` skill with migration guidance
  - Includes access control patterns, field type mappings, database configs
  - Provides migration checklist and best practices
  - Stored in `.claude/skills/opensaas-migration/SKILL.md`

  When users run `opensaas migrate --with-ai`, they now get a fully configured Claude Code environment with agents, skills, and MCP tools working together.

- Updated dependencies []:
  - @opensaas/stack-core@0.6.0

## 0.5.0

### Minor Changes

- [#198](https://github.com/OpenSaasAU/stack/pull/198) [`c84405e`](https://github.com/OpenSaasAU/stack/commit/c84405e669e03dbc38fb094e813a105abbb448b8) Thanks [@borisno2](https://github.com/borisno2)! - Add Phase 2 MCP migration tools and enhanced documentation provider

  This update adds 6 new MCP server tools to assist with project migration:

  **New MCP Tools:**
  - `opensaas_start_migration`: Start migration wizard for Prisma/Keystone/Next.js projects
  - `opensaas_answer_migration`: Answer migration wizard questions
  - `opensaas_introspect_prisma`: Analyze Prisma schema files
  - `opensaas_introspect_keystone`: Analyze KeystoneJS config files
  - `opensaas_search_migration_docs`: Search local and online documentation
  - `opensaas_get_example`: Retrieve curated code examples

  **Enhanced Documentation Provider:**
  - Local CLAUDE.md file search with relevance scoring
  - Curated code examples for common patterns (blog-with-auth, access-control, relationships, hooks, custom-fields)
  - Project-specific migration guides for Prisma, KeystoneJS, and Next.js

  **Dependencies:**
  - Added `fs-extra` and `glob` for local file search capabilities
  - Added `@types/fs-extra` for TypeScript support

  Note: Migration wizard and introspectors are currently stubs and will be fully implemented in future phases.

- [#196](https://github.com/OpenSaasAU/stack/pull/196) [`2f364b6`](https://github.com/OpenSaasAU/stack/commit/2f364b6b8295dfd205dfb3d0a11eb0bdb5ea2621) Thanks [@borisno2](https://github.com/borisno2)! - Add `opensaas migrate` CLI command for project migration

  Implements a new CLI command that helps users migrate existing Prisma, KeystoneJS, and Next.js projects to OpenSaaS Stack. The command provides both automatic project analysis and AI-guided migration through Claude Code integration.

  Features:
  - Auto-detects project type (Prisma, KeystoneJS, Next.js)
  - Analyzes existing schema (models, fields, database provider)
  - Optional AI-guided migration with `--with-ai` flag
  - Creates `.claude/` directory with migration assistant agent
  - Generates command files for schema analysis and config generation
  - Provides clear next steps and documentation links

  Usage:

  ```bash
  opensaas migrate           # Analyze current project
  opensaas migrate --with-ai # Enable AI-guided migration
  opensaas migrate --type prisma # Force project type
  ```

### Patch Changes

- Updated dependencies []:
  - @opensaas/stack-core@0.5.0

## 0.4.0

### Minor Changes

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

### Patch Changes

- [#154](https://github.com/OpenSaasAU/stack/pull/154) [`edf1e5f`](https://github.com/OpenSaasAU/stack/commit/edf1e5fa4cfefcb7bc09bf45d4702260e6d0d3aa) Thanks [@renovate](https://github.com/apps/renovate)! - Update dependency chokidar to v5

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

- Updated dependencies [[`527b677`](https://github.com/OpenSaasAU/stack/commit/527b677ab598070185e23d163a9e99bc20f03c49), [`929a2a9`](https://github.com/OpenSaasAU/stack/commit/929a2a9a2dfa80b1d973d259dd87828d644ea58d), [`3c4db9d`](https://github.com/OpenSaasAU/stack/commit/3c4db9d8318fc73d291991d8bdfa4f607c3a50ea)]:
  - @opensaas/stack-core@0.4.0

## 0.3.0

### Patch Changes

- Updated dependencies []:
  - @opensaas/stack-core@0.3.0

## 0.2.0

### Minor Changes

- [#107](https://github.com/OpenSaasAU/stack/pull/107) [`f4f3966`](https://github.com/OpenSaasAU/stack/commit/f4f3966faedba07d2cf412fab826d81e30c63a6c) Thanks [@borisno2](https://github.com/borisno2)! - # Add MCP Server for AI-Assisted Development

  ## New Features

  ### CLI Package (@opensaas/stack-cli)
  - **New `opensaas mcp` command group** for AI-assisted development:
    - `opensaas mcp install` - Install MCP server in Claude Code
    - `opensaas mcp uninstall` - Remove MCP server from Claude Code
    - `opensaas mcp start` - Start MCP server directly (for debugging)
  - **Feature-driven development tools**:
    - Interactive feature implementation wizards (authentication, blog, comments, file-upload, semantic-search)
    - Live documentation search from stack.opensaas.au
    - Code generation following OpenSaaS best practices
    - Smart feature suggestions based on your current app
    - Config validation
  - **MCP tools available in Claude Code**:
    - `opensaas_implement_feature` - Start feature wizard
    - `opensaas_feature_docs` - Search documentation
    - `opensaas_list_features` - Browse available features
    - `opensaas_suggest_features` - Get personalized recommendations
    - `opensaas_validate_feature` - Validate implementations

  ### create-opensaas-app
  - **Interactive MCP setup prompt** during project creation
  - Option to enable AI development tools automatically
  - Automatic installation of MCP server if user opts in
  - Helpful instructions if MCP installation is declined or fails

  ## Installation

  Enable AI development tools for an existing project:

  ```bash
  npx @opensaas/stack-cli mcp install
  ```

  Or during project creation:

  ```bash
  npm create opensaas-app@latest my-app
  # When prompted: Enable AI development tools? → yes
  ```

  ## Benefits
  - **Build apps faster**: Describe what you want to build, get complete implementations
  - **Feature-driven development**: Work with high-level features instead of low-level config
  - **Best practices baked in**: Generated code follows OpenSaaS Stack patterns
  - **Live documentation**: Always up-to-date docs from the official site
  - **Single toolkit**: All developer commands in one CLI

  ## Example Usage

  With Claude Code installed and the MCP server enabled, you can:

  ```
  You: "I want to build a food tracking app"

  Claude Code uses MCP tools to:
  1. Ask clarifying questions about requirements
  2. Implement authentication feature (wizard)
  3. Create custom Food and FoodLog lists
  4. Generate complete code with UI and access control
  5. Provide testing and deployment guidance
  ```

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

- Updated dependencies [[`fcf5cb8`](https://github.com/OpenSaasAU/stack/commit/fcf5cb8bbd55d802350b8d97e342dd7f6368163b), [`3851a3c`](https://github.com/OpenSaasAU/stack/commit/3851a3cf72e78dc6f01a73c6fff97deca6fad043), [`f4f3966`](https://github.com/OpenSaasAU/stack/commit/f4f3966faedba07d2cf412fab826d81e30c63a6c)]:
  - @opensaas/stack-core@0.2.0

## 0.1.7

### Patch Changes

- 372d467: Add sudo to context to bypass access control
- Updated dependencies [372d467]
  - @opensaas/stack-core@0.1.7

## 0.1.6

### Patch Changes

- 39996ca: Fix missing StoredEmbedding type import in generated types. Fields can now declare TypeScript imports needed for their types via the new `getTypeScriptImports()` method. This resolves the type error where `StoredEmbedding` was referenced but not imported in the generated `.opensaas/types.ts` file.
- 39996ca: Add plugin mechanism
- Updated dependencies [39996ca]
- Updated dependencies [39996ca]
  - @opensaas/stack-core@0.1.6

## 0.1.5

### Patch Changes

- 17eaafb: Update package urls
- Updated dependencies [17eaafb]
  - @opensaas/stack-core@0.1.5

## 0.1.4

### Patch Changes

- d2d1720: clean up dependency
- Updated dependencies [d013859]
  - @opensaas/stack-core@0.1.4

## 0.1.3

### Patch Changes

- @opensaas/stack-core@0.1.3
- @opensaas/stack-mcp@0.1.3

## 0.1.2

### Patch Changes

- 7bb96e6: Fix up init command to work
  - @opensaas/stack-core@0.1.2
  - @opensaas/stack-mcp@0.1.2

## 0.1.1

### Patch Changes

- f8ebc0e: Add base mcp server
- 045c071: Add field and image upload
- Updated dependencies [9a3fda5]
- Updated dependencies [f8ebc0e]
- Updated dependencies [045c071]
  - @opensaas/stack-core@0.1.1
  - @opensaas/stack-mcp@0.1.1
