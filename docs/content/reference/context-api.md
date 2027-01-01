# Context API Reference

The context is the runtime interface to your data. It carries two surfaces, and the difference between them is the whole point of the page:

- **`context.db`** — the **secured surface**. Access control, Field Visibility, hooks, validation and error normalisation all apply. This is what application code uses.
- **`context.unsafe`** — the **Unsafe surface**. None of that applies. It is the documented escape hatch, named so that reaching for it is a visible act.

Everything else on the context (`sudo()`, `withSession()`, `transaction()`, `storage`) derives or supports one of those two.

{% callout type="info" %}
For the ideas behind the read surface — projection, computed fields, what a `resolveOutput` hook sees — read [Queries & projections](/docs/concepts/queries) first. This page describes the API.
{% /callout %}

## Getting a context

`opensaas generate` writes `.opensaas/context.ts`. It exports exactly three names, and applications use it rather than constructing a context by hand.

<!-- doc-check: excuses="TS2305 'rawOpensaasContext', TS2305 'config'" reason="the reader's own files, the generated bundle and Next.js or Prisma modules, which only exist in a generated app" -->

```typescript
import { getContext, rawOpensaasContext, config } from '@/.opensaas/context'
```

| Export                           | Type                         | Use                                                                                                                                                                                                                                        |
| -------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `getContext<TSession>(session?)` | `Promise<Context<TSession>>` | The normal door. `await` it per request.                                                                                                                                                                                                   |
| `rawOpensaasContext`             | `Promise<Context>`           | For module-init-time consumers that cannot `await`. Pass the promise itself; do not await it at module scope.                                                                                                                              |
| `config`                         | `Promise<OpenSaasConfig>`    | The resolved config, with the emitted tables attached. The generator emits `export const config = getConfig()` and `getConfig` is `async`, so this is a **promise** — `await` it, or pass `config={await config}` from a server component. |

```typescript
import { getContext } from '@/.opensaas/context'

const anonymous = await getContext()
const authenticated = await getContext({ userId: 'user-123' })
```

Pass the session's own fields, and nothing when there is no session. `getContext({ session })` is a bug that reads as signed in, because `{ session: null }` is still an object. A key holding `undefined`, such as `{ userId: undefined }`, throws `InvalidSessionError`. The session must be plain data, or a class instance without private fields: the context keeps a frozen copy of it, so a `Map`, `Date` or array does not survive.

The ORM client behind it is a process singleton, built once from the committed `prisma/contract.json` artifact. Nothing that merely loads the config opens a connection.

### The session-resolved context

A server component or server action should not pick the session it passes to `getContext`. `createServerCaller` from `@opensaas/stack-core/procedures` resolves it from the request on every call, so one application module imports the generated `getContext` and everything else asks that module:

<!-- doc-check: excuses="TS2305 'config', TS2307 '@/lib/procedures', TS2307 '@/lib/auth'" reason="the reader's own files, the generated bundle and Next.js or Prisma modules, which only exist in a generated app" -->

```typescript
// lib/server.ts
import { createServerCaller } from '@opensaas/stack-core/procedures'
import { config, getContext } from '@/.opensaas/context'
import { procedures } from '@/lib/procedures'
import { getSession } from '@/lib/auth'

const server = createServerCaller({ procedures, config: await config, getContext, getSession })

export const callProcedure = server.call
export const getServerContext = server.context
```

The auth template's `eslint.config.js` refuses any other import of `getContext`, as a guardrail rather than a security boundary. [Procedures](/docs/how-to/procedures) walks through the whole wiring, the HTTP host and the browser client included.

`getSession` takes no argument: it reads the request's own cookies, as `getSession` in `lib/auth.ts` does through `headers()`. It runs on every `call` and every `context()` and is never cached, so concurrent requests never share a session. Wrapping it in React's `cache()` to share one lookup across a render is safe, because that cache is per request. A throw from it is `INTERNAL` and reported, as over HTTP. The session it resolves carries a human actor (`{ kind: 'human', userId, via: 'web' }`), built from its `userId`, exactly as the procedure HTTP host builds one.

`getServerContext()` returns the context for the current request, for a server component's reads:

<!-- doc-check: excuses="TS2307 '@/lib/server', TS7006 'post'" reason="the reader's own files, the generated bundle and Next.js or Prisma modules, which only exist in a generated app; parameters typed by what the block leaves to the app" -->

```typescript
// app/posts/page.tsx
import { getServerContext } from '@/lib/server'

export default async function Posts() {
  const context = await getServerContext()
  const posts = await context.db.Post.where({ published: { equals: true } }).all()
  return posts.map((post) => post.title).join(', ')
}
```

`callProcedure(name, input)` runs a procedure exposed to `'web'` through the same pipeline as the HTTP host and resolves to the same `{ success, data }` or `{ success: false, error: { code, message, fieldErrors? } }`, typed per procedure. It never throws for a pipeline outcome: a procedure not exposed to `'web'`, or no procedure at all, is `INTERNAL` and is reported to `onUnexpectedError`. A `redirect()` or `notFound()` thrown by the access rule or `run` reaches Next.js, so a server action can call a procedure and then redirect or revalidate:

<!-- doc-check: excuses="TS2307 'next/navigation', TS2307 '@/lib/server'" reason="the reader's own files, the generated bundle and Next.js or Prisma modules, which only exist in a generated app" -->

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

**The caller performs no cookie or `Origin` check.** Whatever `getSession` resolves is acted on as the signed-in person:

- In a server action, the cross-site protection is Next.js's own server-action `Origin` check, and only that. Widening `serverActions.allowedOrigins` widens this caller too.
- A route handler that calls `callProcedure` for a mutation must not answer `GET`, and must check the request's origin itself. Serving the procedure through `createProcedureHandler` does both.
- A job or script runs outside any request, so its `getSession` must resolve `null`. Any session it resolved would carry `{ kind: 'human', userId, via: 'web' }`, which nothing checked.

The name's type covers every procedure in the registry, including one exposed only to `'mcp'`, which answers `INTERNAL` at runtime.

Declare the registry with `satisfies ProcedureRegistry<Context>` rather than annotating it, so each name keeps its own input, output and failure codes. Over HTTP a procedure's own `redirect()` is `INTERNAL`, so a procedure exposed beyond the web reports an outcome with a declared failure and leaves the redirect to the action.

### Module-init-time consumers

A library whose constructor runs at import time — Better-auth's adapter is the standing example — cannot `await`. Pass `rawOpensaasContext` itself to a helper that defers construction behind a lazy proxy:

<!-- doc-check: excuses="TS2305 'rawOpensaasContext', TS2307 '../opensaas.config'" reason="the reader's own files, the generated bundle and Next.js or Prisma modules, which only exist in a generated app" -->

```typescript
import { createAuth } from '@opensaas/stack-auth/server'
import { rawOpensaasContext } from '@/.opensaas/context'
import config from '../opensaas.config'

export const auth = createAuth(config, rawOpensaasContext)
```

### Building a second client synchronously

A third-party contract that must be handed a resolved client value at import time cannot use the proxy above. Build one the same way the generated context does — `resolveRuntimeConnection` plus the committed contract artifact — rather than hand-rolling a connection.

The generated `config` is a promise, so it cannot supply `db.client` here. Factor the client config into a plain module that both `opensaas.config.ts` and this consumer import, and there is nothing to await:

```typescript
// lib/db-client.ts — no config or plugin imports, safe to import synchronously
import type { DatabaseClientConfig } from '@opensaas/stack-core'

export const dbClient: DatabaseClientConfig = {
  /* pg: () => new Pool({ connectionString: process.env.DATABASE_URL }) */
}
```

<!-- doc-check: excuses="TS2307 './lib/db-client'" reason="the reader's own module, authored in the block above" -->

```typescript
// opensaas.config.ts
import { config } from '@opensaas/stack-core'
import { dbClient } from './lib/db-client'

export default config({
  db: { provider: 'postgresql', client: dbClient },
  lists: {},
})
```

<!-- doc-check: excuses="TS2307 '@prisma/orm-postgres/runtime', TS2307 '@prisma/orm-postgres/static', TS2307 '../prisma/contract.d.js', TS2307 '../prisma/contract.json', TS2307 './db-client'" reason="the reader's own files, the generated bundle and Next.js or Prisma modules, which only exist in a generated app" -->

```typescript
// lib/second-client.ts
import { resolveRuntimeConnection } from '@opensaas/stack-core/db-client'
import postgres from '@prisma/orm-postgres/runtime'
import { contractFromJson } from '@prisma/orm-postgres/static'
import type { Contract } from '../prisma/contract.d.js'
import contractJson from '../prisma/contract.json' with { type: 'json' }
import { dbClient } from './db-client'

export const secondClient = postgres({
  contract: contractFromJson<Contract>(contractJson),
  ...resolveRuntimeConnection(dbClient),
})
```

`resolveRuntimeConnection` is where [`db.client.pg`](/docs/reference/config-api) is consumed: it calls the factory when one is configured and otherwise resolves the connection URL itself. Its argument is optional, so an app that configures no `db.client` can call it with none. Two things about the result are deliberate and must be said wherever this pattern is reused. It is a **second connection**, separate from the framework's singleton. And it is the **raw client** — it carries none of `context.db`'s access control, Field Visibility or hooks.

## The context object

| Property               | Type                | Notes                                                                                          |
| ---------------------- | ------------------- | ---------------------------------------------------------------------------------------------- |
| `db`                   | the secured surface | One entry per list, keyed by the **list key** — `context.db.Post`, not `context.db.post`.      |
| `session`              | `S \| null`         | Whatever your app puts there. The stack requires only that it exists.                          |
| `unsafe`               | `UnsafeSurface`     | [The bypass](#the-unsafe-surface).                                                             |
| `storage`              | `StorageUtils`      | File and image operations. See [Storage](/docs/reference/storage).                             |
| `plugins`              | plugin services     | Whatever registered plugins contributed.                                                       |
| `serverAction(props)`  | `Promise<unknown>`  | [Every write and lookup the admin UI issues](#server-actions), over one Next.js Server Action. |
| `sudo()`               | `Context`           | [Bypass access control, keep hooks](#sudo).                                                    |
| `withSession(session)` | `Context`           | [Substitute the session](#withsession).                                                        |
| `transaction(fn)`      | `Promise<T>`        | [One interactive transaction](#transactions).                                                  |
| `_isSudo`              | `boolean`           | Whether this context is elevated.                                                              |

{% callout type="warning" %}
List keys on `context.db` are **PascalCase, exactly as written in your config**. `context.db.blogPost` is a compile error; the key is `context.db.BlogPost`. There is no case-conversion helper to call — the generated types name the keys directly.
{% /callout %}

A hook and a plugin `runtime()` factory are handed an `AccessContext`, which has **no `unsafe` member**. What they reach instead is `context.ormHandle`: the engine's own client, which `db` runs its queries through and which enforces nothing on its own. The Write Pipeline rebinds it wherever it rebinds `db`, so the two are always in the same transaction state, and every write opens a transaction — work a hook does through either handle is rolled back when the write fails.

---

## The read subset

A read is **composed** on `context.db.<List>`, which is an immutable query value, and nothing runs until a terminal is called.

<!-- doc-check: excuses="TS2339 'Post'" reason="`Post` and `Settings` are not lists the prelude models" -->

```typescript
const posts = await context.db.Post.where({ published: { equals: true } })
  .orderBy({ createdAt: 'desc' })
  .select('title', 'excerpt')
  .limit(20)
  .all()
```

These are the methods on `context.db.<List>`, and there are no others:

| Composer                 | Effect                                                                | Composition                                                                             |
| ------------------------ | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `where(predicate)`       | Narrow the read                                                       | **Accumulates** — repeated calls are ANDed                                              |
| `orderBy(order)`         | Sort by this list's own scalar columns                                | **Accumulates**                                                                         |
| `include(name, refine?)` | Reach one hop into a relation                                         | Accumulates, one entry per relation — naming the **same** relation twice is **refused** |
| `select(...fields)`      | Return exactly these of this list's own fields                        | **Replaces**                                                                            |
| `limit(count)`           | At most this many rows                                                | **Replaces**                                                                            |
| `offset(count)`          | Skip this many rows                                                   | **Replaces**                                                                            |
| `distinct(...fields)`    | Collapse rows agreeing on every named column                          | **Refused** — a second `distinct`/`distinctOn` throws                                   |
| `distinctOn(...fields)`  | First row per distinct key, in `orderBy`'s order — so it requires one | **Refused** — a second `distinct`/`distinctOn` throws                                   |
| `cursor(values)`         | Resume from a known position                                          | **Replaces**                                                                            |
| `forUpdate()`            | [Take a row lock](#the-row-lock) — transaction-bound builder only     | —                                                                                       |

`limit()` shapes `all()` alone: `first()` is bounded by its own terminal and `nearest()` takes its bound from `options.limit`. `offset()` is honoured by **both** `all()` and `first()`, so `.offset(10).first()` is the eleventh row.

The two refusals above are refusals, not replacements. Both distincts **accumulate** into the read's state; the second is rejected at the **terminal** — where every other refusal on this surface is made — with a `ValidationError` reading "Cannot read … through more than one distinct. Name every column in one call instead." `distinct` and `distinctOn` collapse rows by different rules and the variadic form already spells "on both columns" in one call, so there is no sensible last-wins. A repeated `include` is refused the same way.

A [singleton list](/docs/reference/config-api) has `get()` in place of the composed read.

{% callout type="warning" %}
There is no `findMany()`, no `findUnique()`, no `findFirst()` and no top-level `count()`. A count is `aggregate()`; a lookup by id is `.where({ id }).first()`.
{% /callout %}

### Terminals and denial values

| Terminal                           | Returns                           | On denial           |
| ---------------------------------- | --------------------------------- | ------------------- |
| `all()`                            | `Promise<TRow[]>`                 | `[]`                |
| `first()`                          | `Promise<TRow \| null>`           | `null`              |
| `aggregate(build)`                 | `Promise<Record<string, number>>` | `0` under every key |
| `nearest(field, vector, options?)` | `Promise<NearestMatch<TRow>[]>`   | `[]`                |

Denial is silent and indistinguishable from absence — see [Silent failure](#silent-failure).

### Refusals

Some composers do not apply to some terminals, and are refused rather than quietly answering a different question:

| Terminal      | Refuses                                              |
| ------------- | ---------------------------------------------------- |
| `aggregate()` | `limit`, `offset`, `distinct`, `cursor`, `forUpdate` |
| `nearest()`   | `offset`, `distinct`, `cursor`, `forUpdate`          |

An aggregate returns no primary keys to lock, and a ranking is not a gate — so neither carries `forUpdate()`.

### `select()`

`select()` names **this list's own fields**, computed fields included. Naming a relation throws `RelationSelectError`; relations are reached with `include()`.

<!-- doc-check: excuses="TS2339 'Post'" reason="`Post` and `Settings` are not lists the prelude models" -->

```typescript
const rows = await context.db.Post.select('title', 'excerpt').all()
```

The result type narrows with the projection, and the list's system fields always survive it. An unselected column is a compile error rather than an absent value.

The engine **widens** the query for what it needs — the declared dependency sets of the computed fields it will return, and any field `read` rule that has to see a row to answer — and then **strips** everything it added back out, at every nesting level.

### `include()`

`include(name, refine?)` takes a **refinement callback**, not a boolean.

<!-- doc-check: excuses="TS2339 'Post', TS7006 'author'" reason="`Post` and `Settings` are not lists the prelude models; parameters typed by what the block leaves to the app" -->

```typescript
const rows = await context.db.Post.select('title')
  .include('author', (author) => author.select('name'))
  .all()
```

A refinement carries `where`, `orderBy`, `limit`, `offset`, `select`, `include`, `count()` and `combine(spec)`. `limit` and `offset` inside a refinement page the related rows **per parent row**. `count()` reduces a to-many relation to how many rows this session may see; `combine(spec)` gives several independently scoped views of the same relation, at most one of which may be the rows themselves. A relationship's `read` rule decides a `combine` as it decides the plain include of the same rows, and a relation the rule strips takes its counts with it. A rule that reads a relation is handed that relation only when it arrives whole: narrowing it, or reducing it to counts with no rows, withholds it from the rule, which then denies. See [What a read rule sees](/docs/concepts/access-control#what-a-read-rule-sees).

The related list's `query` access rides in as a refinement `where`, so a scoped-away to-one comes back `null` and a to-many `[]`, with the key present and the parent row kept.

Includes are capped at **five levels** deep.

#### A singleton's `get({ include })` takes booleans only

`get()` has no refinement callback to hand a nested shape to — there is one row, so `where`/`take`/`orderBy` on a related list have nothing to scope against. Its `include` therefore accepts a plain boolean per relation:

<!-- doc-check: excuses="TS2339 'Settings'" reason="`Post` and `Settings` are not lists the prelude models" -->

```typescript
const settings = await context.db.Settings.get({ include: { owner: true } })
```

A non-boolean value — `{ owner: { take: 5 } }` — is a compile error for a typed caller and a thrown `ValidationError` naming the offending key for an untyped one. It is refused rather than silently included whole, which is what happened before this was decided (issue #1371).

#### Cost: every to-one read off an included row is a null-check

**Arity decides nullability, not foreign-key nullability.** A to-one relation types as `Row | null` and a to-many as `Row[]`, whatever the column's `NOT NULL` says — because access control can scope a row away that the schema guarantees exists.

<!-- doc-check: excuses="TS2307 '@/.opensaas/types', TS7006 'author'" reason="the reader's own files, the generated bundle and Next.js or Prisma modules, which only exist in a generated app; parameters typed by what the block leaves to the app" -->

```typescript
import type { Context } from '@/.opensaas/types'

async function authorName(context: Context, postId: string) {
  const post = await context.db.Post.where({ id: postId })
    .include('author', (author) => author.select('name'))
    .first()

  if (!post) return null
  if (!post.author) return null

  return post.author.name
}
```

This is a real cost of putting access control under the read rather than beside it, taken knowingly ([ADR-0058](https://github.com/OpenSaasAU/stack/blob/f07a3b049323adaf0dc24eb7ffb1a43ab1f60d42/docs/adr/0058-a-to-one-relation-reads-as-nullable-by-arity-not-by-column.md)). Budget for the branch at every to-one hop.

### `aggregate()`

`aggregate(build)` reduces the read to named aggregates over the rows this session may see. The callback is handed an accessor; `count()` is the reduction it offers.

<!-- doc-check: excuses="TS2339 'Post', TS7006 'a'" reason="`Post` and `Settings` are not lists the prelude models; parameters typed by what the block leaves to the app" -->

```typescript
const { published } = await context.db.Post.where({ published: { equals: true } }).aggregate(
  (a) => ({ published: a.count() }),
)
```

A count is a session-relative value, not a property of the table: it is the same scoped read `all()` runs, counted in the database instead of materialised, so it always equals that `all()`'s length. A denied read answers `0` under every key.

#### Cost: `aggregate`'s count throws beyond ±(2^53 − 1)

The result is a JavaScript `number`. Rather than round silently past the safe-integer boundary, `count()` throws. A table large enough to reach it needs a different reduction, not a wider float.

### `nearest()`

`nearest(field, vector, options?)` ranks rows by an [embedding field](/docs/reference/rag)'s own distance function. It returns `NearestMatch<TRow>[]` — a wrapper, so `item` still matches your selection exactly and the score sits beside it rather than arriving as a field the list does not have.

The ranking, the `limit` and the `minScore` bound are all inside one query, alongside the Access Filter, so the top-K is computed over the rows this session may see rather than filtered down afterwards. Searching requires read access to `field`: ordering by a vector measures its contents.

`vector` is an array of numbers, or a function that returns one. Pass a function when making the vector costs money, as embedding a search query does. It runs only once the search is allowed and its options are valid, so a session that may not search never reaches the provider:

```typescript
import { createEmbeddingProvider } from '@opensaas/stack-rag/providers'

const provider = createEmbeddingProvider({
  type: 'openai',
  apiKey: process.env.OPENAI_API_KEY!,
})

const matches = await context.db.Article.nearest(
  'contentEmbedding',
  () => provider.embed('how do refunds work'),
  { limit: 5 },
)
```

### Materialisation

#### Cost: a secured read holds its whole result

`all()` returns an array, not a stream. The engine materialises every row it is about to hand back so that Field Visibility, `resolveOutput` and computed fields can be applied to each one — none of which can be expressed as a cursor over the driver's own result.

So **a large read is bounded by the caller**, with `limit()` and `cursor()`, and nothing bounds it if the caller does not ([Reading and writing data](https://github.com/OpenSaasAU/stack/blob/main/docs/topics/reading-and-writing-data.md)). A genuinely unbounded scan — an export, a backfill — belongs on [the Unsafe surface](#the-unsafe-surface), whose `query()` streams.

---

## The Where vocabulary

The vocabulary is a **closed set**. It is the same grammar for a caller's `where()` and for an access rule's returned filter, so a rule can never express something a caller could not.

**Scalar operators:** `equals`, `not`, `in`, `notIn`, `lt`, `lte`, `gt`, `gte`, `contains`.

**Relation quantifiers:** `some`, `every`, `none` — the same three for a to-one relation as for a to-many.

**Logical keys:** `AND` and `NOT` each take one predicate object or an array of them. `NOT: [a, b]` means none of the predicates match (`NOT a AND NOT b`), as in Prisma and Keystone, and `NOT: []` adds no constraint. `OR` takes an **array only** on the generated types — the runtime accepts a bare object, but writing one is a compile error.

<!-- doc-check: excuses="TS2339 'Post'" reason="`Post` and `Settings` are not lists the prelude models" -->

```typescript
const rows = await context.db.Post.where({
  OR: [{ published: { equals: true } }, { authorId: { equals: 'user-123' } }],
  title: { contains: 'release' },
  comments: { some: { flagged: { equals: false } } },
}).all()
```

The rules that decide what compiles and what throws:

- **A bare value is equality.** `{ published: true }` and `{ published: { equals: true } }` are the same predicate. A value is `string | number | boolean | bigint | Date | null`.
- **`null` is `IS NULL`.** Bare `null` and `equals: null` both compile to `IS NULL`; `not: null` compiles to `IS NOT NULL`.
- **`undefined` is refused, never dropped.** A `ValidationError`, not an open read. This is the fail-closed rule that makes `({ session }) => ({ authorId: { equals: session?.userId } })` an error rather than a filter that silently matches everything. Decide the anonymous case explicitly — return `false` from the rule.
- **`contains` is case-insensitive.** It lowers to `ilike` and matches its value literally, per-cent signs and underscores included.
- **`orderBy` takes this list's own scalar columns only.** A relationship throws.
- **`orderBy` places `NULL` with `nulls`.** `{ publishedAt: { direction: 'desc', nulls: 'last' } }` sorts empty values last. A bare `'asc'` or `'desc'` keeps PostgreSQL's default: `NULL` last ascending, first descending.
- **An unknown key and a read-denied field give the identical message.** Deliberately: the refusal must not be an existence oracle ([ADR-0031](https://github.com/OpenSaasAU/stack/blob/f07a3b049323adaf0dc24eb7ffb1a43ab1f60d42/docs/adr/0031-a-predicate-cannot-name-a-field-the-session-cannot-read.md)).

There is **no `startsWith`, no `endsWith`, no `mode`, and no `is`/`isNot`**. `contains` covers substring matching; the rest were dropped rather than carried across from Prisma's own filter grammar.

An access filter may nest ten levels deep.

`sudo()` still validates the vocabulary — only the access decision is skipped, never the grammar.

---

## The write subset

`create`, `update` and `delete` each take a single **args object**.

<!-- doc-check: excuses="TS2339 'Post', TS18004 'id'" reason="`Post` and `Settings` are not lists the prelude models; names the surrounding prose supplies" -->

```typescript
const post = await context.db.Post.create({ data: { title: 'My Post' } })
const updated = await context.db.Post.update({ where: { id }, data: { title: 'Renamed' } })
const removed = await context.db.Post.delete({ where: { id } })
```

Each returns `Row | null`, and `null` is denial-or-absence. The composed read's `where()` never feeds a write: there is no `.where({ id }).update(data)` form.

Each also takes `hookContext`, the values the list's own [`hookContext`](/docs/reference/config-api#hookcontext) declares, which only that write's hooks see. See [Telling a write's hooks something](/docs/concepts/hooks#telling-a-writes-hooks-something).

### `where` is identity-only

A write's `where` must be **exactly one key, `id`, holding a `string` or a `number`**. Anything else is a `ValidationError` raised _before_ the access gate, and on the generated types a secondary unique column — `where: { email }` — is a compile error.

That is not a limitation of the query planner: an update reached by a column other than the primary key cannot name the row it is about to gate, so the access decision would have to be taken against a set.

### Relation input

On the **foreign-key-owning side**, a relationship field takes `{ connect: { id } }` or `null`.

<!-- doc-check: excuses="TS2339 'Post', postId, authorId" reason="`Post` and `Settings` are not lists the prelude models; names the surrounding prose supplies" -->

```typescript
await context.db.Post.update({
  where: { id: postId },
  data: { author: { connect: { id: authorId } } },
})

// `null` clears the edge
await context.db.Post.update({ where: { id: postId }, data: { author: null } })
```

`null` is how an edge is cleared — **there is no `disconnect`**.

Refused, at runtime and as compile errors on the generated input types:

| Input                                                                                                          | Error                           |
| -------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Nested `create` / `update` / `delete` / `connectOrCreate` / `disconnect` / `set` / `updateMany` / `deleteMany` | `NestedRelationInputError`      |
| Relation input on a field that does not own the foreign key                                                    | `NonOwningRelationInputError`   |
| Spelling one edge both ways (`author` _and_ `authorId`)                                                        | `ConflictingRelationInputError` |

A `connect` target the caller cannot read makes the whole write return `null` — one indistinguishable answer, the same one denial gives.

---

## Transactions

<!-- doc-check: excuses="TS2307 '@/.opensaas/types', TS7006 'tx'" reason="the reader's own files, the generated bundle and Next.js or Prisma modules, which only exist in a generated app; parameters typed by what the block leaves to the app" -->

```typescript
import type { Context } from '@/.opensaas/types'

async function publish(context: Context, title: string) {
  return context.transaction(async (tx) => {
    const post = await tx.db.Post.create({ data: { title } })
    if (!post) return null
    await tx.db.AuditEntry.create({ data: { subject: post.id } })
    return post
  })
}
```

`transaction(fn)` runs at the connection's default isolation level, Read Committed on PostgreSQL. Its one option, [`isolationLevel`](#a-stricter-isolation-level), raises that. A throw anywhere rolls the whole transaction back.

`tx` is a full context — access-checked and hook-firing exactly as the outer one is, but bound to the transaction client. It carries `tx.db`, `tx.unsafe`, `tx.sudo()`, `tx.withSession()`, `tx.session`, plus `tx.advisoryLock(key)`. A nested `transaction()` joins the enclosing one rather than opening a second.

### A caught failure still rolls the transaction back

Catching a failure inside the callback does not save the transaction. Once any of these has thrown, the transaction cannot commit, and `transaction()` rejects with `TransactionRolledBackError` even if the callback caught it and returned normally:

- a `tx.db` write that failed, including one refused before it reached the database, such as a `ValidationError`
- a secured read that failed
- a nested `tx.transaction()` callback that threw, even with no write in it

A write that comes back `null` because access denied it does not roll the transaction back, and neither does a throw your own code catches without involving the stack.

The error's `cause` is the first failure. Its `origin` is `'write'` for a failed write or read and `'nested-transaction'` for a nested callback's own throw, and the message says which. A retry loop for `UniqueConstraintViolation` or `SerializationFailure` therefore goes **around the whole transaction**, never around one write inside it.

{% callout type="warning" %}
The transaction holds **one pooled connection** for the whole callback. Work reached through `tx` runs on it; work reached through the **outer** context inside the callback asks the pool for a second connection — and on a single-connection pool, such as the Dev database's, waits for one that will not come.
{% /callout %}

### The row lock

An invariant that concurrent requests could break is expressed as a **lock on the contended row**. Reach for this before a stricter isolation level: a lock makes the second request wait, where a level makes it fail and retry. `forUpdate()` lives on the transaction-bound builder and nowhere else, so taking one outside a transaction is a compile error rather than a throw.

The shape is always the same: lock the parent **before** you read anything the gate depends on, so neither side of the comparison can go stale under a concurrent racer.

The locked row's own columns are safe to compare: `forUpdate()` reads the row again once it holds the lock, so `capacity` below is the current value. The count is a separate statement, and it runs after the lock for the same reason.

<!-- doc-check: excuses="TS2307 '@/.opensaas/types', TS7006 'tx', TS7006 'a'" reason="the reader's own files, the generated bundle and Next.js or Prisma modules, which only exist in a generated app; parameters typed by what the block leaves to the app" -->

```typescript
import type { Context } from '@/.opensaas/types'

async function book(context: Context, slotId: string) {
  return context.transaction(async (tx) => {
    const locked = await tx.db.Slot.where({ id: slotId }).forUpdate().first()
    if (!locked) return null

    const { taken } = await tx.db.Booking.where({ slotId: { equals: slotId } }).aggregate((a) => ({
      taken: a.count(),
    }))
    if (taken >= locked.capacity) return null

    return tx.db.Booking.create({ data: { slot: { connect: { id: slotId } } } })
  })
}
```

`first()` returning `null` under `forUpdate()` means denied-or-vanished, extending the conflation silent failure already makes deliberately.

Take the lock **before** inserting a child of the locked row. The insert's foreign-key check holds a lock on the parent that `forUpdate()` conflicts with, so two racers that insert first and lock second deadlock, and one fails with a `DatabaseError`.

For the same reason, take `forUpdate()` **before** a root `update` of the row rather than after it, and not inside that row's own update hook. A root `update` holds a weaker lock that lets a racer's foreign-key check through, so strengthening it afterwards can deadlock with a racer that inserted or repointed a child of the row and then waits on your transaction.

An update that changes a column in a unique index, or a `connect` that changes a one-to-one owner's foreign key, needs no `forUpdate()` from anyone to hit this, because PostgreSQL strengthens that `UPDATE` itself. Where such a racer is possible, take `forUpdate()` on the row first, inside `context.transaction`.

`advisoryLock(key)` takes PostgreSQL's transaction-scoped advisory lock, waiting until it is free and releasing when the transaction ends however it ends. It locks a number rather than rows, which is why it sits on the transaction context and not on `db`.

#### Cost: a row lock is three round trips

`forUpdate()` is **three statements**, not one. The scoped read resolves operation access, the Access Filter and Field Visibility exactly as any read does. The engine then locks the identity rows it returned, which makes the locked set provably a subset of the readable set. Last, it runs the scoped read again over those rows. A read that matches nothing stops after the first.

Two consequences follow:

- **The row's columns are current as of the lock.** A value another transaction committed while you waited is the value you get. A row that no longer matches your `where`, or that access no longer lets the session see, is dropped: `first()` returns `null` and `all()` leaves it out.
- **`forUpdate().all()` is bounded** at 1000 keys in one terminal — a fail-closed cost limit, raised rather than silently truncated.

`advisoryLock` hashes its key with `hashtext()`, which is 32-bit, so two distinct keys can collide. A collision costs **spurious serialisation, never a missed lock**.

### A stricter isolation level

Some rules have no row to lock: "at most one booking overlaps this time" is about rows that do not exist yet. Ask for `'Serializable'`, and PostgreSQL refuses one of two transactions that could not have run one after the other:

<!-- doc-check: excuses="TS2307 '@/.opensaas/types', TS7006 'tx'" reason="the reader's own files, the generated bundle and Next.js or Prisma modules, which only exist in a generated app; parameters typed by what the block leaves to the app" -->

```typescript
import type { Context } from '@/.opensaas/types'

async function reserve(context: Context, room: string, day: string) {
  return context.transaction(
    async (tx) => {
      const taken = await tx.db.Reservation.where({
        room: { equals: room },
        day: { equals: day },
      }).first()
      if (taken) return null
      return tx.db.Reservation.create({ data: { room, day } })
    },
    { isolationLevel: 'Serializable' },
  )
}
```

`isolationLevel` is `'ReadCommitted'`, `'RepeatableRead'` or `'Serializable'`. Everything reached through `tx` runs at it, `tx.sudo()` and `tx.unsafe` included.

- **Every writer of the rule must ask for it.** Serializable protects only against other Serializable transactions. A plain `context.db.Reservation.create()` elsewhere runs at the default level and is not checked.
- **Expect `SerializationFailure`, and retry.** Any statement can raise it, and so can the commit. Go around the whole `transaction()` call. A retry runs the callback and its hooks again, so keep calls to outside services out of both.
- **`forUpdate()` does not refresh the row here.** Above Read Committed a transaction reads from a snapshot taken at its first query. A lock on a row that changed since then raises `SerializationFailure` instead of returning the new value.
- **Ask on the outermost call.** A nested `transaction()` joins the open one, whose level is fixed. It may name the same level or a weaker one. A stronger one throws `TransactionIsolationError`, whose `requested` and `current` name both, before its callback runs.

---

## Silent failure

Access denial returns the empty value of the operation's type rather than throwing. There is no `AccessDeniedError`.

| Operation                            | Denied returns      |
| ------------------------------------ | ------------------- |
| `all()`                              | `[]`                |
| `first()`                            | `null`              |
| `aggregate()`                        | `0` under every key |
| `nearest()`                          | `[]`                |
| `create()` / `update()` / `delete()` | `null`              |

The point is that the answer is **identical** whether the row does not exist, the session may not see it, or an access filter scoped it away. An error that distinguished them would be an existence oracle.

So every one of those results is checked before it is used:

<!-- doc-check: excuses="TS2307 '@/.opensaas/types'" reason="the reader's own files, the generated bundle and Next.js or Prisma modules, which only exist in a generated app" -->

```typescript
import type { Context } from '@/.opensaas/types'

async function rename(context: Context, id: string, title: string) {
  const post = await context.db.Post.update({ where: { id }, data: { title } })
  if (!post) {
    return { error: 'Unable to update post' }
  }
  return { title: post.title }
}
```

If you genuinely need to distinguish "absent" from "denied" — for an admin diagnostic, say — re-run the read under [`sudo()`](#sudo) and compare. Do that deliberately, and never in a response a non-privileged caller sees.

---

## Server actions

`context.serverAction(props)` is the one entry point `@opensaas/stack-ui`'s admin components call through — the list view's create/edit forms, bulk selection, and every control a relationship table or drawer exposes. An application wires it into a `'use server'` function once and hands that function to `AdminUI`:

```typescript
import type { ServerActionInput } from '@opensaas/stack-ui/server'
import { getContext } from '@/.opensaas/context'

async function serverAction(props: ServerActionInput) {
  'use server'
  const context = await getContext()
  return await context.serverAction(props)
}
```

Import the props type as `ServerActionInput` from `@opensaas/stack-ui/server`, not `ServerActionProps` from `@opensaas/stack-core/internal` directly — `internal` carries no semver guarantee.

`props` is a **discriminated union on `action`**, twelve members wide. None of them throws — an access denial, a validation failure, and even a hook's own bug are all caught and turned into that action's own result shape carrying an `error` string, following [Silent failure](#silent-failure) for the first two and `databaseErrorMessage`'s own contract for the third ("anything else is a hook's own throw or a bug, and reaches the caller as its own message"). So the wrapper above needs no `try/catch` at all for the ordinary case.

`create`, `update` and `delete` share a `{ success: boolean, … }` result. Every other action returns a shape named for itself instead — `{ options }`, `{ created }`, `{ updated }`, `{ deleted, total }`, `{ removed }`, `{ added }`, `{ linked }`, `{ bulkAction }`, `{ rowAction }` — deliberately, so a caller that redirects on `success` can never mistake an in-place relationship-table edit for the create/update/delete case it was written for.

### `create`, `update`, `delete`

The direct mirror of `context.db.<List>.create/update/delete`, run against `listKey` itself — this is the case the table row above already named.

| Props                                     | Success                           | Denial                      |
| ----------------------------------------- | --------------------------------- | --------------------------- |
| `{ listKey, action: 'create', data }`     | `{ success: true, data: { id } }` | `{ success: false, error }` |
| `{ listKey, action: 'update', id, data }` | `{ success: true, data: { id } }` | `{ success: false, error }` |
| `{ listKey, action: 'delete', id }`       | `{ success: true, data: { id } }` | `{ success: false, error }` |

`data` carries only the written row's `id`, never its other columns, so a field redacted with `ui.valueForClientSerialization` cannot leave through the action's response. Read the row back with `context.db` if the client needs more.

`id` arrives as a string over the wire and is parsed through the list's own id type ([What generate writes](https://github.com/OpenSaasAU/stack/blob/main/docs/topics/what-generate-writes.md)) before it reaches the ORM; an id the list's key type cannot hold denies the same way an access refusal does. A thrown `ValidationError` or `DatabaseError` is caught here and turned into `{ success: false, error, fieldErrors? }` rather than reaching the caller as a rejection, so a form can show a per-field message with no `try/catch` of its own.

A refused delete says what blocks it. When other records still point at the row, the error names their list, "This user still has records in Post. Delete or reassign them first.", as long as the session may query that list. Otherwise it says only "Other records still depend on this one. Delete or reassign them first." The error thrown by `context.db.<List>.delete` carries the same message.

A refusal to a request that had no session also carries `noSession: true`, whichever action was asked for. The admin form uses it to tell a user whose session ended while the form was open to sign in again.

#### Refusing a stale update

An update may also send `opened`: what the form held for the fields in `data` when it opened, as the admin form does. The row is locked and compared before the write. If one of those fields is stored differently now, nothing is written and the result is `{ success: false, error, changed }`, where `changed` holds the stored values of those fields. A saved result then carries `saved`, the fields' values after hooks ran, to send as the next `opened`.

- Values are read as the session, with `ui.valueForClientSerialization` applied, and a to-one is its related id. A field the session cannot read is not compared.
- A field that already holds what `data` would write does not refuse the save.
- Without `opened`, the last write wins, as in `context.db`.

### Typed failures (`ui.classifyActionError`)

A failure is mapped to a message by the stack. To return a typed refusal for an error class of your own (a domain error thrown from a hook, say), declare a classifier on `ui`:

<!-- doc-check: excuses="ClaimConflict" reason="names the surrounding prose supplies" -->

```typescript
config({
  db: { provider: 'postgresql' },
  lists: {},
  ui: {
    classifyActionError: (error) =>
      error instanceof ClaimConflict
        ? { code: 'CLAIM_CONFLICT', message: 'Reload and try again.' }
        : undefined,
  },
})
```

It runs before the default mapping. When it returns a value the action resolves `{ success: false, error: message, code }`. Returning `undefined`, or throwing (the throw is logged), leaves the default mapping unchanged. The `message` is sent to the client, so it must be safe to show.

### `bulkDelete`

`{ listKey, action: 'bulkDelete', ids }` → `{ deleted: number, total: number }`, never `{ success }`.

Deletes each id **row by row through the secured context**, so every row's own delete access and hooks apply individually — this is not one query with an `IN` clause. A denied or already-gone row is simply not counted, and a per-row database error (a foreign-key constraint, say) is swallowed the same way rather than aborting the rest. The "N of M" shape reports partial denial without saying **which** rows were denied or why — the same reasoning as [Silent failure](#silent-failure), extended to a batch.

### `bulkAction`

`{ listKey, action: 'bulkAction', key, ids }` → `{ bulkAction: true, message?, changed? }` or `{ bulkAction: false, error }`.

Runs a list's own custom bulk action ([`ui.listView.bulkActions`](/docs/reference/config-api)), looked up server-side by `key` — the client only ever sends the serialisable `{ key, ids }`, never the handler itself. Refusals:

- `key` names no declared action on `listKey` → `{ bulkAction: false, error: 'Bulk action "…" not found on list "…"' }`.
- The action's own `hasAccess` (if declared) returns anything other than `true`, or throws → `{ bulkAction: false, error: 'Access denied' }`. A throw is logged. This is re-checked here on every call, so a client cannot invoke a bulk action its own UI merely hid.
- The handler throws a `ValidationError` or `DatabaseError` → that error's own message. Anything else the handler throws is logged server-side and reaches the caller only as `{ bulkAction: false, error: 'Action failed' }`, so a handler bug never leaks an internal detail.

The handler receives `{ listKey, ids, context }` and does its own row-by-row work through `context.db`, so per-id access control and hooks still apply inside it — this action is a lookup-and-dispatch, not a bypass.

### `rowAction`

`{ listKey, action: 'rowAction', key, id }` → `{ rowAction: true, message?, changed? }` or `{ rowAction: false, error }`.

Runs a list's own Row action ([`ui.listView.rowActions`](/docs/reference/ui#row-actions)), looked up server-side by `key`. It re-runs the action's `hasAccess` first, before anything touches the row, so a refused session never takes a lock. It then opens a [transaction](#transactions), takes a [row lock](#the-row-lock) on the target row with `.forUpdate()`, re-reads the row in its own statement after the lock, and re-runs `isAvailable` against that read before the handler runs. `isAvailable` must return a boolean synchronously; any other result, a Promise included, is logged and treated as unavailable, exactly as the list view treats it. Refusals:

- `key` names no declared action on `listKey` → `{ rowAction: false, error: 'Row action "…" not found on list "…"' }`.
- `hasAccess` returns anything other than `true` or throws, `id` is not an id the list can hold, the row is missing or denied, or `isAvailable` rejects the re-read row, throws or returns a non-boolean → `{ rowAction: false, error: 'This action was not run' }`. These are one outcome, so a caller cannot tell a denied row from a missing one ([Silent failure](#silent-failure)).
- The handler throws a `ValidationError` or `DatabaseError` → that error's own message. Anything else is logged server-side and reaches the caller as `{ rowAction: false, error: 'Action failed' }`. Either way the transaction rolls back, so none of the handler's writes persist.

The handler receives `{ listKey, id, item, context }`, where `id` is parsed through the list's id type (a `number` on an `int autoincrement` list), `item` is the post-lock re-read row, and `context` is bound to the transaction. The handler runs inside the transaction while it holds the row lock, so its `context.db` writes commit atomically with the check, and a concurrent dispatch on the same row waits for it and then re-checks `isAvailable` against what it committed. The lock is held for as long as the handler runs: keep slow external calls short, or make them after the handler returns.

### `removeRelated`, `updateRelated`, `createRelated`, `linkRelated`

These four back a relationship table's row controls. In every one of them **`listKey` and `id` (where present) name the RELATED row, never the parent** ([Admin screens](https://github.com/OpenSaasAU/stack/blob/main/docs/topics/admin-screens.md)) — so it is the related list's own access control and hooks that decide the write, not the parent list's. `field` is always the relationship field on the related list that owns the foreign key back to the parent.

| Props                                                                              | Success                  | Denial                      |
| ---------------------------------------------------------------------------------- | ------------------------ | --------------------------- |
| `{ listKey, action: 'removeRelated', mode: 'disconnect' \| 'delete', id, field? }` | `{ removed: true }`      | `{ removed: false, error }` |
| `{ listKey, action: 'updateRelated', id, field, value }`                           | `{ updated: true }`      | `{ updated: false, error }` |
| `{ listKey, action: 'createRelated', data, field?, parentId? }`                    | `{ created: true, id? }` | `{ created: false, error }` |
| `{ listKey, action: 'linkRelated', id, field, parentId }`                          | `{ linked: true }`       | `{ linked: false, error }`  |

- **`removeRelated`** unlinks or deletes a row from a relationship table. `mode: 'delete'` deletes the row outright. `mode: 'disconnect'` instead updates the row, setting `field` to `null` — the row survives, only the edge is cleared. Disconnect refuses with a named error, not a Silent `false`, when `field` is missing, when `field` is not a relationship field on `listKey`, or when it does not own a foreign key: a to-many back-reference, the inverse half of a one-to-one, or a synthetic `from_<List>_<field>` back-relation owns no column to null, so disconnecting through it is not expressible here — delete the junction row (`mode: 'delete'`), or null the field from the list that _does_ own the column, instead.
- **`updateRelated`** writes one scalar `field`/`value` pair on the related row — the inline cell edit in a relationship table. It may send `opened`, what the cell held when it was opened, and is then [checked like an update](#refusing-a-stale-update): `{ updated: false, error, changed }` when the field is stored differently now, `{ updated: true, saved }` when it is written.
- **`createRelated`** creates a new related row, and — when both `field` and `parentId` are given — presets the back-reference from them, **composed on the server**: `data[field]` is overwritten with `{ connect: { id: parentId } }` after any client-supplied value under that key is discarded, so a hostile client can never redirect the new row's parent. Passing exactly one of `field`/`parentId` is refused (`'createRelated requires both field and parentId, or neither'`); passing neither creates an unlinked row under `data` alone. The same non-relationship/non-owning refusals as `removeRelated`'s disconnect apply when `field` is given.
- **`linkRelated`** points an _existing_ related row's `field` at `parentId` — there is no `data` prop here at all, only the update `{ [field]: { connect: { id: parentId } } }` the server composes from `field`/`parentId` directly. Same field-classification refusals as the other three.

### `addRelated`

`{ listKey, action: 'addRelated', field, parentId, targetId }` → `{ added: true, id? }` or `{ added: false, error }`.

The odd one out: unlike the four above, `listKey` here names the **parent** list and `field` its to-many field — this is the action that links two rows across an **explicit junction list** ([Admin screens](https://github.com/OpenSaasAU/stack/blob/main/docs/topics/admin-screens.md)), which has no single "related row" to write. The junction list, its back-reference field and its far-endpoint field are all resolved from the config on the server from `listKey`/`field` alone — the client sends nothing that names a junction list or a column beyond the two endpoint ids, which is what makes this action safe to expose at all: a caller cannot point it at an edge, or a column of an edge, of their own choosing. The junction row is created under the **junction list's own `create` access**, never the parent's, and both endpoints go through `connect` — so a `parentId` or `targetId` the caller cannot read denies exactly like one that does not exist. Refuses by name, before touching the database, when `listKey`/`field` do not resolve to an edge across an explicit junction list at all (`'Cannot link through "…": it is not an edge across an explicit junction list. Write the related row against its own list instead.'`) — a many-to-many the config expresses some other way is not this action's job.

### `relationshipOptions`

`{ listKey, action: 'relationshipOptions', field, search?, take?, selectedIds? }` → `{ options: RelationshipOption[] }`, where `RelationshipOption` is `{ id: string, label: string }`.

Backs a relationship field's combobox: a bounded, projected read of the target list's `id` and label field alone — no other field's `resolveOutput` runs, and no `needs` on the target list widens the read into a further relation. `field` must name a relationship field on `listKey`; otherwise the refusal is `{ success: false, error: 'Field "…" on list "…" is not a relationship field' }`. Operation-level `query` access on the target list still applies and denies the ordinary way — an inaccessible target list answers `{ options: [] }`, the composed read's own [Silent failure](#silent-failure), not a distinct error. `search` filters the label field with `contains` when it is a text field and is otherwise ignored; `selectedIds` is unioned into the result outside the `take`-bounded window, so an already-chosen option stays visible even once a search or a page size would otherwise drop it.

---

## Errors

{% unreleased %}
On the published package, a secured write's failure arrives as the driver's
own error — checking `error.code` against Prisma's own `P####` code is the
working approach for a unique violation. None of the classes or predicates
below are importable yet.
{% /unreleased %}

On `main`, the stack owns its error classes, all exported from `@opensaas/stack-core`. A secured write normalises the driver's failure into one of them; there are no database error codes to switch on.

| Class                                                 | Carries                                          |
| ----------------------------------------------------- | ------------------------------------------------ |
| `ValidationError`                                     | `errors`, `fieldErrors`, `codes`                 |
| `UsageError` (extends `ValidationError`)              | `errors`, `fieldErrors`; `codes` is always empty |
| `DatabaseError`                                       | `fieldErrors`                                    |
| `SerializationFailure` (extends `DatabaseError`)      | SQLSTATE 40001 or 40P01 (deadlock)               |
| `UniqueConstraintViolation` (extends `DatabaseError`) | `constraintName`, `list`, `fields`               |

#### Which messages a person may see

| Error                                       | Show its message?                                                                                                                                       |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `UsageError`                                | No. The code asked for something the stack can't do, or named a field this session may not write. Say something general and send it to error reporting. |
| any other `ValidationError`                 | Yes. The words come from a `validate` hook or a field's own rule.                                                                                       |
| `UniqueConstraintViolation`                 | Yes.                                                                                                                                                    |
| `SerializationFailure`                      | Say "please try again", or retry the whole transaction.                                                                                                 |
| any other `DatabaseError`, or another error | No. Report it.                                                                                                                                          |

A `UsageError` is a `ValidationError`, so test for it first:

```typescript
import { UsageError, ValidationError } from '@opensaas/stack-core'

export function messageFor(error: unknown): string {
  if (error instanceof ValidationError && !(error instanceof UsageError)) {
    return error.errors.join(' ')
  }
  console.error(error)
  return 'Something went wrong.'
}
```

The admin's own actions, procedures and MCP tools still answer with a `UsageError`'s message, because the caller there is often a developer or an agent who can act on it. A procedure also reports it to `onUnexpectedError`.

Two predicates narrow without an `instanceof` chain: `isSerializationFailure(error)` and `isUniqueConstraintViolation(error)`.

<!-- doc-check: excuses="TS2307 '@/.opensaas/types'" reason="the reader's own files, the generated bundle and Next.js or Prisma modules, which only exist in a generated app" -->

```typescript
import { isSerializationFailure, isUniqueConstraintViolation } from '@opensaas/stack-core'
import type { Context } from '@/.opensaas/types'

export async function register(context: Context, email: string) {
  try {
    const user = await context.db.User.create({ data: { email } })
    if (!user) return { error: 'Access denied' }
    return { id: user.id }
  } catch (error) {
    if (isUniqueConstraintViolation(error)) {
      return { fieldErrors: error.fieldErrors }
    }
    if (isSerializationFailure(error)) {
      return { error: 'Please retry' }
    }
    throw error
  }
}
```

A `SerializationFailure` covers a serialization conflict (`40001`) and a deadlock victim (`40P01`); both roll the transaction back whole. Retrying it is **the caller's own loop** — the stack ships no retry helper, because the right number of attempts and the right backoff are properties of the operation, not of the engine.

A secured write resolves the constraint name to OpenSaaS field names through the generated constraint map. A hand-made constraint the generator did not emit is not in that map, so it keeps a generic message and an empty `fields` — see [`db.indexes`](/docs/reference/config-api).

The **Unsafe surface performs no normalisation at all**: a failure there arrives as the raw driver error.

---

## `sudo()`

`sudo()` returns a context with the **access decision** bypassed. Everything else still runs.

| Bypassed                                                       | Still runs                                          |
| -------------------------------------------------------------- | --------------------------------------------------- |
| Operation-level access (`query`, `create`, `update`, `delete`) | Every hook                                          |
| Field-level access (`read`, `create`, `update`)                | Field validation                                    |
|                                                                | Field transformations (password hashing, and so on) |
|                                                                | Where-vocabulary validation                         |

<!-- doc-check: excuses="TS2307 '@/.opensaas/types'" reason="the reader's own files, the generated bundle and Next.js or Prisma modules, which only exist in a generated app" -->

```typescript
import type { Context } from '@/.opensaas/types'

export async function purgeExpiredSessions(context: Context) {
  const elevated = context.sudo()
  const expired = await elevated.db.Session.where({ expiresAt: { lt: new Date() } }).all()

  for (const session of expired) {
    await elevated.db.Session.delete({ where: { id: session.id } })
  }
  return expired.length
}
```

The context a hook or an access rule receives has no `sudo()`. There, call [`elevate(context)`](/docs/concepts/hooks#reading-past-the-callers-access), which stays in the write's transaction.

Sudo is not an authorisation — it is you taking the decision instead of the engine. Check the caller's right to elevate _before_ you elevate, in code the caller cannot reach.

`isSudo(context)` from `@opensaas/stack-core` tells you whether a context is elevated. It answers on every context: a request context, a `sudo()` context, a transaction's `tx`, and the context a hook or access rule receives. A write issued through `sudo()` hands its hooks a context for which `isSudo` is true.

<!-- doc-check: excuses="TS2307 '@/.opensaas/types'" reason="the reader's own files, the generated bundle and Next.js or Prisma modules, which only exist in a generated app" -->

```typescript
import { isSudo } from '@opensaas/stack-core'
import type { Context } from '@/.opensaas/types'

export function describeCaller(context: Context): string {
  return isSudo(context) ? 'system' : 'session'
}
```

## `withSession()`

`withSession(session)` returns a context carrying a different session, reusing this one's config, client (including a transaction client — a call inside `context.transaction()` stays in that transaction) and storage. Access control and hooks run normally against the new session.

It substitutes **who** hooks and access control see; it does not change **what** they decide. The derived context can do exactly what a context built with that session directly could do. It is orthogonal to `sudo()` and preserves the receiver's sudo state, so `context.withSession(s).sudo()` and `context.sudo().withSession(s)` are equivalent.

<!-- doc-check: excuses="TS2307 '@/.opensaas/types'" reason="the reader's own files, the generated bundle and Next.js or Prisma modules, which only exist in a generated app" -->

```typescript
import type { Session } from '@opensaas/stack-core'
import type { Context } from '@/.opensaas/types'

async function completeAsOwner(context: Context, job: { ownerSession: Session; taskId: string }) {
  const asOwner = context.withSession(job.ownerSession)
  const task = await asOwner.db.Task.update({
    where: { id: job.taskId },
    data: { status: 'done' },
  })
  if (!task) {
    return { error: 'Task not updatable as its owner' }
  }
  return { id: task.id }
}
```

---

## The Unsafe surface

`context.unsafe` is the deliberately unsecured lane. Everything the secured surface does, it skips:

- no Access Filter
- no Field Visibility
- no `resolveOutput` and no computed fields
- no hooks
- **no error normalisation** — a failure arrives as the raw driver error, with a SQLSTATE rather than a `DatabaseError`

Scoping a query here is yours alone. Say why at the call site.

What it does give you: codec-decoded values, the ORM's streaming result, and the full builder.

| Member                 | What it is                                                                          |
| ---------------------- | ----------------------------------------------------------------------------------- |
| `unsafe.sql`           | The typed SQL builder, untouched                                                    |
| `unsafe.raw`           | The raw tag, untouched — `unsafe.raw.sql\`…\``                                      |
| `unsafe.orm`           | The ORM's collections behind a transparent, marking proxy: `unsafe.orm.public.Post` |
| `unsafe.query(plan)`   | Runs a plan for rows, lazily                                                        |
| `unsafe.execute(plan)` | Runs a plan for statistics                                                          |

`query()` returns a `LazyQueryResult<Row>` — an `AsyncIterable<Row>` that is also a `PromiseLike<Row[]>`, with `toArray()` and `first()`. That streaming is the reason the surface exists for bulk work: it is the one lane a genuinely unbounded read can take.

<!-- doc-check: excuses="TS2307 '@/.opensaas/types', archive" reason="the reader's own files, the generated bundle and Next.js or Prisma modules, which only exist in a generated app; names the surrounding prose supplies" -->

```typescript
import type { Context } from '@/.opensaas/types'

async function archiveEveryPost(context: Context) {
  const rows = context.unsafe.query<{ id: string }>(
    context.unsafe.sql.public.Post.select({ id: true }).build(),
  )
  for await (const row of rows) {
    await archive(row.id)
  }

  return context.unsafe.execute(
    context.unsafe.raw.sql`UPDATE "public"."Post" SET "archived" = true`.affectedCount().build(),
  )
}
```

Inside `context.transaction(...)`, the transaction context's `unsafe` runs through the transaction's own executor, so a script need not close over the outer client.

Neither the bare client nor `prepare()`/`runtime()` is among the surface's own members, in the type or in the runtime value: a prepared statement runs `beforeCompile` once at `prepare()` and never per execution, and an already-compiled plan handed to `runtime()` bypasses the middleware chain — either would execute unobserved.

### Known limits

- That is a statement about the surface's own members, not a claim that nothing reachable through the ORM lane can prepare. The lane is the ORM's collections, whole; a `prepare`-shaped member on one of them is proxied like any other call, which marks the preparation and not the executions that follow.
- Every collection the ORM hands back — off `unsafe.orm`, and off `context.ormHandle`, the plugin-facing engine plumbing described above, which resolves the same collections unproxied — carries its own `ctx: { runtime, context }`, not part of any published type. `ctx.runtime` exposes `query`/`execute` plus a `connection()` the type doesn't declare. Reached through `unsafe.orm`, `.ctx` is wrapped by the same marking proxy as everything else the lane hands back, so a call straight through `ctx.runtime` reaches nothing `unsafe` doesn't already grant. Reached through `context.ormHandle`, which carries no proxy of its own, the same call is unmarked and refused by the tripwire unless the caller marks it themselves — a real reachability gap in a plugin's hands, left open rather than closed here because closing it is `context.ormHandle`'s own construction to do, not this surface's. `runtime.connection()` was assessed the same way, with one wrinkle: it resolves to a connection-scoped object through a `Promise`, which this proxy leaves unwrapped, so that connection is unmarked on **either** path — but an execution through it is still checked by the same tripwire as `runtime` itself, so it's observable rather than a separate escape.
- The ORM's raw guardrails (`lints()`, `budgets()`) are opt-in middleware and the stack installs none. A statement this surface runs meets whatever your application armed, and nothing else.

### When to reach for it

| Reason                                         | Better answer                                                                |
| ---------------------------------------------- | ---------------------------------------------------------------------------- |
| "I need a filter the vocabulary does not have" | Usually a modelling problem. Add the column.                                 |
| "I need a join"                                | `include()` with a refinement                                                |
| "I need a count"                               | `aggregate()`                                                                |
| "I need an unbounded export or backfill"       | **This is the case.** `unsafe.query()` streams; a secured read materialises. |
| "I need a DDL statement or an extension call"  | **This is the case.**                                                        |

---

## Next Steps

- **[Queries & projections](/docs/concepts/queries)** — the ideas behind the read surface
- **[Access Control](/docs/concepts/access-control)** — writing the rules the surface enforces
- **[Config API](/docs/reference/config-api)** — `db` keys, indexes, referential actions
- **[Hooks](/docs/concepts/hooks)** — what runs, and in what order
- **[Field Types API](/docs/reference/fields-api)** — the field builder contract
