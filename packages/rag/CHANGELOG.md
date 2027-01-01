# @opensaas/stack-rag

## 0.52.0

### Patch Changes

- Updated dependencies []:
  - @opensaas/stack-core@0.52.0
  - @opensaas/stack-ui@0.52.0

## 0.51.1

No changes in this release.

## 0.51.0

### Patch Changes

- Updated dependencies [[`771501a`](https://github.com/OpenSaasAU/stack/commit/771501a7196e87d5f9c71bf8b42a5963f8d513ee), [`1de6cb2`](https://github.com/OpenSaasAU/stack/commit/1de6cb2ee79cdb2f7ad85fc69811812349cbfc38), [`2df6b31`](https://github.com/OpenSaasAU/stack/commit/2df6b31ce933c134763d7ebebdefc1527f902681)]:
  - @opensaas/stack-core@0.51.0
  - @opensaas/stack-ui@0.51.0

## 0.50.0

### Patch Changes

- Updated dependencies [[`586cc6f`](https://github.com/OpenSaasAU/stack/commit/586cc6f684cc8caa50f6fbbad29a6dbcf26fc592), [`9bb03f7`](https://github.com/OpenSaasAU/stack/commit/9bb03f785b219711ba631cfdd92bc2d18ea06040), [`c3207b6`](https://github.com/OpenSaasAU/stack/commit/c3207b693861b7041ee93111d4a0206d69484dd3), [`632e2c5`](https://github.com/OpenSaasAU/stack/commit/632e2c5036977e1830e40054801813d086ee78db), [`d44be55`](https://github.com/OpenSaasAU/stack/commit/d44be55625547af7a1c874e8af6039770f4a7cca), [`3c3985e`](https://github.com/OpenSaasAU/stack/commit/3c3985e5d6ce40e90397b3f202b33f4770acec69)]:
  - @opensaas/stack-core@0.50.0
  - @opensaas/stack-ui@0.50.0

## 0.49.0

### Patch Changes

- Updated dependencies [[`fc7243c`](https://github.com/OpenSaasAU/stack/commit/fc7243c9ec91d1753bade0b8675118826fadfe55), [`90e52d5`](https://github.com/OpenSaasAU/stack/commit/90e52d5062d9cd580e73714e40d974fc89518b7e), [`eb6a3db`](https://github.com/OpenSaasAU/stack/commit/eb6a3db08d9e834575f5c4a4943e5838674abd96), [`0e394fe`](https://github.com/OpenSaasAU/stack/commit/0e394feb98db5f72bb4ccf62344ab6bcdbb1cfdd), [`1fd0612`](https://github.com/OpenSaasAU/stack/commit/1fd0612abf3a9651ef5730650bdd23ef5a3b1568)]:
  - @opensaas/stack-core@0.49.0
  - @opensaas/stack-ui@0.49.0

## 0.48.0

### Patch Changes

- Updated dependencies [[`a390dba`](https://github.com/OpenSaasAU/stack/commit/a390dba41bbc6a5e0ad9e5a9840bec8d52e09c8d), [`ef6fb1d`](https://github.com/OpenSaasAU/stack/commit/ef6fb1d17d43725cbad95fcc30914db8d0f227fd), [`8e74439`](https://github.com/OpenSaasAU/stack/commit/8e744393840fb829fea19ea4614b47218a94931b), [`59dc97f`](https://github.com/OpenSaasAU/stack/commit/59dc97f961dcb21a9c999c46ba830d4c47cbbf3a), [`9ee71c0`](https://github.com/OpenSaasAU/stack/commit/9ee71c076d27333d8fb5b686060dde3ebd6fd22d)]:
  - @opensaas/stack-core@0.48.0
  - @opensaas/stack-ui@0.48.0

## 0.47.0

### Patch Changes

- Updated dependencies [[`c1dc93f`](https://github.com/OpenSaasAU/stack/commit/c1dc93f2652fea9535305730f64e92ce8d6dec17)]:
  - @opensaas/stack-core@0.47.0
  - @opensaas/stack-ui@0.47.0

## 0.46.0

### Patch Changes

- Updated dependencies [[`6c33784`](https://github.com/OpenSaasAU/stack/commit/6c33784814d8d180bd56b6a790d1d57cd508bb77)]:
  - @opensaas/stack-core@0.46.0
  - @opensaas/stack-ui@0.46.0

## 0.45.0

### Patch Changes

- Updated dependencies [[`dc8511c`](https://github.com/OpenSaasAU/stack/commit/dc8511cd757c941df2ff1e5022146fa878dff446), [`70878c5`](https://github.com/OpenSaasAU/stack/commit/70878c545fa461eb9e0ea29428c655b66914c074)]:
  - @opensaas/stack-core@0.45.0
  - @opensaas/stack-ui@0.45.0

## 0.44.2

No changes in this release.

## 0.44.1

### Patch Changes

- [#2982](https://github.com/OpenSaasAU/stack/pull/2982) [`c3bb3c7`](https://github.com/OpenSaasAU/stack/commit/c3bb3c74b5ae0da67fdb7a6fc1305ffd92380720) Thanks [@borisno2](https://github.com/borisno2)! - The warning for `embedding({ index })` no longer blames the pgvector pack: Prisma 8.0.1 registers index types, and it is the plugin that does not build the index yet.

## 0.44.0

### Minor Changes

- [#2841](https://github.com/OpenSaasAU/stack/pull/2841) [`28ff927`](https://github.com/OpenSaasAU/stack/commit/28ff9277f97110193d389d62eeb29111a272838c) Thanks [@borisno2](https://github.com/borisno2)! - RAG runs on 0.44's contract. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

  **Breaking**

  - `embedding()` is a native pgvector column with its index and distance function, searched with the `nearest()` terminal. The JSON, SQLite VSS and pgvector storage backends are gone.
  - `storage`, `chunking` and `buildTime` are no longer `ragPlugin` options. Store each chunk of a long document as its own row.
  - `ragPlugin` declares the pgvector Extension pack itself, so the application never does.

  **New**

  - `gatewayEmbeddings` embeds through the Vercel AI Gateway.
  - Embeddings are written with `writePluginOwnedField`, which runs no hook and skips a write whose source text has changed since it was embedded.
  - A search the session may not run is refused before it pays for an embedding, and MCP results leave embeddings out unless asked.
  - Sentence chunking keeps text after the last full stop.

## 0.44.0-rc.29

### Patch Changes

- [#2973](https://github.com/OpenSaasAU/stack/pull/2973) [`71534ae`](https://github.com/OpenSaasAU/stack/commit/71534ae3360b26838ef1c61b5a69a23c35d7b7e1) Thanks [@borisno2](https://github.com/borisno2)! - Point the package guides at the docs instead of retired decision records

## 0.44.0-rc.28

No changes in this release.

## 0.44.0-alpha.27

### Minor Changes

- [#2968](https://github.com/OpenSaasAU/stack/pull/2968) [`c9aa1cb`](https://github.com/OpenSaasAU/stack/commit/c9aa1cb32c04d433b18c9ca74d5de96433cd0fde) Thanks [@borisno2](https://github.com/borisno2)! - Move to Prisma 8.0.1, the first stable Prisma 8

  The stack now accepts any Prisma 8 release from 8.0.1 instead of one exact release candidate. Give `prisma` and every `@prisma/orm-*` entry in your `package.json` the same range, then install:

      "@prisma/orm-postgres": "^8.0.1",
      "prisma": "^8.0.1"

  From 8.0.0-rc.30 there is nothing to generate, migrate or sign. From an earlier release candidate, follow the deploy guide.

## 0.44.0-alpha.26

No changes in this release.

## 0.44.0-alpha.25

### Minor Changes

- [#2950](https://github.com/OpenSaasAU/stack/pull/2950) [`b2843c6`](https://github.com/OpenSaasAU/stack/commit/b2843c6f93f1dc482e49bd3e3405c8ce92d683c2) Thanks [@borisno2](https://github.com/borisno2)! - Defaults no longer surprise a create, and `where` refuses what the engine refuses

  - **A `defaultValue` is not a caller write.** A session that may not set a field can now create a row that takes the field's default. Sending the field is still refused. `FieldAccess.allowCreateDefault` did this per field and is removed, so delete it where you set it. To run the rule on an omitted field too, keep `evaluateCreateWhenOmitted: true`. MCP create tools follow the same rule.
  - **A nullable `checkbox()` with no `defaultValue` has no default.** `checkbox({ db: { isNullable: true } })` stores `null` when a create leaves it out, not `false`, and the admin shows it as empty. Pass `defaultValue: false` to keep the old behaviour.
  - **`{ kind: 'now' }` and automatic `createdAt` default to `clock_timestamp()`.** Rows created in one transaction get increasing times. With `now()` they all shared the transaction's start time. The next `opensaas db plan` sets the new default on each of these columns and changes no stored value.
  - **`where` no longer accepts a `from_<List>_<field>` back-relation in its type.** The engine always refused it. `include` still takes it. Run `opensaas generate` to pick up the change.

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

- [#2961](https://github.com/OpenSaasAU/stack/pull/2961) [`b084c54`](https://github.com/OpenSaasAU/stack/commit/b084c543215556f4a30ff148bd17bad939ff2c3a) Thanks [@borisno2](https://github.com/borisno2)! - Move to Prisma ORM 8.0.0-rc.30 and Prisma CLI 8.0.0-rc.46

  Install the matching versions, run `pnpm generate`, and commit the result. Deploy every pending migration with your current release first, then sign each existing database once after `prisma db migrate`:

      prisma db migrate
      prisma db sign --no-advance-ref

  With pgvector, the generated contract now declares the Postgres extension and `migrations/pgvector/` goes away. An app that has migrations adds one line to its first vector migration. The deploy guide has the steps.

  `postgresExtension` on a `db.extensions` entry names the Postgres extension a pack needs, or the schema to install it in.

  A `db.extensions` name may no longer be `autoincrement`, `extension`, `now`, `postgres15`, `postgresDriver` or `sql`, because the generated contract imports those names.

### Patch Changes

- [#2931](https://github.com/OpenSaasAU/stack/pull/2931) [`48b5674`](https://github.com/OpenSaasAU/stack/commit/48b5674d6fe21987a810f56d7cf3866af90d6fd2) Thanks [@borisno2](https://github.com/borisno2)! - The packages no longer ship `CLAUDE.md`, which is about changing the package. What it said about using one is now in the reference docs: private files and storage security, embedding failures and changing dimensions, and the full list of hidden sign-in fields.

## 0.44.0-alpha.24

### Patch Changes

- [#2914](https://github.com/OpenSaasAU/stack/pull/2914) [`1df9c8b`](https://github.com/OpenSaasAU/stack/commit/1df9c8b03a9990b65c7fdc344808b1a818a2fc15) Thanks [@borisno2](https://github.com/borisno2)! - Documentation comments point to the decision records that apply today instead of five that were replaced.

- [#2921](https://github.com/OpenSaasAU/stack/pull/2921) [`3dc1d5c`](https://github.com/OpenSaasAU/stack/commit/3dc1d5c0c2da61c1a9939233b629cd6cebb99dda) Thanks [@borisno2](https://github.com/borisno2)! - `searchable(text())` type-checks on a list annotated with its generated type, and the wrapped field's hooks are typed for that list.

## 0.44.0-alpha.23

### Patch Changes

- [#2842](https://github.com/OpenSaasAU/stack/pull/2842) [`d5ae6a5`](https://github.com/OpenSaasAU/stack/commit/d5ae6a54d254163f2c2a3ee2b325a2a12b251ce7) Thanks [@borisno2](https://github.com/borisno2)! - `ColumnsFieldConfig` (from `@opensaas/stack-core/extend`) types a multi-column field builder, so leaving out `assembleColumns` or `outputType` is a compile error. `embedding()` uses it:

  ```typescript
  import type { ColumnsFieldConfig, FieldKeys, TypeInfo } from '@opensaas/stack-core/extend'

  export type MoneyField<
    TTypeInfo extends TypeInfo = TypeInfo,
    TKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
  > = ColumnsFieldConfig<TTypeInfo, TKey> & { type: 'money' }
  ```

- [#1522](https://github.com/OpenSaasAU/stack/pull/1522) [`c322241`](https://github.com/OpenSaasAU/stack/commit/c322241a7a8a293ce6824df13dcb9765cd9479a2) Thanks [@borisno2](https://github.com/borisno2)! - Published tarballs drop source maps and test fixtures and include `CHANGELOG.md`, and the storage packages declare their MIT license.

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

No changes in this release.

## 0.44.0-alpha.20

No changes in this release.

## 0.44.0-alpha.19

No changes in this release.

## 0.44.0-alpha.18

No changes in this release.

## 0.44.0-alpha.17

### Patch Changes

- [#2782](https://github.com/OpenSaasAU/stack/pull/2782) [`db988a3`](https://github.com/OpenSaasAU/stack/commit/db988a3da38019316a22e6547d4a857371e8eef0) Thanks [@borisno2](https://github.com/borisno2)! - `ragPlugin` declares its plugin data type.

## 0.44.0-alpha.16

No changes in this release.

## 0.44.0-alpha.15

No changes in this release.

## 0.44.0-alpha.14

No changes in this release.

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

- [#2668](https://github.com/OpenSaasAU/stack/pull/2668) [`b519275`](https://github.com/OpenSaasAU/stack/commit/b51927518a9e6cbb397776c45538f6ebb66c7150) Thanks [@borisno2](https://github.com/borisno2)! - Sentence chunking no longer drops text after the last terminal punctuation mark; an unterminated tail becomes its own sentence.

- [#2670](https://github.com/OpenSaasAU/stack/pull/2670) [`6bac705`](https://github.com/OpenSaasAU/stack/commit/6bac705cf51ed136b3bf7799652a784154ded666) Thanks [@borisno2](https://github.com/borisno2)! - Rag provider and batch tests now assert real behaviour instead of passing regardless of outcome.

## 0.44.0-alpha.9

### Minor Changes

- [#2661](https://github.com/OpenSaasAU/stack/pull/2661) [`a381d8b`](https://github.com/OpenSaasAU/stack/commit/a381d8be5880f93a3fef50b62ab7cae87f9394c3) Thanks [@borisno2](https://github.com/borisno2)! - Add a Vercel AI Gateway embedding provider

  ```typescript
  import { ragPlugin, gatewayEmbeddings } from '@opensaas/stack-rag'

  ragPlugin({ provider: gatewayEmbeddings({ model: 'openai/text-embedding-3-small' }) })
  ```

  Embeds through the AI SDK (`ai`, an optional peer dependency). Auth is the AI SDK's own: the Vercel OIDC token on Vercel, `AI_GATEWAY_API_KEY` elsewhere. Dimensions are known for the common OpenAI models; any other model needs `dimensions`.

## 0.44.0-alpha.8

### Patch Changes

- [#2632](https://github.com/OpenSaasAU/stack/pull/2632) [`1156e6e`](https://github.com/OpenSaasAU/stack/commit/1156e6ea933573dcf0265281273e46e16b6c779c) Thanks [@borisno2](https://github.com/borisno2)! - Remove non-API source comments; behaviour is unchanged. Scaffolded starter templates no longer carry explanatory comments.

## 0.44.0-alpha.7

### Patch Changes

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

## 0.44.0-alpha.5

### Patch Changes

- [#2136](https://github.com/OpenSaasAU/stack/pull/2136) [`d4ae4d3`](https://github.com/OpenSaasAU/stack/commit/d4ae4d39411da1ffc7e4463a1d3246f73bef5dc2) Thanks [@borisno2](https://github.com/borisno2)! - Raise the `zod` floor to `^4.6.6`, the release that fixes GHSA-mrhx-c7xc-m3w5.

## 0.44.0-alpha.4

No changes in this release.

## 0.44.0-alpha.3

### Minor Changes

- [#2122](https://github.com/OpenSaasAU/stack/pull/2122) [`0046efa`](https://github.com/OpenSaasAU/stack/commit/0046efa3b7c1245f3ec3a7553cb244f094c249fd) Thanks [@borisno2](https://github.com/borisno2)! - Remove the `buildTime` option from `ragPlugin()`. It was accepted but never implemented; embeddings are always generated at runtime.

  Migration: delete the `buildTime` key from your `ragPlugin()` options.

## 0.44.0-alpha.2

No changes in this release.

## 0.44.0-alpha.1

No changes in this release.

## 0.44.0-alpha.0

### Minor Changes

- RAG runs on 0.44's contract. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

  - `embedding()` is a native pgvector column with its index and distance function, searched with the `nearest()` terminal.
  - `ragPlugin` declares the pgvector Extension pack itself, so the application never does.
  - Embeddings are written with `writePluginOwnedField`, which runs no hook and skips a write whose source text has changed since it was embedded.

## 0.43.0

## 0.42.3

## 0.42.2

## 0.42.1

## 0.42.0

## 0.41.0

## 0.40.0

### Patch Changes

- [#970](https://github.com/OpenSaasAU/stack/pull/970) [`fa1819b`](https://github.com/OpenSaasAU/stack/commit/fa1819b0a71b5f21175e6e87d64dd6b398255a8a) Thanks [@borisno2](https://github.com/borisno2)! - Clean up comments in `packages/rag/src` per the CLAUDE.md Comments rule — removed restatement and stale narration, kept public-API TSDoc, external-constraint notes, and genuine footgun warnings. No behavior changes.

## 0.39.2

## 0.39.1

## 0.39.0

## 0.38.0

## 0.37.0

## 0.36.0

## 0.35.0

## 0.34.0

## 0.33.0

## 0.32.0

## 0.31.1

## 0.31.0

## 0.30.0

## 0.29.0

## 0.28.0

## 0.27.1

## 0.27.0

### Patch Changes

- [#664](https://github.com/OpenSaasAU/stack/pull/664) [`37838ef`](https://github.com/OpenSaasAU/stack/commit/37838efbf726b27baa5e1da448d44223c6953e3f) Thanks [@borisno2](https://github.com/borisno2)! - Upgrade TypeScript to v7. `typescript` now resolves to the `@typescript/typescript6` compatibility shim (keeping the classic compiler API available for `typescript-eslint` and Next.js's build-time type-checking, neither of which support TS 7's restructured package yet), while `@typescript-eslint/eslint-plugin` is bumped to 8.63.0 to match. The CLI's Node-build compiler step (ADR-0011) now shells out to `tsc` instead of the removed synchronous `Program` API, using its own pinned native TS 7 binary via a new `@typescript/native` dependency.

## 0.26.0

## 0.25.0

## 0.24.0

## 0.23.0

## 0.22.0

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

### Patch Changes

- [#414](https://github.com/OpenSaasAU/stack/pull/414) [`f03e5ac`](https://github.com/OpenSaasAU/stack/commit/f03e5ac32d5a38ef31c895b200b1a4f7a5e50c9c) Thanks [@borisno2](https://github.com/borisno2)! - Fix docs to use the canonical `authPlugin()`/`ragPlugin()` config pattern instead of the non-existent `withAuth()`/`authConfig()`/`withRAG()`/`ragConfig()` wrappers

## 0.20.1

## 0.20.0

## 0.19.1

## 0.19.0

## 0.18.2

## 0.18.1

## 0.18.0

## 0.17.0

## 0.16.0

## 0.15.0

## 0.14.0

## 0.13.0

## 0.12.1

## 0.12.0

## 0.11.0

## 0.10.0

## 0.9.0

## 0.8.0

## 0.7.0

## 0.6.2

## 0.6.1

## 0.6.0

## 0.5.0

## 0.4.0

### Patch Changes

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

## 0.3.0

## 0.2.0

### Patch Changes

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

- 372d467: Add `searchable` helper functions to embeddings
- 372d467: Add sudo to context to bypass access control
- Updated dependencies [372d467]
  - @opensaas/stack-core@0.1.7

## 0.1.6

### Patch Changes

- 39996ca: Fix missing StoredEmbedding type import in generated types. Fields can now declare TypeScript imports needed for their types via the new `getTypeScriptImports()` method. This resolves the type error where `StoredEmbedding` was referenced but not imported in the generated `.opensaas/types.ts` file.
- Updated dependencies [39996ca]
- Updated dependencies [39996ca]
  - @opensaas/stack-core@0.1.6
