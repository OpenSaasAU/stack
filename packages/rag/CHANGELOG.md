# @opensaas/stack-rag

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

- [#1725](https://github.com/OpenSaasAU/stack/pull/1725) [`17de2ae`](https://github.com/OpenSaasAU/stack/commit/17de2ae0f6b744a71aee469183c2b19c9ddec823) Thanks [@borisno2](https://github.com/borisno2)! - `batchProcess` keeps `embeddings` aligned to `texts` (`null` where a batch failed), and `simpleChunkText` throws when `overlap >= chunkSize` instead of looping forever.

- [#1420](https://github.com/OpenSaasAU/stack/pull/1420) [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03) Thanks [@borisno2](https://github.com/borisno2)! - Automatic embedding generation runs, and the package no longer says otherwise

  `@opensaas/stack-rag` was built and documented while the secured write surface could not
  execute on the Prisma 8 collection, so the plugin's escalated write threw on every
  invocation. That surface now executes, and generation with it:
  `context.db.Article.create({ data: { content } })` commits the row, and once that
  transaction settles the plugin embeds the **persisted** source text and writes the vector
  and its metadata past that field's own write denial. Writing the source text again
  regenerates it; a write that leaves the source text alone does not, because the
  `sourceHash` on the stored metadata short-circuits.

  Everything written for the inert surface is gone with it:

  - `generation-failure.ts` no longer classifies "the secured write surface has not been
    ported" as a standing defect. The predicate matched
    `findUnique is not a function` / `Unknown column "data"`, neither of which the write
    pipeline can now raise, and the branch logged
    `EMBEDDING GENERATION IS NOT RUNNING … No config change works around it` — a false
    statement to a user. A provider `type` no factory answers to is still reported as
    standing; everything else is still reported per occurrence as transient.
  - The write denial and the search helpers are tested through `context.db` rather than
    through `hookPipeline`, and every vector under assertion is one the generation hook
    produced from source text written through the same surface. `allowManualWrites` is
    asserted by reading the columns back rather than by inspecting resolved data.

  `hookPipeline` is no longer exported from `@opensaas/stack-core/internal`. It was added
  there so `@opensaas/stack-rag` could prove its write denial one layer below
  `context.db`, which was the deepest seam that then existed; nothing depends on it now.
  That path carries no semver guarantee and the export was never released.

  `allowManualWrites` remains the deliberate opt-out for an application that maintains its
  own vectors — it is not a workaround for anything:

  ```typescript
  manualVector: embedding({ dimensions: 1536, allowManualWrites: true })
  ```

  Core's multi-column write-access gate is now also proven through `context.db`: a denied
  create or update throws naming the field and leaves the per-part columns untouched, a
  granted one writes both, `sudo()` bypasses the gate, and clearing the field with `null`
  clears both columns.

- [#1420](https://github.com/OpenSaasAU/stack/pull/1420) [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03) Thanks [@borisno2](https://github.com/borisno2)! - Search helpers take the list they search, the MCP tool embeds with the field's own provider, and the pgvector docs describe provisioning

  `semanticSearch()` and `findSimilar()` no longer take a `listKey` or a
  `context`. They take the list itself, off the secured `db` surface, which is
  where the scoping already lives — nothing in a search path names a list by
  string any more:

  ```typescript
  const context = await getContext()

  const results = await semanticSearch({
    list: context.db.Article,
    fieldName: 'contentEmbedding',
    query: 'articles about machine learning',
    provider: createEmbeddingProvider({ type: 'openai', apiKey: process.env.OPENAI_API_KEY! }),
    limit: 10,
    minScore: 0.25,
  })

  const similar = await findSimilar({
    list: context.db.Article,
    fieldName: 'contentEmbedding',
    itemId: 'article-123',
  })
  ```

  The type that `list` accepts is exported as `SearchableList` from
  `@opensaas/stack-rag/runtime`: the `where` / `nearest` / `first` members these
  helpers actually call, so a generated `context.db.Article` and the engine's own
  delegate both satisfy it and the row type is inferred from whichever is passed.
  Note that it does not carry the engine's compile-time refusal of a list with no
  vector column — that gap is tracked as
  [#1303](https://github.com/OpenSaasAU/stack/issues/1303).

  The generated `semantic_search_<list>` MCP tool now resolves its embedding
  provider from the **searched field's** own `provider`, the way the generation
  hook does, instead of always using the plugin's default. `nearest()` validates
  the query vector against the column's declared dimension, so on a config whose
  field named a provider of a different width the tool raised a validation error
  on every call.

  The same tool's `minScore` default of `0.5` is gone entirely: omitted, the
  search is now ranked with no bound at all. Its description states the real
  range, which is the column's own distance function rather than a normalised
  0–1: `cosine` scores the raw cosine on `[-1, 1]`, `l2` scores
  `1 / (1 + distance)` on `(0, 1]`, and `inner_product` scores the dot product,
  which is unbounded. The unchanged `0.5` had silently tightened from "raw cosine
  at or above 0" to "at or above 0.5" when scoring moved into `nearest()`, so an
  assistant calling the tool with no `minScore` got far fewer results, or none, on
  a corpus that used to answer. No bound is the only default that means the same
  thing on all three scales — `0` would still have cut every anti-correlated row
  on an `inner_product` column.

  That tool also refuses a wrongly-typed argument by name instead of falling back
  to a default. Its `inputSchema` is a plain JSON Schema, which the MCP handler
  does not enforce, so `field: 42` had bypassed the unknown-field check and
  searched the default column, and `minScore: "0.8"` had become `0` — each one
  silently answering a different question than the caller asked.

  The README and agent guidance describe pgvector **provisioning** rather than
  installation: `ragPlugin` declares the extension pack, `pnpm generate` writes
  its migration and `pnpm db:update` enables it. What the deployment owns is
  making the extension available and either granting the migrating role the
  privilege to create it — pgvector is not trusted, so that means superuser or a
  provider grant — or pre-creating it, which the migration prechecks for and
  skips. The stale `ivfflat` recipe over a JSON column is gone; an index is
  declared on the field.

- [#1420](https://github.com/OpenSaasAU/stack/pull/1420) [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03) Thanks [@borisno2](https://github.com/borisno2)! - `AccessContext.prisma` becomes `AccessContext.ormHandle`

  The engine's internal ORM handle now carries a name that says what it is. The public bypass was renamed to `context.unsafe` first; until now the handle underneath it was still called `prisma`, so a reader could not tell which of the two a `prisma` in the source meant.

  `ormHandle` is the client the secured surface's terminals, the Write Pipeline and the access filter actually issue their queries through. The engine applies the Access Filter, Field Visibility and hooks _around_ it, so the handle itself enforces none of them — the same absence of protection as `context.unsafe`, on a different object. `AccessContext` has no `unsafe` member, so `ormHandle` is what a hook or a plugin `runtime()` factory is handed.

  ```typescript
  // Before
  const plugin = {
    runtime: (context) => ({
      getAuditTrail: (listName: string) =>
        context.prisma.auditLog.findMany({ where: { listName } }),
    }),
  }

  // After
  const plugin = {
    runtime: (context) => ({
      getAuditTrail: (listName: string) =>
        context.ormHandle.auditLog.findMany({ where: { listName } }),
    }),
  }
  ```

  The Write Pipeline rebinds `ormHandle` wherever it rebinds `context.db`, exactly as it did before — this rename changes nothing about when a hook's database work is transactional. Every write opens a transaction (ADR-0010), so a hook's own write through either handle rolls back with the write that failed.

  `getContext()`'s second positional parameter is renamed to match; it is positional, so no call site changes. `@opensaas/stack-auth`'s better-auth wiring and `@opensaas/stack-rag`'s vector search now read `context.ormHandle`.

- [#1420](https://github.com/OpenSaasAU/stack/pull/1420) [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03) Thanks [@borisno2](https://github.com/borisno2)! - The hybrid-search sample in the package guidance now uses the query-value surface: `context.db.Article.where({ OR: [...] }).all()` rather than the removed `findMany`.

- [#1420](https://github.com/OpenSaasAU/stack/pull/1420) [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03) Thanks [@borisno2](https://github.com/borisno2)! - `embedding()` is a native pgvector column with its index, distance function and write denial on the field

  The field emits a `Vector(n)` column with its metadata in a `jsonb` column beside it,
  declares that column to `nearest()`, and carries the vector index it wants:

  ```typescript
  import { ragPlugin, openaiEmbeddings } from '@opensaas/stack-rag'
  import { embedding } from '@opensaas/stack-rag/fields'

  export default config({
    plugins: [ragPlugin({ provider: openaiEmbeddings({ apiKey: process.env.OPENAI_API_KEY! }) })],
    db: { provider: 'postgresql' },
    lists: {
      Article: list({
        fields: {
          content: text(),
          contentEmbedding: embedding({
            sourceField: 'content',
            dimensions: 1536,
            distanceFunction: 'cosine',
            index: { method: 'hnsw', m: 16, efConstruction: 64 },
          }),
        },
      }),
    },
  })
  ```

  `ragPlugin` declares the pgvector extension pack itself through `addExtension`, so no
  config names it.

  `embedding()` declares its two columns through `getContractField` alone — one field of two
  differently-typed columns has no honest single PSL type to give, which is part of why the
  PSL-shaped members are removed from the field-builder contract in this same release. That
  needs the matching `@opensaas/stack-core` change, which puts `getContractField` in their
  place at the field self-containment gate. `embedding()`'s descriptor is `kind: 'columns'`,
  so the gate asks it for an `outputType` as well — two columns give no single column to be
  typed from — and it declares one.

  The operator class is derived from `distanceFunction` and the column type, and a declared
  `opclass` that disagrees fails `pnpm generate`. An indexed field over 2,000 dimensions
  emits `halfvec` (which pgvector can index to 4,000); over 4,000 generation fails with a
  named error. An unindexed field stays `vector` at any dimension.

  **`index:` does not yet build an index.** `@prisma/orm-extension-pgvector@8.0.0-rc.8`
  registers no index types, so nothing lowers the declaration to a `CREATE INDEX`. Today it
  derives the column type and the operator class — and applies both dimension caps above —
  and nothing else. Declare it to pin the shape you want; re-check when the pack reaches GA.

  A field that declares no `dimensions` takes its provider's, so the number is written
  once — in the provider — rather than at every `searchable()`/`embedding()` call site:

  ```typescript
  ragPlugin({ provider: ollamaEmbeddings({ model: 'nomic-embed-text', dimensions: 768 }) })
  // content: searchable(text())  →  vector(768), with no dimension repeated on the field
  ```

  Only a provider that declares no dimension of its own (a custom provider) reaches the
  1536 default. `ragPlugin`'s `beforeGenerate` still refuses a **declared** dimension that
  disagrees with a statically known provider dimension, and `OllamaEmbeddingConfig.dimensions`
  is now required — generation must never depend on a running Ollama:

  ```typescript
  ollamaEmbeddings({ model: 'nomic-embed-text', dimensions: 768 })
  ```

  `beforeGenerate` also refuses a non-Postgres datasource by name. Every column the plugin
  emits is Postgres-only — a pgvector vector column plus a `pg.jsonb` column beside it — and
  the plugin declares the pgvector pack for every config, so a `ragPlugin` on any other
  provider now fails generation with a message saying so instead of producing a contract
  nothing can lower.

  A field naming a provider `ragPlugin` does not declare is refused there too. The provider
  fixes the column's dimension, so resolving an unrecognised name to the default one — as it
  used to — emitted a column of the wrong width, and the dimension check then agreed with
  itself and passed:

  ```typescript
  ragPlugin({ provider: openaiEmbeddings({ apiKey }) })
  // content: embedding({ provider: 'ollama' })
  // Before: vector(1536), silently, for a provider that was never declared.
  // Now:    pnpm generate fails, naming the field, the name, and what is declared.
  ```

  A name is recognised when it is `'default'`, a key of `providers`, or the default
  provider's own `type` — so `embedding({ provider: 'openai' })` beside
  `ragPlugin({ provider: openaiEmbeddings(…) })` keeps working.

  `createEmbeddingProvider` now refuses a built-in provider config that is missing a
  required member. `EmbeddingProviderConfig`'s third member is an open `{ type: string }`
  catch-all for custom providers, and it was absorbing `{ type: 'ollama', model }` — so an
  omitted `dimensions` type-checked and reached the provider as `undefined`. The helpers
  `createProviderFromEnv` / `getProviderConfigFromEnv` now read the Ollama model's size from
  `OLLAMA_EMBEDDING_DIMENSIONS`, defaulting to 768 (`nomic-embed-text`), and refuse a value
  that is not a positive integer.

  **What that type does and does not catch.** It closes the `createEmbeddingProvider(…)`
  call site only. Everywhere a provider config is written against the union itself — most
  importantly `ragPlugin({ provider: … })` and `ragPlugin({ providers: { … } })` — the
  catch-all still absorbs a built-in `type` with a member missing, because TypeScript cannot
  subtract `'ollama'` from `string` and closing it would mean a breaking change to a public
  type. So `ragPlugin({ provider: { type: 'ollama', model: 'nomic-embed-text' } })` still
  compiles. What stops it is `beforeGenerate`, which fails `pnpm generate` naming the
  provider and saying `ollamaEmbeddings({ dimensions })` is required — a generate-time
  refusal rather than a compile error. Use the `ollamaEmbeddings()` / `openaiEmbeddings()`
  helpers, whose parameters are the concrete config types, to get the error from `tsc`.

  **Embedding generation runs end to end.** `context.db.Article.create({ data: { content } })`
  commits the row, and once that transaction settles the plugin embeds the **persisted**
  source text and writes the vector and its metadata to the column past that field's own
  write denial. Writing the source text again regenerates it; a write that leaves the source
  text alone does not,
  because the `sourceHash` on the stored metadata short-circuits.

  When a generation does fail, the log distinguishes a **standing** defect from a transient
  one by the **error**, not by where in the hook it was raised. A provider `type` no factory
  answers to is standing: it is said once in full per field and then one line per row, naming
  what has to change and saying that retrying will not help. Anything else is reported per
  occurrence as transient, saying the row is committed and to retry by writing the source
  field again.

  There is no regeneration command ([#1271](https://github.com/OpenSaasAU/stack/issues/1271)), so a row whose generation failed keeps its null
  embedding until its source field is written again.

  **Further known limits on generation ([#1271](https://github.com/OpenSaasAU/stack/issues/1271)).** Embeddings are generated in an
  `afterTransaction` hook, after the row commits, which bounds what it can do:

  - A provider failure is logged, not thrown. The caller's write did succeed, and reporting
    it as a failure would invite a retry that duplicates the row. The row keeps a null
    embedding, and there is no regeneration path yet.
  - A **nested** record is never embedded — `afterTransaction` carries a persisted row for
    the top-level record only. On this release that row cannot be created in the first place:
    a nested spelling under a relationship key is refused by `NestedRelationInputError`
    (ADR-0050), so the hook's warning is a backstop rather than something a write reaches.

  Generation keys on the **persisted** source text, not the caller's input, so a source
  field a `resolveInput` hook derives is embedded like any other.

  The embedding and its metadata are write-denied to application code: an ordinary create or
  update naming them throws. The plugin writes them itself, past that denial and running no
  hook of the list's (ADR-0068), after the write's transaction settles. Applications that maintain their own vectors opt out explicitly:

  ```typescript
  manualVector: embedding({ dimensions: 1536, allowManualWrites: true })
  ```

  Semantic search runs through the secured surface's `nearest()` terminal:

  ```typescript
  const matches = await context.db.Article.where({ published: { equals: true } }).nearest(
    'contentEmbedding',
    queryVector,
    { limit: 10, minScore: 0.7 },
  )
  ```

  `packages/rag/src/storage/` is deleted in full — `createVectorStorage`,
  `registerVectorStorage`, `JsonVectorStorage`, `JsonFileStorage`, `PgVectorStorage`,
  `SqliteVssStorage`, `prismaFilterToSQL` — along with `pgvectorStorage()`,
  `sqliteVssStorage()`, `jsonStorage()`, `RAGConfig.storage` and every vector-storage config
  type. `semanticSearch()` and `findSimilar()` keep their names and drop their `storage`
  option. The scaffolder's semantic-search feature template no longer emits a `storage`
  option.

  **This drops semantic search for every database except Postgres.** The `json`,
  `json-file` and `sqlite-vss` backends are removed with no replacement, and `embedding()`
  now emits Postgres-only columns (`pgvector.Vector(n)` plus `pg.jsonb`). An app on SQLite,
  or one that used `jsonStorage()` to avoid a database extension, has no migration path in
  this release other than moving to Postgres with pgvector installed. If you need the old
  in-JavaScript cosine scan, keep it in your own app — `docs/lib/embeddings-search.ts` in
  this repo is a ~40-line worked example of exactly that.

  `@prisma/orm-extension-pgvector` is now a peer dependency of `@opensaas/stack-rag`:
  install it alongside the package, since `ragPlugin` names it in every config it builds.

  ```bash
  pnpm add @opensaas/stack-rag @prisma/orm-extension-pgvector
  ```

- [#1420](https://github.com/OpenSaasAU/stack/pull/1420) [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03) Thanks [@borisno2](https://github.com/borisno2)! - Scope the package's Vitest run to `src`, so the suite stops running twice

  The `test` turbo task depends on `build`, so `dist/` is present when tests run
  and Vitest discovered the compiled `dist/**/*.test.js` duplicates alongside the
  sources — every test executed twice, 470 where there are 235. The config now
  carries the same `exclude: [...defaultExclude, '**/dist/**']` that
  `@opensaas/stack-core` has. Nothing about the package's behaviour changes; the
  suite reports honest counts and takes roughly half the CI time ([#1311](https://github.com/OpenSaasAU/stack/issues/1311)).

- [#1420](https://github.com/OpenSaasAU/stack/pull/1420) [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03) Thanks [@borisno2](https://github.com/borisno2)! - Document the manual-write opt-out where the guidance shows a manual write, and correct the export list

  `packages/rag/CLAUDE.md`'s "Manual Embedding Storage" section showed an ordinary
  `context.db.Article.create({ data: { contentEmbedding: { … } } })` with no
  mention of `allowManualWrites`. `embedding()` defaults that to `false` and denies
  the write, so an agent following the section got
  `Cannot create "contentEmbedding": field-level access denied.` — the same defect
  that was fixed in the automatic-generation section 130 lines below it. The
  section now declares the field before it writes to it:

  ```typescript
  fields: {
    title: text(),
    contentEmbedding: embedding({ dimensions: 1536, allowManualWrites: true }),
  }
  ```

  The export list carried two stale signatures: `generateEmbeddings(config, text, provider)`
  is `generateEmbeddings({ provider, texts, … })`, and `chunkText(text, strategy)`
  is `chunkText(text, options)` with `strategy` a member of `options`. It now also
  names `generateEmbedding()` and `searchable()`, and says that
  `@opensaas/stack-rag/mcp` carries types rather than the tools — `ragPlugin`
  registers those itself.

  `README.md` said `pnpm generate` writes "the extension's migration alongside the
  app's". Generation seeds a contract space for each declared extension pack and
  writes no app migration of its own; the app's schema history comes from
  `prisma migration plan`. The README also prescribed a bare `pnpm db:update`,
  which opens no connection of its own and exits non-zero unless an `opensaas dev`
  loop is listening.

  `CLAUDE.md`'s package-structure tree still described `src/mcp/` as "MCP tool
  generators", contradicting the export list 35 lines below it, and pointed its
  test example at a `packages/rag/__tests__/` directory that does not exist.

  Every `config()` sample in the package's `README.md` and `CLAUDE.md` carried
  `db: { url: process.env.DATABASE_URL! }`, which has not been a member of
  `DatabaseConfig` since the Prisma 8 rework — the samples failed to compile with
  `TS2353`. The runtime resolves the URL itself, or takes a pool through
  `db.client`:

  ```typescript
  db: {
    provider: 'postgresql'
  }
  ```

  Documentation across the RAG surface claimed that `createdAt`/`updatedAt` are
  added to every list automatically. Auto-timestamps have been **off by default**
  since ADR-0004 (`resolveListTimestamps`): `id` is the only column added for you,
  and a list opts in by declaring the two fields itself or by setting
  `db: { timestamps: true }`, per list or globally. Neither RAG example opts in, so
  neither carries them.

  The docs prescribed `opensaas db migrate` for deployment. No such subcommand
  exists — `opensaas db` registers only `update` — and the sentence sat beside this
  PR's own text saying `db:update` needs a running dev loop, so the two read as a
  contradiction. Deployment is `prisma migration plan` then `prisma db migrate`.

- [#1420](https://github.com/OpenSaasAU/stack/pull/1420) [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03) Thanks [@borisno2](https://github.com/borisno2)! - `context.db` is keyed by the PascalCase list name and carries the opaque read wrapper

  `context.db.<List>` is now spelled the way the config spells the list — `context.db.AuthUser`, not
  `context.db.authUser` — and `getDbKey()` is deleted (`getUrlKey()` and `getListKeyFromUrl()` stay).
  Every call site through the secured surface, and every ORM handle the engine reaches a model
  through, moves to the list key.

  ```typescript
  // Before
  const posts = await context.db.blogPost.findMany()

  // After
  const posts = await context.db.BlogPost.findMany()
  ```

  The same member is now also a query value: `.where(...)` composes an immutable read and `.all()` /
  `.first()` are the terminals that run it. A terminal resolves operation-level `query` access, adds
  the access filter as a second entry in the collection's own filter list (nothing is hand-merged),
  enters the engine origin around the ORM call, applies Field Visibility, and returns `[]` / `null`
  on denial — indistinguishable from an empty result.

  ```typescript
  const mine = await context.db.Post.where({ published: true }).all()
  const first = await context.db.Post.where({ authorId: session.userId }).first()
  ```

  `where` takes an equality predicate (`{ column: value }` or `{ column: { equals: value } }`); an
  operator the engine does not lower yet is refused rather than passed through.

  The three read members belong to a list you can query for many rows, so a singleton list does not
  carry them — `get()` stays the way to read one. That matches the type the generator has always
  emitted for a singleton.

  Code the CLI writes into your project moves to the list key with everything else: the feature
  generator's blog and auth pages (`context.db.Post.findMany(…)`), and the Keystone migration guide,
  which now says list names are PascalCase.

  A predicate whose condition is `undefined` is still skipped rather than refused, matching Prisma's
  `undefined`-means-omitted semantics — so an access filter spelled `({ session }) => ({ authorId:
session?.userId })` constrains nothing for an anonymous caller, while the explicit `{ equals:
undefined }` spelling of the same rule is refused. Making the lowering total is the closed Where
  vocabulary's job ([#1147](https://github.com/OpenSaasAU/stack/issues/1147)). Relation-valued `needs` are likewise not yet widened on `all()`/`first()`
  the way `findMany` widens them ([#1149](https://github.com/OpenSaasAU/stack/issues/1149)).

- [#1420](https://github.com/OpenSaasAU/stack/pull/1420) [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03) Thanks [@borisno2](https://github.com/borisno2)! - Rewrite each package README against the Prisma 8 surface

  The READMEs now document the API the packages actually ship, replacing the
  Prisma 7 spellings that no longer resolve.

  Reads compose on `context.db` keyed by the list's PascalCase config key and end
  in a terminal, rather than calling a Prisma delegate:

  ```ts
  const posts = await context.db.Post.where({ status: { equals: 'published' } })
    .orderBy({ createdAt: 'desc' })
    .limit(20)
    .all()

  const post = await context.db.Post.where({ id }).first()
  if (!post) return null
  ```

  `findMany`, `findUnique`, `findFirst` and `count()` are gone; the terminals are
  `all()`, `first()`, `aggregate()` and `nearest()`. A denied read is silent, so
  every `first()` result is a null check.

  Writes take an args object with an identity-only `where`, and a relationship is
  set with `connect` or cleared with `null`:

  ```ts
  const updated = await context.db.Post.update({
    where: { id },
    data: { title, author: { connect: { id: authorId } } },
  })
  ```

  The database config documented in each README is the one `DatabaseConfig`
  carries — `provider: 'postgresql'`, `idField`, `timestamps`, `schemas`,
  `extensions` and `client`. `prismaClientConstructor`, `db.url` and
  `extendPrismaSchema` are gone, and the connection is resolved from the
  environment rather than named in the config.

  Review round two swept each README against the built `.d.ts` rather than against
  another doc, and corrected what the grep-shaped sweep had missed:

  - The UI README's theming block documented bare `--background`/`--primary` HSL
    triplets under a `.dark` class. The shipped contract is `--color-*` tokens in
    `oklch()`, resolved through `light-dark()` and switched by `data-theme` — the
    stylesheet's own header says the design exists "without a duplicated `.dark`
    block". Its primitives list also omitted eight real exports (`Textarea`,
    `Popover`, `Calendar`, `TimePicker`, `DateTimePicker`, `Combobox`, `Badge`,
    `Avatar`), and two samples read `config.lists` without awaiting `config`.
  - The tiptap README reused a filter-returning `AccessControl` rule as
    **field-level** `access.update`. `FieldAccess` types those slots as
    boolean-returning, so that is a type error and a runtime
    `InvalidFieldAccessResultError`, not a scoped update.
  - The storage README's upload route was the last copy still casting
    `formData.get(...) as string` / `as 'file' | 'image'` off a
    `FormDataEntryValue | null`.
  - The auth README's Account shape named `providerId: 'credentials'`; better-auth
    1.7 uses `'credential'` for email/password, and the model carries `issuer`.
  - The Vercel Blob README passed `cacheControl` to `vercelBlobStorage()`. The
    provider option is `cacheControlMaxAge` (a number of seconds);
    `VercelBlobStorageConfig` carries an index signature, so the wrong spelling
    type-checked and was silently ignored.

  Round three corrected what round two's sweeps could not see, each having keyed
  on where a construct sat rather than on what it was:

  - The Vercel Blob README's **options listing** still named `cacheControl` 112
    lines above the call site round two fixed, so the page contradicted itself and
    the half a reader consults first was the wrong half.
  - Sixteen hook samples across the docs and the core, cli and example READMEs
    destructured a member the `delete` branch of its args union does not carry, so
    the destructure failed before any in-body `operation` guard could narrow. Three
    more named an argument on no branch at all: `value` and `inputValue` on
    `resolveInput`/`afterOperation`, and `session` on `ResolveInputHookArgs`.
  - The core README carried a third instance of the field-access class — a bare
    `text({ access: … })` excerpt with no enclosing `fields: {` — plus
    `query: true` where `OperationAccess.query` takes a function, a
    `ValidationError` built from a string where the constructor takes `string[]`,
    and a stale claim that `password()` is excluded from reads.
  - The cli README's "What it does" block under `opensaas db update` described
    `opensaas dev`, and called `migrate` a command group when it has no
    subcommands.

- [#1420](https://github.com/OpenSaasAU/stack/pull/1420) [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03) Thanks [@borisno2](https://github.com/borisno2)! - A plugin's write of a column it owns runs no hook, which stops it destroying derived fields

  An embedding is write-denied to application code, so the RAG plugin's generation hook
  wrote it through `sudo().db.<list>.update()`. That is an ordinary secured write, so it
  re-ran the list's **whole** hook pipeline carrying the embedding column and nothing else —
  and a list-level `resolveInput` that derives one field from other input, the pattern
  `CLAUDE.md` documents, then recomputed the derived field from values that were not there:

  ```typescript
  Article: list({
    fields: {
      title: text(),
      body: text(),
      content: text(),
      contentEmbedding: embedding({ sourceField: 'content', dimensions: 3 }),
    },
    hooks: {
      // Ran a second time on the plugin's write, with `title` and `body` absent
      resolveInput: ({ resolvedData }) => ({
        ...resolvedData,
        content: [resolvedData.title, resolvedData.body].join(' '),
      }),
    },
  })
  ```

  `create({ data: { title: 'red', body: 'hot' } })` committed `content: 'red hot'` and then
  overwrote it with `' '` — the join of two `undefined`s — and embedded that. No error, no
  log: the row and its vector were both silently wrong. The write threw on every invocation
  before the Write Pipeline landed, so this was only reachable once generation began running.

  The plugin's write no longer goes through `context.db`. Core owns it as a single-field
  write, `writePluginOwnedField`, exported from `@opensaas/stack-core/extend` for any plugin
  that injects a field it computes:

  ```typescript
  import { writePluginOwnedField } from '@opensaas/stack-core/extend'

  runtime: (context) => ({
    [WRITE_VECTOR]: async (listName, id, fieldName, value) =>
      await writePluginOwnedField({ context, listName, id, fieldName, value }),
  })
  ```

  It splits the value through the field's own `splitColumns` exactly as the Write Pipeline
  does, issues one scoped `UPDATE`, and runs no hook.

  It reaches no field but the one named, and that is enforced rather than asked of the
  caller: the field is resolved against the config the context was built from, so the
  columns written are that field's own and the caller passes no layout. A list or a field
  the config does not declare — including one named for a key it inherits from
  `Object.prototype`, which a bare lookup answers for — is refused by name, as is a context
  carrying no config, as is an `undefined` value, which would otherwise wipe a multi-column
  field and no-op a single-column one, two outcomes for one input. This narrows the escalated
  `db` update it replaces, which could write any column on the row, but it is not a privilege
  boundary: a plugin holding `context.ormHandle` can already write anything, and this refuses
  the mistake rather than the intent.

  It takes the `AccessContext` `Plugin.runtime` receives as its first argument; the
  `StackContext` `getContext` returns carries no ORM handle and is refused by name. That
  second argument, `sudo`, is now declared as the `StackContext` it always was — a plugin
  reaching `sudo().db` is unaffected, one reaching `ormHandle` off it was already getting
  `undefined` and now fails to compile. See ADR-0068.

  A write refused by name is a wiring defect that fails identically on every row, so the RAG
  plugin's failure log now reports all three refusals — and `WriteCollectionMissingError`
  beside them — as the standing defect they are, rather than telling the reader to retry a
  write that can never succeed.

  What changes for an application: a list hook no longer fires a second time when the plugin
  writes a generated column, so one logical change now fires one side effect. Nothing about
  `context.db` changes — an application write runs the pipeline exactly as before, and
  `embedding({ allowManualWrites: true })` still writes through it.

- [#1420](https://github.com/OpenSaasAU/stack/pull/1420) [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03) Thanks [@borisno2](https://github.com/borisno2)! - Remove the PSL-shaped and TypeScript-face members from the field-builder contract

  **Third-party field packages must migrate.** The generator emits a TypeScript
  contract module, not PSL (ADR-0040), and reads a field's TypeScript face from
  `outputType`/`inputType` (ADR-0052). Nothing consulted the PSL-shaped members
  any more, so they are gone from `BaseFieldConfig` and from every builder:

  - `getPrismaType`
  - `getPrismaColumns`
  - `getPrismaRelation`
  - `getTypeScriptType`
  - `getTypeScriptImports`
  - `resultExtension`
  - `VirtualField.outputType` (the required `string` narrowing; the optional
    `outputType: TypeDescriptor` on `BaseFieldConfig` is what a virtual field
    declares now)

  The `PrismaRelationResult`, `MultiColumnPrismaResult` and `ResultExtensionConfig`
  types they were shaped by are removed with them.

  Migrating a field builder — describe the column instead of the PSL line:

  ```ts
  // Before
  export function slug(options?: Omit<SlugField, 'type'>): SlugField {
    return {
      type: 'slug',
      ...options,
      getZodSchema: () => z.string().optional(),
      getPrismaType: () => ({ type: 'String', modifiers: '? @unique' }),
      getTypeScriptType: () => ({ type: 'string', optional: true }),
    }
  }

  // After
  export function slug(options?: Omit<SlugField, 'type'>): SlugField {
    return {
      type: 'slug',
      ...options,
      getZodSchema: () => z.string().optional(),
      getContractField: (fieldName) => ({
        kind: 'column',
        name: fieldName,
        type: { pack: 'pg', type: 'text' },
        nullable: true,
        unique: true,
      }),
    }
  }
  ```

  A field whose TypeScript face differs from its column's codec type declares it
  directly, rather than through `resultExtension` or `getTypeScriptType`:

  ```ts
  // Before
  resultExtension: { outputType: "import('@my/pkg').Metadata | null" },
  getTypeScriptType: () => ({ type: 'Metadata | null', optional: true }),
  getTypeScriptImports: () => [{ names: ['Metadata'], from: '@my/pkg' }],

  // After — the import is inline, so no separate import declaration is needed
  outputType: "import('@my/pkg').Metadata | null",
  inputType: "File | import('@my/pkg').Metadata | null",
  ```

  A field spanning several physical columns returns `{ kind: 'columns', columns }`
  from `getContractField` and keeps `getColumnNames`/`assembleColumns`/`splitColumns`.

  **The generate-time gate moved with the contract.** `validateFieldConfig` now
  requires `getContractField` and `getZodSchema` from a stored field (a
  relationship only the former), and additionally `outputType` from a field that
  has no single column to be typed from — one whose descriptor is
  `kind: 'columns'` or `kind: 'computed'`. Both are read off the descriptor, so a
  `computed` field carries the obligation whether or not its builder also sets the
  `virtual` flag that core's own `virtual()` sets alongside it. That closes a hole
  where such a field passed
  the gate, generated successfully, and left every consumer reading it as
  `unknown` (issue [#1292](https://github.com/OpenSaasAU/stack/issues/1292)). `FieldConfigValidationError.missingMethod` is renamed
  to `missingMember` to carry `outputType` alongside the two methods.

  `validateFieldConfig`'s signature changed with it: `listKey` and a new fourth
  `config` argument are both **required**, because they are what
  `getContractField` takes and reading the descriptor is what makes the rule
  decidable. The optional `getColumnNames` is not consulted — it is a separate
  member that only travels with `kind: 'columns'` by convention, so reading it
  would both miss a `columns` field that does not implement it ([#1292](https://github.com/OpenSaasAU/stack/issues/1292)'s hole) and
  wrongly demand `outputType` from a single-column field that does.
  `FieldConfigValidationError.listKey` is likewise no longer optional.

  The gate swallows a throw out of `getContractField`: that is a field's own
  refusal seam (`embedding()` throws there for an impossible `dimensions`).
  `opensaas generate` runs this gate first of all, and its config-surface step —
  `validateDatabaseConfig` → `validateExtensionPacks` — re-reads every descriptor
  straight afterwards and reports the throw as a `field-descriptor-error` refusal
  carrying the field's own message, so the run still fails with
  `List "<List>": fields.<field> cannot describe its contract column — <message>`
  rather than a raw stack trace. Derivation is never reached.

  `inputType` is never required by the generator. On a single-column field its
  absence means the column's own input type; a `kind: 'columns'` field has no
  single column for that to name, so it should declare `inputType` alongside
  `outputType` — every multi-column field in this repo does, and what the
  generator emits for one that does not is untested.

  **A field-level hook's value type is resolved from the field key, and is
  `unknown` when there is no single key to resolve.** `FieldHooks`'
  `resolveInput`/`resolveOutput` positions used to be typed from the deleted
  `getTypeScriptType`. `FieldHooks<TTypeInfo, 'title'>` now resolves to the
  field's statically declared `outputType`, or else to the property the generated
  `Lists.<List>.Item` carries for it.

  But `BaseFieldConfig.hooks` cannot pin a field key — a builder is written
  before it knows where it is mounted — so through the config surface
  (`list<Lists.Post.TypeInfo>({ fields: { title: text({ hooks }) } })`) the
  instantiation is `FieldHooks<TTypeInfo>`, whose key is the union of every field
  on the list, and the value type is **`unknown`**: the same open type as before
  this change. Resolving that union would type each field's hook by the whole
  row, so a `text()` hook would accept a `Date` and reject its own `string`. An
  honestly `unknown` type is better than a confidently wrong one; narrowing it
  needs the field key threaded into `BaseFieldConfig`, tracked in issue [#1306](https://github.com/OpenSaasAU/stack/issues/1306).

  Two related limits, for the same reason: `lists.ts` emits `Fields` as the field
  _interfaces_, on which `outputType` is optional, so a declared face never
  survives into a generated `TypeInfo` — the declared branch is reachable only
  from a hand-authored one. And a virtual field's hook value stays `unknown`,
  since it has no declared face there and no column in the stored row.

  `db.keystoneCompat`'s implicit empty-string text default is now carried by
  `text()`'s contract column, where the deleted `getPrismaType` used to emit it —
  but only where the field's own create validator accepts **both** the omission
  that default is there to fill **and** the `''` it inserts. Both questions are
  asked of the schema rather than restated, so the column and the validator
  cannot drift apart:

  - a column default drops the column from the required half of the generated
    `CreateInput`, so carrying one where the validator refuses an omission would
    type-check a `create` that then threw `ValidationError`;
  - and the value a column default inserts is never seen by validation — the
    database supplies it — so carrying one where the validator refuses `''`
    would store a row the config forbids on every omitted `create`. That is the
    outcome an explicit `defaultValue: ''` already gets right: it is filled by
    `applyCreateDefaults` before validation and correctly rejected. The two
    spellings of "this column defaults to an empty string" now agree.

  **Known limit: the flag is therefore inert for
  `validation: { isRequired: true }` text — Keystone's commonest text column —
  and for `validation: { length: { min: N } }` with `N` above zero.** Keystone 6
  renders both as `NOT NULL DEFAULT ''`, so a migrating project sees
  `DROP DEFAULT` for them in `migrate diff`. Setting `defaultValue: ''` by hand
  is refused at runtime for the same reason, so the field's validation has to be
  relaxed alongside it. Full parity would need the flag to relax the create
  validator itself, which `getZodSchema` has no config to read; that is a
  separate change. A column made non-null through `db: { isNullable: false }`
  alone still gets the default, as does one carrying only a `length.max`.

  Relatedly, `text()` no longer treats `validation: { length: { min: 0 } }` as
  `min(1)`. A zero minimum now means no minimum, so `''` validates — which is
  what the option says, and what lets such a column keep its compat default
  without the column and the validator disagreeing. `isRequired` still imposes a
  floor of `min(1)` on a field that declares `length: { min: 0 }` or no minimum
  at all, and never lowers a larger declared one — `isRequired` with
  `length: { min: 5 }` is still `min(5)`.

  **Test coverage that thinned.** Three assertions were lost rather than ported,
  and are recorded here so the change is not silent:

  - `select()`'s "falls back to a capitalized `fieldName` when `listName` is not
    provided" — `getContractField` is always given a `listKey`.
  - The quoted-vs-unquoted PSL default rendering for a string versus an enum
    `select()` — the contract carries one `{ kind: 'literal' }` for both.
  - The per-field `getTypeScriptType` blocks in `tests/field-types.test.ts`
    became `expect(field.outputType).toBeUndefined()` — "declares no override",
    which is weaker than the old "text is `string`, optional when not required".
    Column nullability is still asserted on the same fields, and the codec now
    owns the type (ADR-0052), so the fact has moved rather than vanished.

- [#1420](https://github.com/OpenSaasAU/stack/pull/1420) [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03) Thanks [@borisno2](https://github.com/borisno2)! - Correct the RAG agent guidance for the native vector column, and prove the declared-dependency read under exact selection

  `packages/rag/CLAUDE.md` described the world before `embedding()` became a
  pgvector column. Two sections were wrong in ways that produced code that throws:

  - Automatic generation was documented as a field-level `afterOperation` hook
    writing the embedding through `context.db.Article.update(...)`. That write is
    exactly what the field's write denial now refuses. The section describes the
    real path instead — a list-level `afterTransaction` hook, running after the
    commit, writing through the plugin's own escalated path — and points at
    `embedding({ allowManualWrites: true })` for an app that maintains its own
    vectors.
  - The migration guide claimed "Existing embeddings in JSON format are
    compatible" and prescribed `pnpm db:push`. There is no conversion: the vector
    is a `vector(n)` column with a `jsonb` metadata sibling, and an embedding is
    derived data that is regenerated from its source text.
  - The guide now says how the schema change is actually applied, because
    `db:update` is not `db:push`'s drop-in replacement. `opensaas db update` opens
    no connection of its own — it hands the request to a running `opensaas dev`
    loop and exits non-zero when none is listening — so locally the loop applies
    the change (`pnpm dev`, against `DATABASE_URL` when set and the Dev database
    otherwise), a destructive plan such as a dimension change needs
    `pnpm db:update --confirm <database name>` from a second terminal, and a
    deployment has no loop at all and migrates with `prisma migration plan` then
    `prisma db migrate`.
  - Automatic generation is gated on `autoGenerate` alone; a field carrying it
    with no `sourceField` is a config error that `pnpm generate` throws on, not a
    silent skip. Re-saving a row's source field is what regenerates its embedding
    after a dimension change, and the recipe now says so: a null vector reads back
    as no stored embedding at all, so the `sourceHash` gate has nothing to match
    and does not short-circuit.

  `examples/rag-ollama-demo`'s README described `pnpm generate` as writing "the
  contract's own migrations". It writes the Contract module and `prisma.config.ts`,
  emits `prisma/contract.json` and `prisma/contract.d.ts` — both of which have to
  be committed — and seeds only declared extension packs' spaces under
  `migrations/`. The app's own schema history comes from `prisma migration plan`.

  The CLI's field-package contract test now reads a multi-column storage field
  through a real table under `.select()`, with a computed field that declares it
  and an identical one that declares nothing:

  ```typescript
  badge: virtual({
    type: 'string',
    needs: ['hero'],
    hooks: { resolveOutput: ({ item }) => heroOf(item) },
  })
  ```

  The declaring hook receives the assembled value — the widening resolves the
  logical key to its part columns — and the non-declaring one reads `undefined`
  on the same row.

- [#1420](https://github.com/OpenSaasAU/stack/pull/1420) [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03) Thanks [@borisno2](https://github.com/borisno2)! - Correct the RAG guidance's own usage examples so they compile against the real
  signatures, and point the README at the examples that exist.

  `chunkText`'s entry in the export list was corrected last round; its usage
  example 439 lines below was not, and passed `maxTokens`/`overlap` — the
  field-level `ChunkingConfig` names, not `ChunkingOptions`. It also fed the
  returned `TextChunk[]` straight to `embedBatch(string[])`. Both now compile:

  <!-- doc-check: excuses="provider" reason="a bare name the prose supplies" -->

  ```typescript
  const chunks = chunkText(longDocument, {
    strategy: 'recursive',
    chunkSize: 500,
    chunkOverlap: 50,
  })

  const vectors = await provider.embedBatch(chunks.map((chunk) => chunk.text))
  ```

  Sweeping the rest of the file against the source turned up the same class in the
  custom-provider example. `registerEmbeddingProvider`'s factory is handed the
  whole `EmbeddingProviderConfig` union, whose custom member is an open
  `{ type: string; [key: string]: unknown }`, so `config.model` arrives as
  `unknown` and `config.dimensions` is absent from `OpenAIEmbeddingConfig`, so it
  is not readable off the union. Reading them straight onto the returned
  `EmbeddingProvider` was two type errors; the example now narrows both, and says
  why:

  ```typescript
  registerEmbeddingProvider('custom', (config) => {
    const model = typeof config.model === 'string' ? config.model : 'custom-embed'
    const dimensions =
      'dimensions' in config && typeof config.dimensions === 'number' ? config.dimensions : 768

    return {
      type: 'custom',
      model,
      dimensions,
      async embed(text) {
        return [/* vector */]
      },
      async embedBatch(texts) {
        return [[/* vectors */]]
      },
    }
  })
  ```

  The README's Examples section pointed at `examples/rag-demo`, which does not
  exist, and credited it with MCP integration and multiple providers, which
  neither real example has. It now names `examples/rag-ollama-demo` and
  `examples/rag-openai-chatbot` and says what each actually demonstrates.

  The sweep that found those was then run over every fenced TypeScript block in
  the RAG guidance rather than the lines a grep implicated: each block compiled
  against this branch's own built declarations, and each block that redeclares an
  exported type checked for structural equivalence with the real one. That second
  check is what caught the `EmbeddingProvider` interface documenting `embedBatch`
  as optional when it is required — a block declaring its own copy of a type
  compiles against that copy, so nothing else would have. Also corrected across
  the guidance:

  - The Cohere and HuggingFace factory registrations passed the config union
    straight into constructors typed `CohereConfig` / `HuggingFaceConfig`; both
    now narrow with the same `in` guard.
  - The "internal provider registry" sketch invented a `Factory` type and
    constructed built-in providers off the un-narrowed union — the very defect
    corrected twenty lines below it. It is now the registry's real signature,
    with the reason narrowing is needed stated as prose.
  - A retry loop read `lastError` before definite assignment and cast with `as
Error`; a monitoring example read `.message` off `unknown`; a cost table was
    indexed by a free `string`. All three now narrow properly.
  - Blocks that used `createEmbeddingProvider`, `getContext`, `text`,
    `SearchResult` or `EmbeddingProvider` without importing them now import them.
  - Multi-vector search annotated `nearest()`'s result as `SearchResult`; that is
    what `semanticSearch()` and `findSimilar()` return. `nearest()` returns
    `NearestMatch` from `@opensaas/stack-core`.
  - The "Rate Limiting" recipe had the reader hand-write a `RateLimiter` class
    into `lib/rate-limiter.ts`. `RateLimiter` is already exported from
    `@opensaas/stack-rag/runtime` — a different shape under the same name, so
    following the guide collides with the package. The recipe is now the shipped
    class: `new RateLimiter(100)` and `await limiter.waitForSlot()`.
  - The reference's `SearchResult` sketch wrote `SearchResult<T>` where the
    package declares `SearchResult<T = unknown>`, making the bare `SearchResult`
    the reference uses elsewhere an arity error the package does not have.

  Two types spell chunking options: `ChunkingOptions` (`chunkSize`/`chunkOverlap`)
  for `chunkText()` and `generateEmbedding()`; and `BuildTimeConfig`
  (`chunkSize`/`chunkOverlap` again, in characters).

  `ChunkingOptions`' unit depends on the strategy, so stating it flatly would be
  wrong. Under `recursive`, `sentence` and `sliding-window` its numbers are
  characters. Under `token-aware` they are tokens: `chunkText` hands `chunkOverlap`
  to `tokenAwareChunk`, which multiplies it by ~4 characters per token, and does
  the same to `chunkSize` when no `tokenLimit` is given. The `token-aware` example
  in the advanced guide already said so inline (`chunkOverlap: 50, // Overlap in
tokens`) and was correct.

  (A field-level `chunking:` option, `ChunkingConfig`, existed at the time of this
  correction and is the third type this paragraph originally counted. A later
  patch removed it — it was accepted by `embedding()`/`searchable()` and never
  read by the generation hook — so the unit distinction this changeset drew for
  it no longer applies to anything shipped.)

- [#1561](https://github.com/OpenSaasAU/stack/pull/1561) [`57ce2d1`](https://github.com/OpenSaasAU/stack/commit/57ce2d11880065ba8fec7930abe445a299c90357) Thanks [@borisno2](https://github.com/borisno2)! - `ChunkingConfig`'s `strategy` field used a type also named `ChunkingStrategy`
  exported from `@opensaas/stack-rag/runtime` — a different union (it lacks
  `'none'`, has `'token-aware'`), so the two disagreed under the same name.
  `ChunkingConfig`'s union is now exported as `ChunkingConfigStrategy`;
  `chunkText`'s `ChunkingStrategy` from `@opensaas/stack-rag/runtime` is
  unchanged.

  ```typescript
  // Before
  import type { ChunkingStrategy } from '@opensaas/stack-rag'

  // After
  import type { ChunkingConfigStrategy } from '@opensaas/stack-rag'
  ```

- [#1420](https://github.com/OpenSaasAU/stack/pull/1420) [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03) Thanks [@borisno2](https://github.com/borisno2)! - Render `embedding()` fields in the admin UI, and stop serialising vectors to the browser

  The `embedding` field type had no admin UI component, so every embedding column
  rendered as `Unsupported field type: embedding`. Worse, the item form still sent
  the field's value back on save, which the field's own write deny then refused —
  so **an item with an embedding field could not be saved from the admin UI at
  all** (`Validation failed: Cannot update "contentEmbedding": field-level access
denied.`).

  `@opensaas/stack-rag/components/register` registers a read-only renderer for the
  field and a list-table Cell. The registries live in the browser bundle, so the
  import belongs in a client component:

  ```tsx
  // app/admin/[[...admin]]/FieldRegistration.tsx
  'use client'

  import '@opensaas/stack-rag/components/register'

  export function FieldRegistration() {
    return null
  }
  ```

  ```tsx
  // app/admin/[[...admin]]/page.tsx
  <>
    <FieldRegistration />
    <AdminUI context={context} config={config} /* ... */ />
  </>
  ```

  `ui.showVector` and `ui.showMetadata` were a documented surface with nothing
  behind them; they now drive that renderer — and the page payload, not just the
  display. A vector the admin UI does not render is no longer serialised to the
  browser, so the default (`showVector: false`) keeps a 768- or 1536-float array
  out of every admin page:

  ```typescript
  contentEmbedding: embedding({
    sourceField: 'content',
    ui: { showVector: true }, // opt in to rendering (and shipping) the vector
  })
  ```

  An embedding is also out of the default list-table columns, since a vector is
  unreadable in a table; naming it in `ui.listView.initialColumns` still shows it.

  In `@opensaas/stack-ui`, a field's `ui.valueForClientSerialization` now runs on
  the list-view path as well as the item form. The list table serialises whole
  rows rather than only the columns it renders, so a field withheld from the
  default columns still reached the browser in full. Any field declaring that
  transform now has it honoured on both paths.

### Patch Changes

- [#1782](https://github.com/OpenSaasAU/stack/pull/1782) [`df052c2`](https://github.com/OpenSaasAU/stack/commit/df052c26942001262ad90670ec60139b2fbc9689) Thanks [@dependabot](https://github.com/apps/dependabot)! - Upgrade to Prisma ORM 8.0.0-rc.17 (CLI rc.22); `opensaas db update --plan <id>` now consents with `--delete`/`--allow` per subject instead of `--confirm`.
  Run Prisma's `data-type-in-contract` upgrade script and `pnpm generate` to re-emit committed contracts.

- [#1420](https://github.com/OpenSaasAU/stack/pull/1420) [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03) Thanks [@borisno2](https://github.com/borisno2)! - Export the access-filter builder from the public entry

  `checkAccess`, `mergeFilters` and `checkCreateAccess` — the operation-level
  access primitives — are now supported API on `@opensaas/stack-core`, with TSDoc. A
  package that reads outside `context.db` (a vector search issuing its own SQL, a
  plugin composing a filter) imports them instead of carrying a copy that drifts
  from the engine's own evaluation (ADR-0038, ADR-0057):

  ```typescript
  import { checkAccess, mergeFilters } from '@opensaas/stack-core'

  const result = await checkAccess(config.lists.Post.access?.operation?.query, {
    session: context.session,
    context,
  })

  // `null` is the Silent failure signal: denied, so do not query at all.
  const where = mergeFilters(callerWhere, result)
  if (where === null) return []
  ```

  An absent rule denies. A filter result is ANDed with the caller's `where`, never
  merged key-by-key, so it can only ever narrow what the caller asked for. Gate a
  `create` with `checkCreateAccess`, which refuses a filter result rather than
  reading it as an allow (ADR-0030). All three scope rows, not fields: field-level
  `read` access runs inside `context.db`, so a caller reading outside it is
  responsible for field visibility itself.

  `@opensaas/stack-rag` drops its own copies of both — the ones ADR-0038 names as
  the reason this export exists — and calls core's. Behaviour is unchanged;
  `buildAccessControlFilter`, `mergeAccessFilter` and `prismaFilterToSQL` keep
  their signatures.

- [#1607](https://github.com/OpenSaasAU/stack/pull/1607) [`e1a2a20`](https://github.com/OpenSaasAU/stack/commit/e1a2a2080f8bf0fa9bd0bde82dbc92428ed5d0cb) Thanks [@borisno2](https://github.com/borisno2)! - Keep OpenAI provider unit tests deterministic and offline-safe

- [#1851](https://github.com/OpenSaasAU/stack/pull/1851) [`b79436b`](https://github.com/OpenSaasAU/stack/commit/b79436b34e1f1ad84c70efc2c4aaad1a64e27717) Thanks [@borisno2](https://github.com/borisno2)! - Fix a slow, superseded embedding generation overwriting a newer one: the write is now skipped unless the source text still matches what was embedded (`writePluginOwnedField` accepts `onlyIfUnchanged`).

- [#1729](https://github.com/OpenSaasAU/stack/pull/1729) [`8d8a338`](https://github.com/OpenSaasAU/stack/commit/8d8a338ea4606b03ef859c4128b93b40a5fc9a21) Thanks [@borisno2](https://github.com/borisno2)! - Publish only `dist`, and docs; tarballs no longer include src, tests, compiled test files or build logs.

- [#1420](https://github.com/OpenSaasAU/stack/pull/1420) [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03) Thanks [@borisno2](https://github.com/borisno2)! - Fix pgvector semantic search calling `$queryRawUnsafe` without its receiver, which turned every search into a `TypeError` instead of a query.

- [#1492](https://github.com/OpenSaasAU/stack/pull/1492) [`e51513e`](https://github.com/OpenSaasAU/stack/commit/e51513e18a38334a5badc1583734d6a597773f39) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas generate` now loads the project's `.env` before reading the config, the same as `opensaas dev`, so a config that reads `process.env` at module scope sees consistent values under both commands. `@opensaas/stack-rag`'s runtime no longer loads `.env` as a side effect of import — a script that needs it now loads it explicitly (e.g. `tsx --env-file-if-exists=.env`).

- [#1514](https://github.com/OpenSaasAU/stack/pull/1514) [`e6a7fb2`](https://github.com/OpenSaasAU/stack/commit/e6a7fb28b57c56743537804231ed40e9d36ca4df) Thanks [@borisno2](https://github.com/borisno2)! - `writePluginOwnedField` now refuses a virtual field by name, instead of falling through to a write the database rejects as an unknown column and the RAG plugin then misreports as retryable.

- [#1675](https://github.com/OpenSaasAU/stack/pull/1675) [`b24c83b`](https://github.com/OpenSaasAU/stack/commit/b24c83b76ae5e3d8d434fd97400aac5000ff59bd) Thanks [@borisno2](https://github.com/borisno2)! - Fix a security leak where a session denied read access to an `embedding()`'s `sourceField` could still read the embedding's vector, its `sourceHash`, and rank rows with `nearest()` (issue [#1627](https://github.com/OpenSaasAU/stack/issues/1627), ADR-0045 amended).

- [#1522](https://github.com/OpenSaasAU/stack/pull/1522) [`c322241`](https://github.com/OpenSaasAU/stack/commit/c322241a7a8a293ce6824df13dcb9765cd9479a2) Thanks [@borisno2](https://github.com/borisno2)! - Add a `typecheck` script to every package, covering `tests/**/*` alongside `src/**/*` (not just what `build` compiles), and fix the type errors it surfaced in existing test files.

- [#1791](https://github.com/OpenSaasAU/stack/pull/1791) [`7199190`](https://github.com/OpenSaasAU/stack/commit/71991907668d52ef6377432cd6bc28768d1f7529) Thanks [@borisno2](https://github.com/borisno2)! - `pnpm generate` now warns for each `embedding({ index })` field that no vector index is built, and the `index` docs no longer pin a pgvector version.

- [#1420](https://github.com/OpenSaasAU/stack/pull/1420) [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03) Thanks [@borisno2](https://github.com/borisno2)! - Declare the Node >=22.18.0 floor in `engines`.

- [#1540](https://github.com/OpenSaasAU/stack/pull/1540) [`06c1725`](https://github.com/OpenSaasAU/stack/commit/06c172533c416350e3b6e1960eb606c15a829ea8) Thanks [@borisno2](https://github.com/borisno2)! - Fix `findSimilar`'s `excludeSelf` overwriting a caller's own `id` predicate in `where` instead of combining with it.

- [#2005](https://github.com/OpenSaasAU/stack/pull/2005) [`fb6a598`](https://github.com/OpenSaasAU/stack/commit/fb6a598b7c06f39d6d9ac26a8d8d9d6ae21aa4ce) Thanks [@borisno2](https://github.com/borisno2)! - The RAG plugin's `afterTransaction` failures now reach `onAfterTransactionError` instead of the plugin's own logging.

- [#2005](https://github.com/OpenSaasAU/stack/pull/2005) [`fb6a598`](https://github.com/OpenSaasAU/stack/commit/fb6a598b7c06f39d6d9ac26a8d8d9d6ae21aa4ce) Thanks [@borisno2](https://github.com/borisno2)! - `embedding()` honours `access.write: 'hooks'` and keeps only `read` and `allowCreateDefault` from a caller's access when manual writes are off.

- [#1873](https://github.com/OpenSaasAU/stack/pull/1873) [`67fba12`](https://github.com/OpenSaasAU/stack/commit/67fba1209842ba2c4560aba96a2c66202eacd0b7) Thanks [@borisno2](https://github.com/borisno2)! - `searchable()` now requires a `text()` source: other types fail `opensaas generate`, and a non-string source value at runtime logs a one-time warning instead of silently skipping the embedding.

- [#1786](https://github.com/OpenSaasAU/stack/pull/1786) [`c76d75e`](https://github.com/OpenSaasAU/stack/commit/c76d75ea557057b3336ba0063f1788b634f6fed9) Thanks [@borisno2](https://github.com/borisno2)! - Clear the stored embedding when its source becomes empty or null, and when regeneration fails on update, so `nearest()` stops matching deleted text.

- [#1844](https://github.com/OpenSaasAU/stack/pull/1844) [`b72b4a8`](https://github.com/OpenSaasAU/stack/commit/b72b4a8ff8f21b3d0fc15dfb131060260e5357b3) Thanks [@borisno2](https://github.com/borisno2)! - `semantic_search_<list>` now honours the list's `mcp.enabled: false`, `mcp.tools.read: false` and read scope.

- [#2019](https://github.com/OpenSaasAU/stack/pull/2019) [`2e2814e`](https://github.com/OpenSaasAU/stack/commit/2e2814e35ddb7c9c96d529b84af535c286183cbe) Thanks [@borisno2](https://github.com/borisno2)! - Cap the `semantic_search_<list>` MCP tool's `limit` at 100.

- [#1556](https://github.com/OpenSaasAU/stack/pull/1556) [`477a75b`](https://github.com/OpenSaasAU/stack/commit/477a75bbfd2ee6e95ed78941b837cad7eea6a5f1) Thanks [@borisno2](https://github.com/borisno2)! - Fix a read-restricted `embedding()` field re-embedding on every write forever: the regeneration skip read the stored hash off the write's own Field-Visibility-filtered projection instead of the row, so a session denied read on the field always saw `undefined` and paid for a fresh provider call on every subsequent write ([#1282](https://github.com/OpenSaasAU/stack/issues/1282)). The regeneration check now costs one extra id-scoped read per write on a list with an `autoGenerate` embedding field, whether or not the field is read-restricted — a fixed, small price for correctness the in-memory comparison could no longer pay for.

  `@opensaas/stack-core` gains `readPluginOwnedRow` and `HandlelessPluginFieldReadError` from `@opensaas/stack-core/extend` — the read-side twin of `writePluginOwnedField` (ADR-0068), for a plugin that needs to see a row as persisted rather than through the caller's access-controlled projection:

  ```typescript
  import { readPluginOwnedRow } from '@opensaas/stack-core/extend'

  const row = await readPluginOwnedRow({ context, listName: 'Article', id })
  ```

- [#1528](https://github.com/OpenSaasAU/stack/pull/1528) [`dd30746`](https://github.com/OpenSaasAU/stack/commit/dd30746f510deec405473354502640de67033a31) Thanks [@borisno2](https://github.com/borisno2)! - Remove `chunking` from `embedding()`, `searchable()` and `ragPlugin()`: it was accepted and silently ignored, since a field is one native vector column per row. Long documents now need a dedicated per-chunk list — documented in the RAG how-to guide.

- [#1527](https://github.com/OpenSaasAU/stack/pull/1527) [`ebdd6c6`](https://github.com/OpenSaasAU/stack/commit/ebdd6c6c8f57a868213f3447c460784b9509892d) Thanks [@borisno2](https://github.com/borisno2)! - `OllamaEmbeddingProvider` now refuses a missing or non-positive-integer `dimensions`, naming the model and the bad value, instead of silently accepting it — `dimensions` decides the generated column's width, so a bad value should fail loudly rather than propagate. The `registerEmbeddingProvider('custom', ...)` example in the RAG guidance is corrected to match: it now refuses a missing/invalid `dimensions` instead of silently defaulting to 768.

- [#1476](https://github.com/OpenSaasAU/stack/pull/1476) [`6f3db44`](https://github.com/OpenSaasAU/stack/commit/6f3db44a21aedf7cbbe86981a885394bc19ec2da) Thanks [@borisno2](https://github.com/borisno2)! - Fix flaky `ProcessingQueue` concurrency test: assert peak in-flight processor calls instead of wall-clock duration.

- [#1512](https://github.com/OpenSaasAU/stack/pull/1512) [`3e04870`](https://github.com/OpenSaasAU/stack/commit/3e04870f2ed36948f784325ea268bba4d82aef4d) Thanks [@borisno2](https://github.com/borisno2)! - Fix the generation hook's escalated-write lookup throwing past its guard on a missing plugin context, which surfaced as a failure off an already-committed write instead of being logged as a standing defect.

- [#1534](https://github.com/OpenSaasAU/stack/pull/1534) [`bb37e04`](https://github.com/OpenSaasAU/stack/commit/bb37e04003946eea4396efc90d42d067de6276e3) Thanks [@borisno2](https://github.com/borisno2)! - Fix a field-level `resolveOutput`/`resolveInput` hook typing `value` as `unknown` at the real `list<Lists.X.TypeInfo>({...})` instantiation. `BaseFieldConfig` and every field builder now take a second `TKey` type parameter pinning the field's own key, so e.g. a `text()` field's `resolveOutput` sees `string` instead of `unknown`, and a mismatched return type is a compile error ([#1306](https://github.com/OpenSaasAU/stack/issues/1306)).

  Compatibility note: a third-party field builder that hasn't adopted the new `TKey` parameter (the single-parameter `BaseFieldConfig<TTypeInfo>` shape the docs previously showed) now fails to compile — not merely loses hook precision — when mounted inside a `list<Lists.X.TypeInfo>({...})`-typed config, even with no custom `hooks` declared. The no-explicit-`TypeInfo` authoring flow (`list({ fields: {...} })`) is unaffected either way. Every field builder in this monorepo (core, tiptap, rag, storage) is already updated.

- [#1541](https://github.com/OpenSaasAU/stack/pull/1541) [`e589b2c`](https://github.com/OpenSaasAU/stack/commit/e589b2c445d81c82b8645cb95c2a67eb199ddda3) Thanks [@borisno2](https://github.com/borisno2)! - `OllamaEmbeddingProvider.embed()` now fails with a named error (model, declared dimensions, real dimensions) when the model's returned vector doesn't match the declared `dimensions`, instead of writing a mismatched column that only surfaces as an opaque failure at search time.

- [#1532](https://github.com/OpenSaasAU/stack/pull/1532) [`f9b4e2c`](https://github.com/OpenSaasAU/stack/commit/f9b4e2cd5ee2e6db5ad23ca3e13e07635291747d) Thanks [@borisno2](https://github.com/borisno2)! - Fail a package's vitest run with a named, actionable error when its `dist/` was not built from its current `src/`, instead of silently testing stale built output through a cross-package import or a spawned CLI binary.

- [#1553](https://github.com/OpenSaasAU/stack/pull/1553) [`4aa951e`](https://github.com/OpenSaasAU/stack/commit/4aa951e634e74e15572416bf4e42dde35d078194) Thanks [@borisno2](https://github.com/borisno2)! - Fix the `semantic_search_<list>` MCP tool spreading every embedding column's vector and metadata into each result, burning context and leaking a column that may carry its own read restriction.

- [#2026](https://github.com/OpenSaasAU/stack/pull/2026) [`5cdda55`](https://github.com/OpenSaasAU/stack/commit/5cdda55589ea00c3bea0a8d586a758d50ef9dc4c) Thanks [@dependabot](https://github.com/apps/dependabot)! - Upgrade to Prisma ORM 8.0.0-rc.21 (CLI rc.29), and keep accepting a `Date` for a `timestamp()`/`calendarDay()` value in writes and `where` filters.
  Run `pnpm generate` to re-emit committed contracts, and pin your app's `@prisma/orm-*` to `8.0.0-rc.21` and `prisma` to `8.0.0-rc.29`.

- [#1501](https://github.com/OpenSaasAU/stack/pull/1501) [`1cd26c6`](https://github.com/OpenSaasAU/stack/commit/1cd26c68f19fb17e498ab62fcdd97a1cb3925e88) Thanks [@borisno2](https://github.com/borisno2)! - No functional change. The doc-block checker's fragment classifications (issue
  [#1382](https://github.com/OpenSaasAU/stack/issues/1382)) moved off a `file:line`-keyed `scripts/doc-blocks/fragments.json` and
  onto an HTML comment directly above each classified block, so `packages/rag/CLAUDE.md`,
  `packages/rag/README.md` and `packages/ui/README.md` each gained a few
  invisible `<!-- doc-check: ... -->` comments; no visible text changed.

- [#1523](https://github.com/OpenSaasAU/stack/pull/1523) [`8dba574`](https://github.com/OpenSaasAU/stack/commit/8dba574a966858da2d6238f8f8e3e3f0c938a103) Thanks [@borisno2](https://github.com/borisno2)! - Fix flaky `RateLimiter` under-limit test: assert no throttling delay was scheduled instead of asserting wall-clock duration.

- [#1524](https://github.com/OpenSaasAU/stack/pull/1524) [`daaa764`](https://github.com/OpenSaasAU/stack/commit/daaa764747995ebfd6c15dd644213c7865832a1f) Thanks [@borisno2](https://github.com/borisno2)! - Fix `sourceHash` being written by two disagreeing hash implementations, which made the auto-generation skip never match on a row hashed by the other one and forced a redundant paid re-embed on every subsequent write.

- [#1848](https://github.com/OpenSaasAU/stack/pull/1848) [`1c8f2a0`](https://github.com/OpenSaasAU/stack/commit/1c8f2a0b35ca2dd167151c9c68096f9b810981c3) Thanks [@borisno2](https://github.com/borisno2)! - Peer ranges on `@opensaas/stack-core`, `@opensaas/stack-storage` and `@opensaas/stack-ui` now track the release version instead of `^0`, so a mismatched minor is flagged.

- [#1565](https://github.com/OpenSaasAU/stack/pull/1565) [`3865df1`](https://github.com/OpenSaasAU/stack/commit/3865df15d89a3a99af0584f76d5904cd14936e7b) Thanks [@borisno2](https://github.com/borisno2)! - `semanticSearch()`/`findSimilar()` now refuse a list with no vector column at compile time, matching `nearest()`'s own refusal, instead of accepting any `fieldName` and throwing at runtime.
- Updated dependencies [[`2daa64f`](https://github.com/OpenSaasAU/stack/commit/2daa64f5722b6e85653a0cf834353db070541ab3), [`df052c2`](https://github.com/OpenSaasAU/stack/commit/df052c26942001262ad90670ec60139b2fbc9689), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`05fc094`](https://github.com/OpenSaasAU/stack/commit/05fc0949071feb6c69cb735a82494421e1c7c189), [`56a8ce5`](https://github.com/OpenSaasAU/stack/commit/56a8ce57c8dbde712e885655d9c8c7e786ab9e50), [`33b9c7a`](https://github.com/OpenSaasAU/stack/commit/33b9c7a103e8716fb3fb26745b79a3ff77bd83af), [`de2bd7a`](https://github.com/OpenSaasAU/stack/commit/de2bd7a035ee60fc09d0718885148eeaafecd798), [`dcf3a89`](https://github.com/OpenSaasAU/stack/commit/dcf3a891161bedcab679f79f0332176ab4bafe67), [`49e0bdc`](https://github.com/OpenSaasAU/stack/commit/49e0bdc9dc30158253c5efca7eaee55a0e91db93), [`ef3060c`](https://github.com/OpenSaasAU/stack/commit/ef3060c89a6a122bade9a6a7bb3492c4877e6ab5), [`f55128a`](https://github.com/OpenSaasAU/stack/commit/f55128ade8aff8242b4cc060a354bc970742ce1b), [`5b109f1`](https://github.com/OpenSaasAU/stack/commit/5b109f112ba7259ebc42ac4ac2598ff349e7266b), [`0ef9495`](https://github.com/OpenSaasAU/stack/commit/0ef9495d0f7f53c0a84ac6e5fd0fe3f8da183e4b), [`0ef9495`](https://github.com/OpenSaasAU/stack/commit/0ef9495d0f7f53c0a84ac6e5fd0fe3f8da183e4b), [`6e0db6b`](https://github.com/OpenSaasAU/stack/commit/6e0db6bdc39f047f4eb62523765054826327214e), [`815e88d`](https://github.com/OpenSaasAU/stack/commit/815e88dc05afcfaf09bc7830eaea0667d2432f2c), [`b3b9a36`](https://github.com/OpenSaasAU/stack/commit/b3b9a3695920385a044a970d6abab68b7df39f12), [`fbd9bd5`](https://github.com/OpenSaasAU/stack/commit/fbd9bd5675f1958507da0df01f697845a9332f0c), [`a0d613f`](https://github.com/OpenSaasAU/stack/commit/a0d613fe344e7cc6eca8d1b35171bbbfc0ae2a5b), [`b7aee49`](https://github.com/OpenSaasAU/stack/commit/b7aee491198c6dc7216e7323705ff36e1646e5c5), [`274b0a5`](https://github.com/OpenSaasAU/stack/commit/274b0a57b3e2d307a9d5563b08f8a9d60b3ff7b4), [`6f1a94c`](https://github.com/OpenSaasAU/stack/commit/6f1a94c005b231ea78be8bb9ce0163937bf37fa3), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`d4c0ecd`](https://github.com/OpenSaasAU/stack/commit/d4c0ecd103bd2d31b2a4f459529fc200506874e2), [`5334468`](https://github.com/OpenSaasAU/stack/commit/5334468181b2716897c0fce29965fc590b1dc239), [`be9466e`](https://github.com/OpenSaasAU/stack/commit/be9466e947d04a8091030ffef2588ba5bec431b0), [`efad224`](https://github.com/OpenSaasAU/stack/commit/efad22409032faab300a566f310d4384c4f78aed), [`28795bb`](https://github.com/OpenSaasAU/stack/commit/28795bb0b39c4a6f73c860d16c1b5240aa238f8f), [`7f287d4`](https://github.com/OpenSaasAU/stack/commit/7f287d48579a815c67441c8336b1372d9f41c61e), [`2464809`](https://github.com/OpenSaasAU/stack/commit/24648098371f94ede164021bf8143f4e20102a8b), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`00c3760`](https://github.com/OpenSaasAU/stack/commit/00c3760449f890f5d365798f5b3b3e1367333762), [`17bb5d5`](https://github.com/OpenSaasAU/stack/commit/17bb5d5a3afa78007afdd80eaa5a09f27a408890), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`b79436b`](https://github.com/OpenSaasAU/stack/commit/b79436b34e1f1ad84c70efc2c4aaad1a64e27717), [`b1f838b`](https://github.com/OpenSaasAU/stack/commit/b1f838b2df2aae4e6edf2598b28b6bec2b8bfba7), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`71714f6`](https://github.com/OpenSaasAU/stack/commit/71714f6ea2859455af0203bea6fbd13371a80cb9), [`0c33f68`](https://github.com/OpenSaasAU/stack/commit/0c33f68b5d9449b4cdaecc792815bbd64afd7e9f), [`b1ada12`](https://github.com/OpenSaasAU/stack/commit/b1ada12fffb087487562000b10f8146a0fb80743), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`e5ea5b3`](https://github.com/OpenSaasAU/stack/commit/e5ea5b3bd803106ed00a892ddffcdc365f4cde1e), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`d8d5822`](https://github.com/OpenSaasAU/stack/commit/d8d58220e809ef64d7c63ee26ce9f0f491ac836d), [`d38788f`](https://github.com/OpenSaasAU/stack/commit/d38788fa5aa83308e307b25b606b8b654283fbcc), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`5aa3815`](https://github.com/OpenSaasAU/stack/commit/5aa38159fe5a54f3f0c294cc47f439ec9175d544), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`21bd0d5`](https://github.com/OpenSaasAU/stack/commit/21bd0d53860d8ad2f801c65e83637e523adc19f6), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`8d8a338`](https://github.com/OpenSaasAU/stack/commit/8d8a338ea4606b03ef859c4128b93b40a5fc9a21), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`6b40b3a`](https://github.com/OpenSaasAU/stack/commit/6b40b3aaa6174530a990a8f258778993f9501c98), [`3a60ca8`](https://github.com/OpenSaasAU/stack/commit/3a60ca85a6757ff595ab83fd770d8fb82688e4cc), [`e6a7fb2`](https://github.com/OpenSaasAU/stack/commit/e6a7fb28b57c56743537804231ed40e9d36ca4df), [`99d9870`](https://github.com/OpenSaasAU/stack/commit/99d98700398539b2e145a87b18ab6e6d4df6fac4), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`2ca5582`](https://github.com/OpenSaasAU/stack/commit/2ca5582ef53ce88bc59227526b676ab4065cbfae), [`fb6a598`](https://github.com/OpenSaasAU/stack/commit/fb6a598b7c06f39d6d9ac26a8d8d9d6ae21aa4ce), [`fb6a598`](https://github.com/OpenSaasAU/stack/commit/fb6a598b7c06f39d6d9ac26a8d8d9d6ae21aa4ce), [`f097958`](https://github.com/OpenSaasAU/stack/commit/f097958cba46015072b7b118d1ca78471700571e), [`ee0d3d3`](https://github.com/OpenSaasAU/stack/commit/ee0d3d3e20201e2ad3859f081597fb5e623518eb), [`c1b689a`](https://github.com/OpenSaasAU/stack/commit/c1b689ae2c8783426a684af19e7962346af15124), [`a1dbf13`](https://github.com/OpenSaasAU/stack/commit/a1dbf1360fd2beef632b3575d82d464db6af136a), [`2d5d159`](https://github.com/OpenSaasAU/stack/commit/2d5d159dab277af9b6e29f3b07ce69debeeacce5), [`3e298af`](https://github.com/OpenSaasAU/stack/commit/3e298af86ebfa9c359fb4fbbd8fcde4262fb84c7), [`b784cd9`](https://github.com/OpenSaasAU/stack/commit/b784cd94e44f2a34420a125aff5c099c15e21ba0), [`0a362c3`](https://github.com/OpenSaasAU/stack/commit/0a362c35ee77c90d5cbf3d0fcb24129dc4817179), [`548dd00`](https://github.com/OpenSaasAU/stack/commit/548dd0014551b07c3ff3fefccb2945bb025c6864), [`b019f36`](https://github.com/OpenSaasAU/stack/commit/b019f367a39eff3b8451644b4f66e4c2bc24dd97), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`ad294d8`](https://github.com/OpenSaasAU/stack/commit/ad294d8e934bda0606870078e72e3d0c01a9c9f8), [`d5577eb`](https://github.com/OpenSaasAU/stack/commit/d5577ebc8ec82337482eb759f87913300f198567), [`c322241`](https://github.com/OpenSaasAU/stack/commit/c322241a7a8a293ce6824df13dcb9765cd9479a2), [`405951c`](https://github.com/OpenSaasAU/stack/commit/405951cd67f1127701246364c873b457e39afd04), [`d94c528`](https://github.com/OpenSaasAU/stack/commit/d94c528ab490245a081d7e84b53287559f224866), [`6b9e24e`](https://github.com/OpenSaasAU/stack/commit/6b9e24e348b711a92c9610df554f03098bde97c7), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`e70ab87`](https://github.com/OpenSaasAU/stack/commit/e70ab87f7bae9eccc0212f0d43d58b9dd427394c), [`5c23069`](https://github.com/OpenSaasAU/stack/commit/5c23069861fda7ebfd77ac0726200800b597d60a), [`558198e`](https://github.com/OpenSaasAU/stack/commit/558198e62ffbd5e58d82c97e82534e8ca8d233aa), [`2b17424`](https://github.com/OpenSaasAU/stack/commit/2b1742453308c34e8294785e48f979bee25e75a3), [`e1f93c0`](https://github.com/OpenSaasAU/stack/commit/e1f93c0a9cd2c5e0a5ccb82b8a2cfcce9ef1db0e), [`4cb0892`](https://github.com/OpenSaasAU/stack/commit/4cb0892c7ec815d8f75fd04c8f29f315e98f7c83), [`5432400`](https://github.com/OpenSaasAU/stack/commit/54324009f724168a02b3a5577b0877011748732e), [`9c226fd`](https://github.com/OpenSaasAU/stack/commit/9c226fd95272dbe9a64cd8299734da64ebbc80dc), [`f51ca12`](https://github.com/OpenSaasAU/stack/commit/f51ca12b793c2131e04f6d997af24eb42f2198f0), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`721b7c0`](https://github.com/OpenSaasAU/stack/commit/721b7c0eeca000966c7a419e3946d34cef9b2bc1), [`cae8c1e`](https://github.com/OpenSaasAU/stack/commit/cae8c1e562bf6f780bd2d870948f407dbabbf4fe), [`bc2614f`](https://github.com/OpenSaasAU/stack/commit/bc2614f3ebd662737d22d5e47bf03f26a1aca5a6), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`c3ce7b6`](https://github.com/OpenSaasAU/stack/commit/c3ce7b6f23240144ae424d47685c71c0e553b877), [`7ffacbf`](https://github.com/OpenSaasAU/stack/commit/7ffacbfe1cee35ae7d9922519e94a68c13d0b34b), [`a2c8e59`](https://github.com/OpenSaasAU/stack/commit/a2c8e59e39d303c97dbdb51875261fff0169be8d), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`4af852c`](https://github.com/OpenSaasAU/stack/commit/4af852c8d166e80e9197a7ba97779ff784f42156), [`cf575b0`](https://github.com/OpenSaasAU/stack/commit/cf575b0330f8709096c6097e0a97e9a1ba1291e2), [`e1e0831`](https://github.com/OpenSaasAU/stack/commit/e1e083177640d677bbc3865d2deeae21c718ac55), [`f06fbf4`](https://github.com/OpenSaasAU/stack/commit/f06fbf4055f51946d89c72985176d54f43af217d), [`daf9635`](https://github.com/OpenSaasAU/stack/commit/daf9635f44969051ad9ef4e30a403f7b0c2f0160), [`6d8c6c7`](https://github.com/OpenSaasAU/stack/commit/6d8c6c78d590f0dc804578fd3f8f2b32b02677ce), [`5cfa783`](https://github.com/OpenSaasAU/stack/commit/5cfa7832f48f905391c5a76b979a9ca93024d207), [`10dbc3d`](https://github.com/OpenSaasAU/stack/commit/10dbc3ddbb2df3516a4c0d0b284688276ac29de7), [`a2d6d6e`](https://github.com/OpenSaasAU/stack/commit/a2d6d6e17072f3cd9bd202f40fd1865d0ef8a41d), [`42b141b`](https://github.com/OpenSaasAU/stack/commit/42b141b644fbf90d3d976431557e15a90e9ce518), [`0a18d1f`](https://github.com/OpenSaasAU/stack/commit/0a18d1f74117a61f495870c26c975c49802a1547), [`defbeba`](https://github.com/OpenSaasAU/stack/commit/defbeba0f139501c23d63b34865dbdae43ecf16c), [`a8edbd1`](https://github.com/OpenSaasAU/stack/commit/a8edbd1e7276f8ca1e13747c2f1f4e4c354a782a), [`407c1b8`](https://github.com/OpenSaasAU/stack/commit/407c1b842a35829c4cdfc3b0f4ff99b1e62ce032), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`4ef2ed2`](https://github.com/OpenSaasAU/stack/commit/4ef2ed29a4360206b96a3e46bb6b0d1a59631d5d), [`bd5461a`](https://github.com/OpenSaasAU/stack/commit/bd5461a625f83c3cd4e0df0f533c7fc0b2f4cacd), [`4435b33`](https://github.com/OpenSaasAU/stack/commit/4435b3340a7255ca63f80e53e5195a351647e299), [`c7284be`](https://github.com/OpenSaasAU/stack/commit/c7284be4eb17d27f3dd6b36feee604561df98986), [`96dfeee`](https://github.com/OpenSaasAU/stack/commit/96dfeee7648c0431cb956f15cd5ca4c2210b0afb), [`fd31be5`](https://github.com/OpenSaasAU/stack/commit/fd31be5389b14c6be82bade01c97d0b9df7b06a9), [`e11271b`](https://github.com/OpenSaasAU/stack/commit/e11271b523cf92f9d60236ea02715b1fa87c6028), [`3cb2d50`](https://github.com/OpenSaasAU/stack/commit/3cb2d504e90128dfc7952b19bbea49eabab13f0d), [`79c7674`](https://github.com/OpenSaasAU/stack/commit/79c76749147114d91b1c76669882509489251316), [`caf883a`](https://github.com/OpenSaasAU/stack/commit/caf883a88629ac5eeb41375e220d9c11427edaee), [`32b9afa`](https://github.com/OpenSaasAU/stack/commit/32b9afadab65cbe6445dcd15da8df54218880f7b), [`269165e`](https://github.com/OpenSaasAU/stack/commit/269165e1e6182b1e41f01c13a0e0c08ed5523644), [`8fe4ea2`](https://github.com/OpenSaasAU/stack/commit/8fe4ea2a52e2e0202c4568fca46d1da76a87652d), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`b1fec28`](https://github.com/OpenSaasAU/stack/commit/b1fec28fa5c07fe5aa8d3ba15e07f269bf1c645b), [`27d91d5`](https://github.com/OpenSaasAU/stack/commit/27d91d54fcd79122dfe695b5dea94c14572a2b98), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`477a75b`](https://github.com/OpenSaasAU/stack/commit/477a75bbfd2ee6e95ed78941b837cad7eea6a5f1), [`5aa3815`](https://github.com/OpenSaasAU/stack/commit/5aa38159fe5a54f3f0c294cc47f439ec9175d544), [`22f03bc`](https://github.com/OpenSaasAU/stack/commit/22f03bca2f190a9c1d854e22efe5beb3807da264), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`12bd183`](https://github.com/OpenSaasAU/stack/commit/12bd183112000abe7d34487ee0f8c874b5623507), [`53f2d20`](https://github.com/OpenSaasAU/stack/commit/53f2d202d5a58bcdb4d016aef929ae68a5151ed4), [`d40c4bb`](https://github.com/OpenSaasAU/stack/commit/d40c4bb1700bc4f52203d4082cc13fb9efaa098a), [`95cb6dc`](https://github.com/OpenSaasAU/stack/commit/95cb6dc70a6c622c70c8cd74a14abb53f25bc95f), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`04a00f4`](https://github.com/OpenSaasAU/stack/commit/04a00f4ae87611b879829b9d20fbfe9cdb656da2), [`3d0d4db`](https://github.com/OpenSaasAU/stack/commit/3d0d4db7923a75cf77f665ef8f915edcf99a408d), [`80b3e20`](https://github.com/OpenSaasAU/stack/commit/80b3e204d20f60aded2d6d10cd9a04b8da5119da), [`c267d3c`](https://github.com/OpenSaasAU/stack/commit/c267d3c1aa2423374ae1f0b9e24e9b4f8bdf4b7c), [`6eab4e2`](https://github.com/OpenSaasAU/stack/commit/6eab4e28e2a42168db2fb8bb99c94c1f22d527cd), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`c63d79f`](https://github.com/OpenSaasAU/stack/commit/c63d79fd92c6265030eddae6dcfb4a5faa4a5a69), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`105d10a`](https://github.com/OpenSaasAU/stack/commit/105d10a81700af5518ba9a4a6ca0405795fada76), [`0c5d3aa`](https://github.com/OpenSaasAU/stack/commit/0c5d3aa37230c353218a164fa7c8352bbc9f6537), [`7d00071`](https://github.com/OpenSaasAU/stack/commit/7d00071e92b195bdbb2f1c3df6219b8db90ff58d), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`604b029`](https://github.com/OpenSaasAU/stack/commit/604b029d383573e000634660e43afd36fd247cfa), [`5d0ec1b`](https://github.com/OpenSaasAU/stack/commit/5d0ec1b3961fe63fad41a33096802faa4111507d), [`d59945a`](https://github.com/OpenSaasAU/stack/commit/d59945a36ba6615823e22822f366fb2507fbad68), [`22d4cac`](https://github.com/OpenSaasAU/stack/commit/22d4cacf8da63c409eb4e56e6b3f72d371b4b154), [`6199999`](https://github.com/OpenSaasAU/stack/commit/6199999ad9a21b0ff244c866de6391dce92786d3), [`d9b4b37`](https://github.com/OpenSaasAU/stack/commit/d9b4b3740df3573d090b140eb32daaec5c319485), [`9fe6917`](https://github.com/OpenSaasAU/stack/commit/9fe6917f37f4110740e2aa9ee174355699f8b36d), [`d049f38`](https://github.com/OpenSaasAU/stack/commit/d049f3804cc2974b98c854ff4ecfd1660e6d5a75), [`2739ad8`](https://github.com/OpenSaasAU/stack/commit/2739ad8923ab3db893eefb718d21fcb2d079a519), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`bb37e04`](https://github.com/OpenSaasAU/stack/commit/bb37e04003946eea4396efc90d42d067de6276e3), [`aa9296c`](https://github.com/OpenSaasAU/stack/commit/aa9296cd3af11e3e0c1b13969d986915e7673c9a), [`3fb20e0`](https://github.com/OpenSaasAU/stack/commit/3fb20e05ce986e25d317910280cfd45abb034c8a), [`4dd1dd0`](https://github.com/OpenSaasAU/stack/commit/4dd1dd0b555a6838a989d2ee43399c676742be0c), [`7242781`](https://github.com/OpenSaasAU/stack/commit/7242781e1d27e6e7a4a08ed63d7ecb544e20db6e), [`62a8696`](https://github.com/OpenSaasAU/stack/commit/62a8696f88aef1df2ad723b017dd8ed8ecb1f238), [`52b79a7`](https://github.com/OpenSaasAU/stack/commit/52b79a7519eadce9a2dc812e63a32df022f3c578), [`781b819`](https://github.com/OpenSaasAU/stack/commit/781b8196064835637b93e34ec31e6a3dc959ccae), [`8d9ed68`](https://github.com/OpenSaasAU/stack/commit/8d9ed688b4c01afdab72247ad0e0715f535a2e24), [`c18578c`](https://github.com/OpenSaasAU/stack/commit/c18578c72745a3308e3e8c992f97755e10cb4227), [`f9b4e2c`](https://github.com/OpenSaasAU/stack/commit/f9b4e2cd5ee2e6db5ad23ca3e13e07635291747d), [`6cfe96c`](https://github.com/OpenSaasAU/stack/commit/6cfe96c248889a268b9505178db1da9b177dafe6), [`cfb397a`](https://github.com/OpenSaasAU/stack/commit/cfb397ad72f1b27c854b0a765ebb249fbc7dab3e), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`dbb52c7`](https://github.com/OpenSaasAU/stack/commit/dbb52c79021880302e361d13570765d2fee4e4af), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`6975d3e`](https://github.com/OpenSaasAU/stack/commit/6975d3e76cb0280d9960461698e079276b56f8c0), [`eedb0f7`](https://github.com/OpenSaasAU/stack/commit/eedb0f7b4b856fea9927c2a06f827d38fc28f75c), [`6ce87ce`](https://github.com/OpenSaasAU/stack/commit/6ce87ce94753ffb62049462d60ad6692a8ec2e97), [`a4227e9`](https://github.com/OpenSaasAU/stack/commit/a4227e9dd8097a38ec80a430b725dc5f0838f8c2), [`5cdda55`](https://github.com/OpenSaasAU/stack/commit/5cdda55589ea00c3bea0a8d586a758d50ef9dc4c), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`5d54a02`](https://github.com/OpenSaasAU/stack/commit/5d54a02f096b59ecefba4c507df8a82ec200a23d), [`7ffacbf`](https://github.com/OpenSaasAU/stack/commit/7ffacbfe1cee35ae7d9922519e94a68c13d0b34b), [`1cd26c6`](https://github.com/OpenSaasAU/stack/commit/1cd26c68f19fb17e498ab62fcdd97a1cb3925e88), [`b0317b4`](https://github.com/OpenSaasAU/stack/commit/b0317b475ecd2cff6f11fe42ef964c80696c60ec), [`bed0cc3`](https://github.com/OpenSaasAU/stack/commit/bed0cc3197cd4b1ab5aebf40eda6289ae8a955fd), [`0a3cba5`](https://github.com/OpenSaasAU/stack/commit/0a3cba5197d98ff780036a0805d660af84dfbc50), [`1c8f2a0`](https://github.com/OpenSaasAU/stack/commit/1c8f2a0b35ca2dd167151c9c68096f9b810981c3), [`1ecc97e`](https://github.com/OpenSaasAU/stack/commit/1ecc97ec31580d778d138122f89798f4be651744), [`4f65926`](https://github.com/OpenSaasAU/stack/commit/4f65926af88e62a053ac1c795e1b9e214744267b), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`1486029`](https://github.com/OpenSaasAU/stack/commit/1486029dedfb1e23052a297f4de2ceab552eb9ad), [`8b7eb1f`](https://github.com/OpenSaasAU/stack/commit/8b7eb1f902b73e89579f4a7ca3256c8d8a3ef950), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`7adac1b`](https://github.com/OpenSaasAU/stack/commit/7adac1bfdbce5c49c8f09a3f69bd9684a77d4cc2), [`07999bb`](https://github.com/OpenSaasAU/stack/commit/07999bb4c6e7748f8b3434ce82db780dbf6a8e9f), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`b84c28d`](https://github.com/OpenSaasAU/stack/commit/b84c28d2fd5088fdb56a7ba30e719e4f52b57d7d), [`d40c4bb`](https://github.com/OpenSaasAU/stack/commit/d40c4bb1700bc4f52203d4082cc13fb9efaa098a)]:
  - @opensaas/stack-core@0.44.0-alpha.0
  - @opensaas/stack-ui@0.44.0-alpha.0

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
