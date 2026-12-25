# Config API Reference

Complete API reference for the Stack configuration system. For basic usage and examples, see the [Config System guide](/docs/concepts/config).

## Core Functions

### `config()`

Creates and validates a Stack configuration. Executes plugins if provided.

```typescript
import { config, list } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'

export default config({
  db: { provider: 'postgresql' },
  lists: {
    Post: list({ fields: { title: text() } }),
  },
})
```

**Parameters:**

- `userConfig: OpenSaasConfig` - The configuration object

**Returns:**

- `OpenSaasConfig | Promise<OpenSaasConfig>` - Synchronous if no plugins, async if plugins are present

### `list()`

Defines a list (data model) with type-safe field definitions, access control, and hooks.

```typescript
import { list } from '@opensaas/stack-core'

User: list({
  fields: {/* ... */},
  access: {/* ... */},
  hooks: {/* ... */},
})
```

**Type Parameter:**

- `T` - The TypeScript type of items in this list (optional, auto-inferred from generated types)

**Parameters:**

- `config: object` - List configuration object

**Returns:**

- `ListConfig<T>` - Typed list configuration

---

## Configuration Types

### `OpenSaasConfig`

The root configuration object for your Stack application.

```typescript
export default config({
  db: DatabaseConfig,
  lists: Record<string, ListConfig>,
  ui?: UIConfig,
  mcp?: McpConfig,
  storage?: StorageConfig,
  opensaasPath?: string,
  output?: OutputConfig,
  plugins?: Plugin[],
})
```

#### Properties

##### `db` (required)

Database connection configuration.

**Type:** [`DatabaseConfig`](#databaseconfig)

##### `lists` (required)

Dictionary of list definitions. Keys must be in PascalCase (e.g., `Post`, `BlogPost`, `AuthUser`).

**Type:** `Record<string, ListConfig>`

**Example:**

```typescript
lists: {
  Post: list({ /* ... */ }),
  User: list({ /* ... */ }),
  BlogPost: list({ /* ... */ }),
}
```

##### `ui`

Admin UI customization options.

**Type:** [`UIConfig`](#uiconfig)

##### `onAfterTransactionError`

`(report: AfterTransactionErrorReport) => void | Promise<void>` — called once for each `afterTransaction` hook that throws, with `{ error, status, listKey, operation }`. A throwing hook never changes a write's or `context.transaction()`'s result; when this is unset, or itself throws, the error is written to `console.error`.

##### `isFrameworkControlFlow`

`(thrown: unknown) => boolean` — recognises a host framework's control flow (a redirect, a not-found, a rendering bailout) thrown from inside an access rule, so the Session vocabulary, MCP's advertised vocabulary and the admin's nav counts let it propagate to the framework instead of folding it into a logged deny. It is added to the built-in recognition of Next.js's control-flow digests and React's postpone, never in place of it, and an `Error` whose `cause` chain reaches a recognised value has that value rethrown. A predicate that throws recognises nothing: the built-in recognition still applies, a rule's own throw still denies and is logged, and the predicate's failure is written to `console.error` once per predicate.

The MCP handler rethrows a recognised value to its host rather than answering it with a 500, so Next.js handles a `redirect()` or `notFound()` from an MCP request as it does from any route handler. Any other throw that escapes a request is still logged and answered 500.

The generated `.opensaas/context.ts` sets this to Next.js's own `unstable_rethrow` when the project's `package.json` declares `next`, OR'ed with any predicate the config declares. It loads `next/navigation` lazily, so a script that loads the bundle under plain Node, where that module does not resolve, keeps the built-in recognition alone. Declare one yourself only for another framework:

```typescript
export default config({
  db: { provider: 'postgresql' },
  lists: {},
  isFrameworkControlFlow: (thrown) => thrown instanceof Response,
})
```

##### `mcp`

Model Context Protocol server configuration for AI assistant integration.

**Type:** [`McpConfig`](#mcpconfig)

##### `storage`

File/image upload storage provider configuration.

**Type:** [`StorageConfig`](#storageconfig)

##### `opensaasPath`

Directory where the generated `.opensaas` bundle is placed (context, types, lists, plugin types, prisma extensions, and the patched Prisma client).

**Type:** `string`
**Default:** `".opensaas"`

> **Precedence:** This option still works exactly as before. When [`output.opensaasDir`](#outputconfig) is set, it takes precedence over `opensaasPath`. The effective bundle directory is `output.opensaasDir` (if set), else `opensaasPath` (if set), else the default `.opensaas`.

##### `output`

Relocate the generator's output so `opensaas generate` can coexist with an existing `prisma/` directory (for example during a KeystoneJS → stack migration) without clobbering it.

**Type:** [`OutputConfig`](#outputconfig)

##### `plugins`

Array of plugins to extend stack functionality.

**Type:** [`Plugin[]`](#plugin)

---

### `OutputConfig`

Configures where `opensaas generate` writes its output. All paths are resolved relative to the project root (the directory the CLI runs in). When omitted, the Contract module goes to `prisma/contract.ts` and the bundle to `.opensaas/`.

The generated files' cross-references follow these locations automatically — `context.ts` imports the project's `opensaas.config` and the emitted contract artifacts from the resolved directories, and the top-level `prisma.config.ts` points the Prisma CLI at the configured Contract module.

```typescript
output: {
  contractModule?: string,
  opensaasDir?: string,
}
```

#### Properties

##### `contractModule`

Path to the generated Contract module. `contract.json` and `contract.d.ts` are emitted into its directory.

**Type:** `string`
**Default:** `"prisma/contract.ts"`

##### `opensaasDir`

Directory for the generated `.opensaas` bundle: `types.ts`, `lists.ts`, `context.ts`, `plugin-types.ts` and `tables.ts`. Those file names are not configurable — only the directory holding them moves.

**Type:** `string`
**Default:** `".opensaas"`

> **Precedence with `opensaasPath`:** The effective bundle directory is resolved as `output.opensaasDir` > [`opensaasPath`](#opensaaspath) > the default `.opensaas`. `output.opensaasDir` overrides the pre-existing top-level `opensaasPath` when both are set; setting `opensaasPath` alone continues to relocate the bundle exactly as before.

**Example:**

```typescript
import { config } from '@opensaas/stack-core'

export default config({
  db: { provider: 'postgresql' },
  lists: {},
  output: {
    contractModule: 'prisma-opensaas/contract.ts',
    opensaasDir: 'generated/opensaas',
  },
})
```

---

### `DatabaseConfig`

Everything the stack needs to know about the database. There is **no connection URL here**: the runtime resolves it from the environment (see [Resolving the connection](#resolving-the-connection)), and nothing that merely loads the config opens a connection.

```typescript
type DatabaseConfig = {
  provider: 'postgresql'
  idField?: IdFieldStrategy
  defaults?: { timestamp?: { nativeType?: string } }
  extensions?: ExtensionDescriptor[]
  client?: DatabaseClientConfig
  schemas?: string[]
  timestamps?: boolean
  keystoneCompat?: boolean
  prismaGeneratorOptions?: {
    importFileExtension?: 'ts' | 'js'
    moduleFormat?: 'esm' | 'commonjs'
  }
}
```

That is the complete key list. A minimal config is one line:

```typescript
import { config } from '@opensaas/stack-core'

export default config({
  db: { provider: 'postgresql' },
  lists: {},
})
```

{% callout type="warning" %}
There is no `prismaClientConstructor`, no `db.url`, no `extendPrismaSchema`, no `joinTableNaming`, no `shadowDatabaseUrl` and no `useMigrations`. The client is built by the generated `.opensaas/context.ts` from the committed contract artifact; the schema is the contract, not a string to post-process.
{% /callout %}

#### Properties

##### `provider` (required)

**Type:** `'postgresql'`

A single literal, not a union. PostgreSQL is the only target: the secured surface's row lock, advisory locks, `ilike`-lowered `contains` and native vector columns all depend on it, and a portable subset of those is not the same feature.

##### `idField`

The id strategy every list gets unless it declares its own list-level `db.idField`.

**Type:** `'uuid7' | 'cuid2' | 'cuid' | 'int autoincrement'`
**Default:** `'uuid7'`

```typescript
db: {
  provider: 'postgresql',
  idField: 'int autoincrement',
}
```

`'cuid'` keeps the id a `text` column and mints cuid2 for new rows. Use it to adopt a database whose ids are cuid v1 values, which `'cuid2'` (`char(24)`) cannot hold. Existing ids of any other shape, such as better-auth's own 32-character ids, keep working too.

A [singleton list](#issingleton) derives its id from `isSingleton` and refuses this option.

##### `defaults`

A native type applied to every field of a kind, plugin lists included.

```typescript
db: {
  provider: 'postgresql',
  defaults: { timestamp: { nativeType: 'Timestamp(3)' } },
}
```

`defaults.timestamp.nativeType` takes `Timestamp` or `Timestamptz`, with an optional precision, and applies to every `timestamp()` field and both auto-timestamps, `createdAt` and `updatedAt`. A field's own `db.nativeType` wins. `Timestamp` columns are timezone-naive: a read returns the zoneless ISO string (no `Z`), and that same string is accepted on write-back.

A `Timestamp` column needs a UTC database session. Otherwise `createdAt` and `updatedAt` disagree by the session's UTC offset.

Separately, `new Date(row.at)` parses a zoneless string as process-local time, even on a UTC session. For a UTC-valued column, parse it with a `Z` appended: `new Date(`${row.at}Z`)`.

Adopting a database whose `updatedAt` columns carry a `now()` default drops that default, because `updatedAt` is application-side ([ADR-0048](https://github.com/OpenSaasAU/stack/blob/main/docs/adr/0048-the-deleted-psl-constructs-become-config-defaults-not-ddl.md)). A raw `INSERT` that omits the `NOT NULL` column then fails instead of taking `now()`. On a `Timestamp` column the ORM writes `updatedAt` in UTC while `createdAt`'s `clock_timestamp()` default uses the session's timezone, so the two differ on a non-UTC session.

##### `foreignKeyNaming` and `indexNaming`

Both take `'prisma7'`, and both exist so an existing Prisma 7 database is adopted without renaming anything in it.

- `foreignKeyNaming: 'prisma7'` stores each foreign key in a column named after its relationship field (`author`). By default the column is `authorId`. Your code uses `authorId` either way, and `db.foreignKey.map` on a field still wins.
- `indexNaming: 'prisma7'` derives index, unique and foreign-key constraint names the way Prisma 7 did.

```typescript
db: {
  provider: 'postgresql',
  foreignKeyNaming: 'prisma7',
  indexNaming: 'prisma7',
}
```

Set them once, before the first migration. Changing either on a live database plans a rename or a rebuild.

##### `extensions`

Extension packs the contract declares. Each descriptor names a package; one declaration drives the contract module, `prisma.config.ts` and the runtime client.

**Type:** `{ name: string; from: string; postgresExtension?: string | { name: string; schema?: string } }[]`

```typescript
db: {
  provider: 'postgresql',
  extensions: [{ name: 'pgvector', from: '@prisma/orm-extension-pgvector' }],
}
```

`name` is the binding that spells the pack's types on a field (`type.pgvector.Vector(n)`) and the identity two declarations merge on: the same `name` declared twice with a different `from` is a config error. A plugin adds its own through `PluginContext.addExtension`.

`postgresExtension` is the Postgres extension the pack's types need. The contract declares it, so Prisma creates it before your tables. It is known for the pgvector and PostGIS packs, so name it only for another pack, or to install the extension in a schema other than `public`:

```typescript
db: {
  provider: 'postgresql',
  extensions: [
    {
      name: 'pgvector',
      from: '@prisma/orm-extension-pgvector',
      postgresExtension: { name: 'vector', schema: 'extensions' },
    },
  ],
}
```

A declared pack must publish `/pack`, `/control` and `/runtime` subpaths, or `ExtensionSubpathError` names the one that is missing. Installing the extension in the database is part of [deployment](/docs/how-to/deploy).

##### `client`

Per-deployment pool binding for the generated runtime client. Nothing here reaches the contract — it is read only by `.opensaas/context.ts` when it constructs the client.

**Type:**

```typescript
type DatabaseClientConfig = {
  poolOptions?: PostgresOptionsBase['poolOptions']
  pg?: () => Pool
}
```

`pg` is a **factory, not an instance**. The config is loaded by the CLI and by tooling that never issues a query, and none of it should open a connection; the factory is called at most once, after the config promise resolves, under the runtime's client singleton.

```typescript
import { Pool, neonConfig } from '@neondatabase/serverless'
import ws from 'ws'

db: {
  provider: 'postgresql',
  client: {
    pg: () => {
      neonConfig.webSocketConstructor = ws
      return new Pool({ connectionString: process.env.DATABASE_URL })
    },
  },
}
```

Omit `client` entirely to let the runtime open its own pool from the resolved database URL. `resolveRuntimeConnection` from `@opensaas/stack-core/db-client` is what reads this key — see [building a second client synchronously](/docs/reference/context-api).

##### `schemas`

PostgreSQL multi-schema support: the schemas the datasource spans.

**Type:** `string[]`

```typescript
db: {
  provider: 'postgresql',
  schemas: ['public', 'auth'],
}
```

Combine with a per-list `db.schema` to place a model in a specific schema. When unset, everything lives in `public`.

##### `timestamps`

Auto-inject `createdAt` and `updatedAt` into every list.

**Type:** `boolean`
**Default:** `false`

```typescript
db: {
  provider: 'postgresql',
  timestamps: true,
}
```

Off by default, and deliberately: Keystone 6 never adds timestamps automatically either, which is what keeps a Keystone → stack migration non-destructive. A list opts in either by enabling this flag or by declaring the fields itself.

A per-list `db.timestamps` overrides the global setting. When timestamps are enabled but a list already declares its own `createdAt` or `updatedAt` field, the auto column is skipped for that field, so the contract never carries a duplicate column.

Both columns are then **system fields**: always readable, never writable through the secured surface, and always present in a projection.

###### Cost: `updatedAt` is application-side

`createdAt` takes a database `clock_timestamp()` default: the time the row was written, not the time its transaction began. `updatedAt` does not have a database backstop — it is maintained by the write pipeline, in the application ([ADR-0048](https://github.com/OpenSaasAU/stack/blob/main/docs/adr/0048-the-deleted-psl-constructs-become-config-defaults-not-ddl.md)).

Two consequences, both taken knowingly:

- **A write that bypasses the ORM leaves it stale.** `psql`, `opensaas db update`, and [the Unsafe surface](/docs/reference/context-api#the-unsafe-surface) all write the row without touching `updatedAt`.
- **`update({})` no longer moves it.** An update carrying no changed columns is not a write, so the timestamp does not advance. Code that used an empty update as a "touch" needs to set a column.

If you need a database-enforced modification time, add it yourself as a trigger in a migration and treat the column as read-only from the config's side.

##### `keystoneCompat`

Mirror Keystone 6's implicit empty-string default on non-null text columns, so a migrating project reaches schema parity without hand-setting `defaultValue: ''` across dozens of columns.

**Type:** `boolean`
**Default:** `false`

```typescript
db: {
  provider: 'postgresql',
  keystoneCompat: true,
}
```

It never affects nullable text, a field with an explicit `defaultValue`, or any non-text field.

**Known limit:** the flag is inert for `validation: { isRequired: true }` and for `validation: { length: { min: N } }` with `N > 0` — and `isRequired` is Keystone's commonest text column. Keystone renders both as `NOT NULL DEFAULT ''`, but here `''` is a value the field's own validator refuses, so carrying the default would write a row the config forbids. A migrating project sees `DROP DEFAULT` in `prisma db update --dry-run` for those columns and has to relax the validation alongside setting the default. A column made non-null through `db: { isNullable: false }` alone still gets the default, as does one declaring `length: { min: 0 }` or a `length.max`.

##### `prismaGeneratorOptions`

Override the generator options the CLI emits for the `.opensaas` client subtree.

**Type:** `{ importFileExtension?: 'ts' | 'js'; moduleFormat?: 'esm' | 'commonjs' }`
**Default:** `{ importFileExtension: 'ts', moduleFormat: 'esm' }`

The defaults make the whole generated bundle statically resolvable and match the explicit `.ts` import-extension style the rest of `.opensaas` uses. Supply this only when a consumer needs a different module story. Any value you provide wins; omitted keys keep their default.

#### Resolving the connection

The connection URL is resolved at runtime, in this order:

1. `DIRECT_DATABASE_URL`
2. `DATABASE_URL`
3. the Dev database's state file, written by a running `opensaas dev`
4. otherwise `DatabaseUrlUnresolvedError`

`DIRECT_DATABASE_URL` wins so that a schema command reaches a direct connection rather than a pooler that cannot run DDL.

Two root exports read that order: `resolveDatabaseUrl()`, which throws when nothing resolves, and `findDatabaseUrl()`, which does not — the generated `prisma.config.ts` calls the second.

Provenance is load-bearing, not just a value: only when the URL came from the Dev database's state file does the generated context bind a single connection and skip the contract-marker read.

---

#### Referential actions

A relationship's `db` block carries the foreign key's shape. The actions are a typed union, in the ORM's own spelling, so the generated contract re-emits the value verbatim:

```typescript
type ReferentialAction = 'cascade' | 'restrict' | 'noAction' | 'setNull' | 'setDefault'
```

```typescript
import { list } from '@opensaas/stack-core'
import { relationship, text } from '@opensaas/stack-core/fields'

export const lists = {
  Post: list({
    fields: {
      title: text(),
      author: relationship({
        ref: 'User.posts',
        db: { foreignKey: true, isNullable: false, onDelete: 'cascade' },
      }),
    },
  }),
}
```

| Key          | Type                         | Meaning                                                     |
| ------------ | ---------------------------- | ----------------------------------------------------------- |
| `foreignKey` | `boolean \| { map: string }` | Which side owns the foreign-key column, or what to call it  |
| `isNullable` | `boolean`                    | Whether the column may be `NULL`                            |
| `onDelete`   | `ReferentialAction`          | What happens to this row when the referenced row is deleted |
| `onUpdate`   | `ReferentialAction`          | What happens when the referenced key changes                |

`foreignKey` carries two senses in one key. The **boolean** form answers "which side owns it", and is meaningful only on a bidirectional `ref: 'List.field'` — a list-only `ref: 'List'` always owns the foreign key, so a boolean there is rejected. The **`{ map }`** form renames the column without changing ownership, and works on both. That is the form an adopted table needs:

```typescript
import { list } from '@opensaas/stack-core'
import { relationship } from '@opensaas/stack-core/fields'

export const Post = list({
  fields: {
    author: relationship({ ref: 'User.posts', db: { foreignKey: { map: 'author_id' } } }),
  },
})
```

The action is a value in the config, not a string spliced into a schema file. There is no `extendPrismaSchema` on a field.

##### Cost: a required-foreign-key cycle is unwritable

Two lists that each hold a **non-nullable** foreign key to the other cannot be created through the secured surface at all. The first `create` has no id to `connect` to, and there is no nested-write form that would let both rows come into existence in one statement — nested `create` left the secured write surface deliberately ([ADR-0050](https://github.com/OpenSaasAU/stack/blob/main/docs/adr/0050-nested-relation-input-leaves-the-secured-write-surface.md)), because a nested write cannot be gated per row.

The fix is a modelling one: make one side nullable, create both rows, then connect. If the cycle is genuinely required at the database level, the pair has to be written on [the Unsafe surface](/docs/reference/context-api#the-unsafe-surface) inside a transaction with the constraint deferred — and every access rule you would have relied on is yours to apply by hand there.

#### Many-to-many is a junction list

There is no implicit join table. A many-to-many relationship is **authored as its own list**: a to-one relationship to each side, its own id, and a unique `db.indexes` entry over the pair.

```typescript
import { list } from '@opensaas/stack-core'
import { relationship, timestamp } from '@opensaas/stack-core/fields'

export const lists = {
  Lesson: list({
    fields: { enrolments: relationship({ ref: 'Enrolment.lesson', many: true }) },
  }),
  Teacher: list({
    fields: { enrolments: relationship({ ref: 'Enrolment.teacher', many: true }) },
  }),
  Enrolment: list({
    fields: {
      lesson: relationship({ ref: 'Lesson.enrolments', db: { foreignKey: true } }),
      teacher: relationship({ ref: 'Teacher.enrolments', db: { foreignKey: true } }),
      assignedAt: timestamp(),
    },
    db: {
      indexes: [{ fields: ['lesson', 'teacher'], unique: true }],
    },
  }),
}
```

An implicit join table is a row the application cannot see, gate or hook — which is exactly the thing this stack exists to prevent. Naming it costs one extra list and buys access control on the edge, hooks on the edge, and somewhere to put the column (`assignedAt` above) that every real join table eventually grows.

Reading across it is one hop further:

```typescript
import type { Context } from '@/.opensaas/types'

async function teacherNames(context: Context, lessonId: string) {
  const lesson = await context.db.Lesson.where({ id: lessonId })
    .include('enrolments', (enrolment) => enrolment.include('teacher', (t) => t.select('name')))
    .first()

  if (!lesson) return []

  return lesson.enrolments.flatMap((enrolment) =>
    enrolment.teacher ? [enrolment.teacher.name] : [],
  )
}
```

Each to-one hop off an included row is a null check — see [arity decides nullability](/docs/reference/context-api#cost-every-to-one-read-off-an-included-row-is-a-null-check).
---

### `ListConfig`

Configuration for a single list (data model).

```typescript
list({
  fields: Record<string, FieldConfig>,
  ownedBy?: string,
  access?: {
    operation?: OperationAccess
  },
  hooks?: Hooks,
  hookContext?: Record<string, 'boolean' | 'string' | 'number'>,
  mcp?: ListMcpConfig,
  isSingleton?: boolean,
  db?: {
    map?: string
    schema?: string
    timestamps?: boolean
    idField?: IdFieldStrategy
    indexes?: ListIndex[]
  },
})
```

{% callout type="warning" %}
`access` carries `operation` and nothing else. There is no `access: { filter }` and no `access: { fields }` — a rule scopes a read by **returning** a filter from an `operation` function, and field-level rules live on the field. See [Access Control](/docs/concepts/access-control).
{% /callout %}

#### Properties

##### `fields` (required)

Field definitions for this list. Keys are field names (camelCase recommended).

**Type:** `Record<string, FieldConfig>`

**See:** [Field Types guide](/docs/concepts/field-types) for available field types

##### `access`

Access control rules for this list.

**Type:** `{ operation?: OperationAccess }`

**See:** [Access Control guide](/docs/concepts/access-control)

##### `ownedBy`

The name of the to-one relationship that says whose row this is, such as
`'author'`. It scopes `query`, `update` and `delete` to the signed-in user's rows,
lets anyone signed in create, fills in the owner on a new row, and refuses naming
someone else. A rule you write in `access`, or on the owner field, replaces that
slot only. `ownRows(field)` is the same filter, for a wider rule. See
[Rows that belong to a user](/docs/concepts/access-control#rows-that-belong-to-a-user).

##### `ui.labelField`

The scalar field relationship pickers and tables use to label a record of this list. Defaults to `name`, then `title`, then `id`. Set it for a list with neither, for example `ui: { labelField: 'email' }`. A relationship picker on a self-referential field never offers the row being edited as its own target.

##### `hooks`

List-level hooks for data transformation and side effects.

**Type:** [`Hooks`](#hooks-1)

**See:** [Hooks guide](/docs/concepts/hooks)

##### `hookContext`

The values a write on this list may pass its own hooks, such as
`{ dispatchedByCaller: 'boolean' }`. Each is optional, none is stored, and only
server code can send one. See
[Telling a write's hooks something](/docs/concepts/hooks#telling-a-writes-hooks-something).

##### `mcp`

Model Context Protocol configuration for this list.

**Type:** [`ListMcpConfig`](#listmcpconfig)

##### `isSingleton`

Marks a list that holds exactly one row — application settings, a feature-flag record.

**Type:** `boolean`

A singleton derives its id from `isSingleton` and refuses `db.idField`. On the secured surface it carries **`get()`** in place of the composed read: there is nothing to filter, order or page. `get({ include })` accepts a boolean per relation only — there is one row, so a nested refinement has nothing to scope, and a non-boolean value is refused (see [`include()`](/docs/reference/context-api#include)).

##### `db.map`

The database table name, when it differs from the list key.

**Type:** `string`

##### `db.schema`

Which of the datasource's [`schemas`](#schemas) this list's table lives in.

**Type:** `string`

##### `db.timestamps`

Per-list override of the global [`db.timestamps`](#timestamps).

**Type:** `boolean`

##### `db.idField`

Per-list override of the global [`db.idField`](#idfield). Refused on a singleton.

**Type:** `IdFieldStrategy`

##### `db.indexes`

Model-level `@@unique`/`@@index` constraints, spanning one or more of this list's own fields.

**Type:** `ListIndex[]`

```typescript
type ListIndexFieldRef = string | { field: string }

type ListIndex = {
  fields: ListIndexFieldRef[]
  unique?: boolean // default: false
  name?: string // the constraint's own name
  where?: string // a partial index's predicate, as raw SQL
}
```

Field-level [`isIndexed`](/docs/reference/fields-api#isindexed) is the sugar for the unnamed single-column case. `db.indexes` is the full form — reach for it when a constraint needs a `name` (for adopting an existing live constraint under a name the generator would not derive) or spans more than one column. Arity is incidental: an entry names **one or more** of the list's own OpenSaaS field names (not raw database column names). The generator resolves each to its column — a scalar field's own name (unaffected by `db.map`), or a relationship field's foreign key column (`<field>Id`) when this side owns it.

{% callout type="warning" %}
An index column carries **no sort direction**. `ListIndexFieldRef` has no `sort` key, so `{ field, sort }` fails at `pnpm generate` time, naming the list and the entry ([ADR-0040](https://github.com/OpenSaasAU/stack/blob/main/docs/adr/0040-the-generator-emits-a-typescript-contract-module-not-psl.md)) — the index keeps its column order.
{% /callout %}

**Example — composite unique (a database-level backstop a hook's existence check can't close on its own):**

```typescript
import { list } from '@opensaas/stack-core'
import { relationship } from '@opensaas/stack-core/fields'

export const Audition = list({
  fields: {
    student: relationship({ ref: 'Student.auditions' }),
    production: relationship({ ref: 'Production.auditions' }),
  },
  db: {
    indexes: [{ fields: ['student', 'production'], unique: true }],
  },
})
```

The two relationship fields resolve to their foreign-key columns, so the constraint spans `studentId` and `productionId`.

**Example — single-field entry, naming an adopted constraint:**

```typescript
import { list } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'

export const RateLimit = list({
  fields: { key: text() },
  db: {
    indexes: [{ fields: ['key'], unique: true, name: 'RateLimit_key_key' }],
  },
})
```

`key` carries no field-level `isIndexed` here: `db.indexes` owns that column instead, which is what lets the constraint keep the name a live database already gave it.

**Example — a partial unique index:**

```typescript
import { list } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'

export const TextMessage = list({
  fields: { twilioSid: text() },
  db: {
    indexes: [
      {
        fields: ['twilioSid'],
        unique: true,
        name: 'TextMessage_twilioSid_unique_idx',
        where: `("twilioSid" <> ''::text)`,
      },
    ],
  },
})
```

`where` is raw SQL authored by the application — the body of the `WHERE` clause, in database column names — and is emitted as a string literal, so quotes and backticks are safe. An entry with `where` must also carry a `name`, and it never replaces or collides with a field-level `isIndexed` on the same column. It is a partial index; with `unique: true` it is a partial unique index, not a unique constraint. Prisma compares the text byte-for-byte with how PostgreSQL prints the predicate back, so copy it from `pg_indexes.indexdef` (note the `::text` cast and the parentheses); text that differs plans a drop and recreate.

**Example — a composite index under an adopted name:**

```typescript
import { list } from '@opensaas/stack-core'
import { text, timestamp } from '@opensaas/stack-core/fields'

export const AuthVerification = list({
  fields: {
    identifier: text(),
    createdAt: timestamp(),
  },
  db: {
    indexes: [
      {
        fields: ['identifier', { field: 'createdAt' }],
        name: 'AuthVerification_identifier_createdAt_idx',
      },
    ],
  },
})
```

The bare string and the wrapped `{ field }` form are interchangeable.

**`createdAt`/`updatedAt` are valid even with no declared field.** An entry may name either as long as the list's auto-timestamps (`db.timestamps`, global or per-list) are enabled for that column — the auto-injected column has no table-name mapping of its own, so the field name and column name coincide:

```typescript
import { list } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'

export const Verification = list({
  fields: { identifier: text() },
  db: {
    timestamps: true,
    indexes: [{ fields: ['identifier', 'createdAt'] }],
  },
})
```

The second list declares no `createdAt` field; `db.timestamps` is what makes the name resolvable.

**Errors at `pnpm generate` time** (each names the list and the entry):

- An entry naming a field the list doesn't have (unless it's `createdAt`/`updatedAt` and auto-timestamps are enabled for that column — see above), a virtual field, a to-many relationship, or the non-FK side of a one-to-one relationship.
- An entry whose `fields` array is empty.
- An entry naming a field that maps to more than one database column, which has no single column to index.
- A single-field entry that indexes the exact column a field-level `isIndexed` on the same list already indexes — the error names both the field/`isIndexed` and the entry, since either one should be removed rather than both left producing the same constraint.
- A field reference carrying a `sort` key — an index column has no sort direction (see the callout above).

No entry is ever silently dropped or emitted as an invalid constraint.

**Deliberately not validated:** duplicate names across entries, and two entries covering the same column set — the database catches both with messages naming the columns, and all `db.indexes` entries live in one place.

##### Cost: a hand-managed index gets no per-field violation messages

A unique violation raised by a constraint **the generator emitted** is resolved through the generated constraint map: `UniqueConstraintViolation` arrives carrying `list`, `fields` and a per-field `fieldErrors` a form can render directly.

A constraint you added by hand — in a migration, or adopted from a live database and never declared here — is not in that map. The violation still surfaces as a `UniqueConstraintViolation`, but with a generic message and an **empty `fields`** ([ADR-0042](https://github.com/OpenSaasAU/stack/blob/main/docs/adr/0042-transactions-lose-isolation-levels-and-errors-become-stack-owned.md)).

Declaring the constraint here is what buys the message. That is the reason `db.indexes` accepts a `name`: an existing live constraint can be adopted under the name it already has, and from then on it resolves like any other.

---

### `OperationAccess`

Operation-level access control rules.

```typescript
access: {
  operation: {
    query?: AccessControl,
    create?: CreateAccessControl,
    update?: AccessControl,
    delete?: AccessControl,
  }
}
```

#### Properties

`query`, `update`, and `delete` accept an `AccessControl` function that returns:

- `true` - Allow access
- `false` - Deny access
- a **filter** — a predicate in the [Where vocabulary](/docs/reference/context-api#the-where-vocabulary), ANDed into the read

**`create` accepts a `boolean` result only** — `true` or `false`. There is no
existing row to scope with a filter, so a `create` rule that returns one (or any
other non-boolean) throws `InvalidCreateAccessResultError` rather than being
treated as an allow. It is typed `CreateAccessControl`, and also receives the
caller's `inputData`, so it can compare the new row with the session. See
[Comparing a new row with the session](/docs/concepts/access-control#comparing-a-new-row-with-the-session):

```typescript
create: ({ session, inputData }) => session?.userId != null && inputData.ownerId === session.userId
```

**Type:** `AccessControl<T>`

**Function signature:**

```typescript
type AccessControl<T> = (args: {
  session: Session
  item?: T // Present for update/delete
  context: AccessContext
}) => boolean | PrismaFilter<T> | Promise<boolean | PrismaFilter<T>>
```

**Examples:**

A rule that returns a boolean allows or denies the whole operation. A rule that
returns a filter scopes it, so a caller who owns nothing matches nothing rather
than receiving an error — that is how "only the author may update" is written,
without reaching for `item`.

Each filter-returning rule denies outright when there is no session to scope to.
That branch is not defensive style: the engine refuses a predicate that resolved
to `undefined` rather than dropping it, so `{ authorId: session?.userId }` is an
error for an anonymous caller, not a match-everything read.

A filter names the list's stored columns and its relationships, combined with
`AND`, `OR` and `NOT`. On a list annotated with its generated type
(`list<Lists.Post.TypeInfo>({ … })`) a misspelt name is a compile error at any
depth, so write the rule inline there to have it checked. A rule declared apart
from the list as a bare `AccessControl` accepts any name and fails when it runs.

`create` is the exception — it accepts a boolean result only, because there are
no existing rows to scope. Returning a filter from it throws.

```typescript
query: ({ session }) => !!session

update: ({ session }) => (session ? { authorId: { equals: session.userId } } : false)

query: ({ session }) => (session ? { authorId: { equals: session.userId } } : false)

create: ({ session }) => !!session
```

---

### `Hooks`

List-level hooks for data transformation and side effects.

```typescript
hooks: {
  resolveInput?: (args: HookArgs) => Promise<Partial<T>>,
  validateInput?: (args: HookArgs & { addValidationError: (msg: string, options?: { code?: string }) => void }) => Promise<void>,
  beforeOperation?: (args: HookArgs) => Promise<void>,
  afterOperation?: (args: HookArgs) => Promise<void>,
}
```

#### Hook Types

##### `resolveInput`

Transform input data before validation and database write.

**When called:** During `create` and `update` operations

**Use cases:** Auto-populate fields, set defaults, normalize data

**Example:**

```typescript
resolveInput: async ({ resolvedData, operation }) => {
  // Auto-set publishedAt when status changes to published
  if (resolvedData.status === 'published' && !resolvedData.publishedAt) {
    resolvedData.publishedAt = new Date()
  }
  return resolvedData
}
```

##### `validateInput`

Custom validation logic beyond field-level validation rules.

**When called:** During `create` and `update` operations, after `resolveInput`

**Use cases:** Cross-field validation, business logic validation

**Example:**

```typescript
validateInput: async (args) => {
  // `ValidateHookArgs` is a union whose `delete` member has no `resolvedData`,
  // so narrow on `operation` before destructuring — a guard inside the body
  // runs after the destructure the compiler has already rejected.
  if (args.operation === 'delete') return
  const { resolvedData, addValidationError } = args
  if (resolvedData.endDate < resolvedData.startDate) {
    addValidationError('End date must be after start date')
  }
}
```

##### `beforeOperation`

Side effects before database operation. Does NOT modify data.

**When called:** Before `create`, `update`, or `delete` operations

**Use cases:** Logging, notifications, pre-operation checks

**Example:**

```typescript
beforeOperation: async (args) => {
  // `item` is on the update and delete members only — `create` has no row yet.
  await auditLog.record({
    operation: args.operation,
    userId: args.context.session?.userId,
    itemId: args.operation === 'create' ? undefined : args.item.id,
  })
}
```

##### `afterOperation`

Side effects after database operation. Does NOT modify data.

**When called:** After `create`, `update`, or `delete` operations

**Use cases:** Cache invalidation, webhooks, post-operation cleanup

**Parameters:**

- `operation` - The operation that was performed
- `item` - The item after the operation (`create` and `update` only — the `delete` member does not carry it)
- `originalItem` - The item before the operation (`update` and `delete` only — the `create` member does not carry it)
- `context` - Access context with session and database access

Because those two members sit on different branches of the union, narrow on
`operation` before destructuring:

**Example:**

```typescript
afterOperation: async (args) => {
  if (args.operation === 'delete') {
    await invalidateCache(`post:${args.originalItem.id}`)
    return
  }

  const { item } = args
  await invalidateCache(`post:${item.id}`)
  await sendWebhook({ event: `post.${args.operation}`, data: item })

  // Compare previous and new values for update operations
  if (args.operation === 'update') {
    const { originalItem } = args
    if (originalItem.status !== item.status) {
      await notifyStatusChange(originalItem.status, item.status)
    }
  }
}
```

#### `HookArgs`

Arguments passed to hook functions.

```typescript
type HookArgs<T> = {
  operation: 'create' | 'update' | 'delete'
  resolvedData?: Partial<T> // Input data (not present for delete)
  item?: T // Existing item (for update/delete)
  context: AccessContext
}
```

---

### `FieldConfig`

Base configuration for all field types. Each field type extends this with type-specific options.

```typescript
type BaseFieldConfig = {
  type: string
  access?: FieldAccess
  defaultValue?: unknown
  hooks?: FieldHooks
  needs?: readonly string[] | NeedsObject
  mcp?: { defaultField?: boolean }
  ui?: object
}
```

#### Common Properties

##### `type` (required)

Field type identifier (e.g., `'text'`, `'integer'`, `'relationship'`).

**Type:** `string`

##### `access`

Field-level access control.

**Type:** [`FieldAccess`](#fieldaccess)

**Example:**

```typescript
internalNotes: text({
  access: {
    read: ({ session }) => session?.role === 'admin',
    create: ({ session }) => session?.role === 'admin',
    update: ({ session }) => session?.role === 'admin',
  },
})
```

##### `defaultValue`

Default value when creating new items.

**Type:** Varies by field type

##### `hooks`

Field-level hooks for data transformation.

**Type:** [`FieldHooks`](#fieldhooks)

##### `ui`

UI-specific configuration passed to field components.

**Type:** `object`

**Common UI options:**

- `component?: React.Component` - Custom field component
- `fieldType?: string` - Reference to globally registered field type
- `valueForClientSerialization?: (args) => unknown` - Transform value before sending to browser
- `listView?: { defaultColumn?: boolean }` - Whether this field belongs in a list/related-list table's default column set (default `true`). Naming the field explicitly in `ui.listView.initialColumns` or a relationship's `ui.itemView.columns` always shows it regardless of this flag. **Presentation only** — it does not affect who can read the field; use `access.read` for that.

##### `mcp`

**Type:** `object`

- `defaultField?: boolean` - Whether an MCP tool returns this field when the caller names no `fields` (default `true`; `embedding()` sets `false`). Naming the field returns it either way. It does not affect who can read the field; use `access.read` for that.

---

### `FieldAccess`

Field-level access control rules.

```typescript
access: {
  read?: AccessControl,
  create?: AccessControl,
  update?: AccessControl,
}
```

#### Properties

Each property accepts an `AccessControl` function that returns `true` (allow) or `false` (deny).

**Example:**

```typescript
password: password({
  access: {
    // Never allow reading password field
    read: () => false,
    // Only admins can set passwords
    create: ({ session }) => session?.role === 'admin',
    update: ({ session }) => session?.role === 'admin',
  },
})
```

---

### `FieldHooks`

Field-level hooks for data transformation and side effects.

```typescript
hooks: {
  resolveInput?: (args) => Promise<TInput | undefined> | TInput | undefined,
  resolveOutput?: (args) => TOutput | undefined,
  beforeOperation?: (args) => Promise<void> | void,
  afterOperation?: (args) => Promise<void> | void,
}
```

#### Hook Types

##### `resolveInput`

Transform field value before database write.

**When called:** During `create` and `update` operations

**Use cases:** Hash passwords, normalize data, transform input format

**Example:**

```typescript
password: password({
  hooks: {
    // A field `resolveInput` receives the whole resolved payload and reads its
    // own value out of it under `fieldKey` — there is no `inputValue` argument.
    resolveInput: async ({ resolvedData, fieldKey }) => {
      const incoming = resolvedData[fieldKey]
      if (typeof incoming === 'string' && incoming.length > 0) {
        return await bcrypt.hash(incoming, 10)
      }
      return incoming
    },
  },
})
```

##### `resolveOutput`

Transform field value after database read.

**When called:** During `query` operations

**Use cases:** Wrap sensitive data, format values, compute derived values

**Example:**

```typescript
password: password({
  hooks: {
    resolveOutput: ({ value }) => {
      return new HashedPassword(value) // Wrap to prevent accidental exposure
    },
  },
})
```

##### `beforeOperation`

Side effects before database operation. Does NOT modify data.

**When called:** Before `create`, `update`, or `delete` operations

**Example:**

```typescript
profileImage: text({
  hooks: {
    // No `resolvedValue` argument: read the field out of `resolvedData`, which
    // the `delete` member of the union does not carry — hence the early return.
    beforeOperation: async (args) => {
      if (args.operation === 'delete') return
      console.log(`About to ${args.operation} profile image:`, args.resolvedData[args.fieldKey])
    },
  },
})
```

##### `afterOperation`

Side effects after database operation. Does NOT modify data.

**When called:** After `create`, `update`, `delete`, or `query` operations

**Parameters:**

- `operation` - The operation that was performed
- `value` - The field value after the operation
- `item` - The item after the operation (`create` and `update` only)
- `originalItem` - The item before the operation (`update` and `delete` only)
- `resolvedData` - The resolved write payload (`create` and `update` only)
- `fieldKey` - The name of the field
- `listKey` - The name of the list
- `context` - Access context with session and database access

There is **no `value` argument** on a field `afterOperation` — `value` belongs
to `resolveOutput`. Read the field off `item` or `originalItem` instead, after
narrowing on `operation`, since those two sit on different branches of the
union:

**Example:**

```typescript
thumbnail: text({
  hooks: {
    afterOperation: async (args) => {
      if (args.operation === 'delete') {
        await deleteFromCDN(args.originalItem.thumbnail) // Cleanup on delete
        return
      }

      const newValue = args.item.thumbnail

      // For updates, check if the value changed
      if (args.operation === 'update') {
        const oldValue = args.originalItem.thumbnail
        if (oldValue !== newValue) {
          console.log(`Thumbnail changed from ${oldValue} to ${newValue}`)
          // Clean up old thumbnail
          if (oldValue) await deleteFromCDN(oldValue)
        }
      }
    },
  },
})
```

---

### `UIConfig`

Admin UI customization options.

```typescript
ui: {
  basePath?: string,
  theme?: ThemeConfig,
}
```

#### Properties

##### `basePath`

Base URL path for admin UI routes.

**Type:** `string`
**Default:** `"/admin"`

##### `theme`

Theme customization options.

**Type:** [`ThemeConfig`](#themeconfig)

---

### `ThemeConfig`

Theme customization for the admin UI. Compiles to CSS custom property overrides
written onto the same tokens the UI package stylesheet declares, so the config
layer and the stylesheet can never drift (ADR-0015).

```typescript
theme: {
  preset?: 'modern' | 'classic' | 'neon',
  colors?: ThemeColors,       // light-mode overrides
  darkColors?: ThemeColors,   // dark-mode overrides
  fonts?: { sans?: string, mono?: string, heading?: string },
  radius?: number,            // rem; derived sm/md/lg sizes computed from it
  shadows?: { sm?: string, md?: string, lg?: string },
}
```

#### Properties

##### `preset`

Predefined theme preset, used as a starting point for token overrides.

**Type:** `'modern' | 'classic' | 'neon'`
**Default:** `'modern'`

##### `colors` / `darkColors`

Custom color overrides for light and dark mode respectively.

**Type:** [`ThemeColors`](#themecolors)

##### `fonts`

Font family tokens (`--font-sans`, `--font-mono`, `--font-heading`). Designed to
compose with `next/font`: set a value to the font's CSS variable. `heading`
defaults to `sans`.

**Type:** `{ sans?: string; mono?: string; heading?: string }`

##### `radius`

Base border radius in rem units. Derived `sm`/`md`/`lg` radii are computed from it.

**Type:** `number`
**Default:** `0.625`

##### `shadows`

Elevation shadow tokens (`--shadow-sm`, `--shadow-md`, `--shadow-lg`). Set them
to `'none'` for a fully flat theme.

**Type:** `{ sm?: string; md?: string; lg?: string }`

---

### `ThemeColors`

Custom theme color values. Each value is passed through **verbatim** to a CSS
custom property, so any valid CSS color string works — `oklch(…)`, `#hex`,
`rgb(…)`, or a wrapped `hsl(…)`.

> **Clean break (ADR-0015):** bare HSL triplets (`"220 20% 97%"`, the old
> shadcn format) are no longer accepted. Passing one triggers a dev-mode warning
> that suggests wrapping it in `hsl()`. Wrap old values — `"220 20% 97%"` →
> `"hsl(220 20% 97%)"` — or move to any other CSS color format.

```typescript
theme: {
  colors: {
    primary: '#16a34a', // hex
    primaryForeground: 'oklch(1 0 0)', // oklch
    background: 'hsl(220 20% 97%)', // wrapped hsl
  }
}
```

#### Available Colors

- `background` / `foreground` - Main surface and text
- `card` / `cardForeground` - Card surface and text
- `popover` / `popoverForeground` - Popover surface and text
- `primary` / `primaryForeground` - Primary action color and text
- `secondary` / `secondaryForeground` - Secondary action color and text
- `muted` / `mutedForeground` - Muted background and text
- `accent` / `accentForeground` - Accent color and text
- `destructive` / `destructiveForeground` - Destructive action color and text
- `success` / `successForeground` - Success status color and text
- `warning` / `warningForeground` - Warning status color and text
- `border` - Border color
- `input` - Input border color
- `ring` - Focus ring color
- `gradientFrom` / `gradientTo` - Signature gradient pair

---

### `McpConfig`

Model Context Protocol server configuration for AI assistant integration.

```typescript
mcp: {
  enabled?: boolean,
  basePath?: string,
  instructions?: string,
  defaultTools?: McpDefaultToolsConfig,
  scopes?: McpScopesConfig,
}
```

#### Properties

##### `enabled`

Enable MCP server globally.

**Type:** `boolean`
**Default:** `false`

##### `basePath`

Base path for MCP API routes.

**Type:** `string`
**Default:** `"/api/mcp"`

##### `instructions`

Guidance for a connecting agent on how to use the server as a whole. Returned as `instructions` in the `initialize` result, which MCP clients pass to the model when the server connects. An empty string is treated as unset.

**Type:** `string`
**Default:** none (the `initialize` result carries no `instructions` key)

##### `defaultTools`

App-wide default for the generated query tool, overridable per list. It takes `read` only: write tools are enabled per list with [`tools`](#mcptoolsconfig), and a write key here is refused.

**Type:** [`McpDefaultToolsConfig`](#mcpdefaulttoolsconfig)

The MCP handler authenticates through the session provider passed to `createMcpHandlers`. With Better Auth, the OAuth scopes and the protected resource are set once, on the `mcp()` plugin in `authPlugin`'s `betterAuthPlugins` and on `createBetterAuthMcpAdapter`. See the [MCP Setup Guide](/docs/how-to/mcp).

---

### `ListMcpConfig`

List-level MCP configuration to control tool generation.

```typescript
mcp: {
  enabled?: boolean,
  tools?: McpToolsConfig,
  customTools?: McpCustomTool[],
}
```

#### Properties

##### `enabled`

Enable MCP tools for this list.

**Type:** `boolean`
**Default:** `true`

##### `tools`

Which generated CRUD tools this list exposes. Create, update and delete are off unless enabled here.

**Type:** [`McpToolsConfig`](#mcptoolsconfig)

##### `customTools`

Custom MCP tools specific to this list.

**Type:** [`McpCustomTool[]`](#mcpcustomtool)

---

### `McpToolsConfig`

Which generated CRUD tools a list exposes. The query tool follows `mcp.defaultTools.read` unless the list sets `read` itself. The create, update and delete tools are off unless the list enables each one: enabling MCP never exposes a write on its own.

```typescript
tools: {
  read?: boolean,    // Default: mcp.defaultTools.read, else true
  create?: boolean,  // Default: false
  update?: boolean,  // Default: false
  delete?: boolean,  // Default: false
}
```

A write tool that is off is neither listed nor callable. One that is on still runs the list's access control, hooks and scopes.

**Example:**

```typescript
Post: list({
  mcp: {
    tools: {
      create: true,
      update: true,
      // delete stays off
    },
  },
})
```

### `McpDefaultToolsConfig`

The app-wide default for the query tool.

```typescript
defaultTools: {
  read?: boolean,    // Default: true
}
```

There is no app-wide write default. A config setting `create`, `update` or `delete` under `mcp.defaultTools`, even to `false`, is refused by `config()` and by `createMcpHandlers` with an error naming the per-list key, `lists.<List>.mcp.tools.<operation>`.

---

### `McpCustomTool`

Custom MCP tool definition for specialized operations.

```typescript
type McpCustomTool = {
  name: string
  description: string
  // Zod schema (validated on tools/call, converted to JSON Schema for
  // tools/list) or a plain JSON Schema object
  inputSchema: ZodSchema | Record<string, unknown>
  handler: (args) => Promise<unknown>
}
```

**Example:**

```typescript
import { z } from 'zod'

customTools: [
  {
    name: 'publish-post',
    description: 'Publish a draft post and notify subscribers',
    inputSchema: z.object({
      postId: z.string(),
      notifySubscribers: z.boolean().optional(),
    }),
    handler: async ({ input, context }) => {
      const post = await context.db.Post.update({
        where: { id: input.postId },
        data: { status: 'published', publishedAt: new Date() },
      })

      if (!post) {
        return { error: 'Post not found, or not publishable by this session' }
      }

      if (input.notifySubscribers) {
        await notifySubscribers(post)
      }

      return post
    },
  },
]
```

---

### `StorageConfig`

File/image upload storage provider configuration.

```typescript
storage: Record<string, StorageProviderConfig>
```

Maps provider names to their configurations.

**Example:**

```typescript
import { localStorage } from '@opensaas/stack-storage'
import { s3Storage } from '@opensaas/stack-storage-s3'

storage: {
  avatars: s3Storage({
    bucket: 'my-avatars',
    region: 'us-east-1',
  }),
  documents: localStorage({
    uploadDir: './uploads',
    serveUrl: '/api/files',
  }),
}
```

---

## Plugin System

### `Plugin`

Plugin definition for extending stack functionality.

```typescript
type Plugin = {
  name: string
  version?: string
  dependencies?: string[]
  init: (context: PluginContext) => void | Promise<void>
  beforeGenerate?: (config: OpenSaasConfig) => OpenSaasConfig | Promise<OpenSaasConfig>
  afterGenerate?: (files: GeneratedFiles) => GeneratedFiles | Promise<GeneratedFiles>
  runtime?: (context: AccessContext) => unknown
}
```

#### Properties

##### `name` (required)

Unique plugin identifier.

**Type:** `string`

##### `version`

Semantic version string.

**Type:** `string`

##### `dependencies`

Array of plugin names this plugin depends on.

**Type:** `string[]`

**Example:**

```typescript
dependencies: ['auth'] // This plugin requires auth plugin to run first
```

##### `init` (required)

Main initialization hook. Called during config processing.

**Type:** `(context: PluginContext) => void | Promise<void>`

**Example:**

```typescript
init: async (context) => {
  // Add new list
  context.addList(
    'MyList',
    list({
      fields: { name: text() },
    }),
  )

  // Extend existing list
  context.extendList('User', {
    fields: { myField: text() },
  })

  // Store plugin data
  context.setPluginData('my-plugin', { apiKey: '...' })
}
```

##### `beforeGenerate`

Hook called before the Contract module is generated. Allows config transformation.

**Type:** `(config: OpenSaasConfig) => OpenSaasConfig | Promise<OpenSaasConfig>`

##### `afterGenerate`

Hook called after file generation. Allows post-processing generated files.

**Type:** `(files: GeneratedFiles) => GeneratedFiles | Promise<GeneratedFiles>`

##### `runtime`

Provides runtime services attached to context.

**Type:** `(context: AccessContext) => unknown`

**Example:**

```typescript
runtime: (context) => ({
  sendEmail: async (to, subject, body) => {
    // Email service implementation
  },
})

// Access in your app:
// context.plugins.myPlugin.sendEmail(...)
```

---

### `PluginContext`

Context provided to plugins during initialization.

```typescript
type PluginContext = {
  readonly config: OpenSaasConfig
  addList: (name: string, listConfig: ListConfig) => void
  extendList: (name: string, extension: object) => void
  registerFieldType?: (type: string, builder: Function) => void
  registerMcpTool?: (tool: McpCustomTool) => void
  setPluginData: <T>(pluginName: string, data: T) => void
}
```

#### Methods

##### `addList()`

Add a new list to the config. Throws if list already exists.

**Signature:**

```typescript
addList(name: string, listConfig: ListConfig): void
```

##### `extendList()`

Extend an existing list with additional fields, hooks or MCP settings. Fields replace per key (a field another plugin introduced cannot be redeclared), hooks chain, and `access.operation` is refused. `mcp` merges per key: a plugin sets `enabled`, `tools.*` and `scopes.*` keys the list leaves unset, changing a key the list already sets throws, and `customTools` is appended, refusing a name the list already uses (ADR-0103).

**Signature:**

```typescript
extendList(name: string, extension: {
  fields?: Record<string, FieldConfig>,
  hooks?: Hooks,
  access?: { operation?: OperationAccess },
  mcp?: ListMcpConfig,
}): void
```

##### `registerFieldType()`

Register a custom field type globally.

**Signature:**

```typescript
registerFieldType(type: string, builder: (options?: unknown) => BaseFieldConfig): void
```

##### `registerMcpTool()`

Register a custom MCP tool globally.

**Signature:**

```typescript
registerMcpTool(tool: McpCustomTool): void
```

##### `setPluginData()`

Store plugin-specific data for runtime access.

**Signature:**

```typescript
setPluginData<T>(pluginName: string, data: T): void
```

**Access at runtime:**

```typescript
const pluginData = config._pluginData[pluginName]
```

---

## Runtime Context

### `AccessContext`

Context object passed to access control functions, hooks, and custom tools.

```typescript
type AccessContext = {
  session: Session | null
  ormHandle: OrmClient
  db: AccessControlledDB
  storage: StorageUtils
  plugins: Record<string, unknown>
  _isSudo: boolean
}
```

{% callout type="warning" %}
`AccessContext` has **no `unsafe` member**. The application's deliberate bypass — [the Unsafe surface](/docs/reference/context-api#the-unsafe-surface) — lives on the request context, not here, so a hook or a plugin cannot reach it by accident.
{% /callout %}

#### Properties

##### `session`

Current user session (user-defined structure).

**Type:** `Session | null`

##### `ormHandle`

The engine's own ORM handle: the client `db`'s terminals, the Write Pipeline and the access filter run their queries through.

**Type:** `OrmClient`

It is engine plumbing, not an application seam. The engine applies the Access Filter, Field Visibility and hooks _around_ it — the handle itself enforces none of them. It is rebound wherever `db` is rebound, so the two are always in the same transaction state.

##### `db`

Access-controlled database interface (enforces access rules). Keyed by list key: `context.db.Post`.

**Type:** `AccessControlledDB`

##### `storage`

File/image upload utilities.

**Type:** [`StorageUtils`](#storageutils)

##### `plugins`

Plugin-provided runtime services.

**Type:** `Record<string, unknown>`

##### `_isSudo`

Internal flag for sudo mode (bypasses all access control).

**Type:** `boolean`

---

### `StorageUtils`

Storage utilities for file/image uploads.

```typescript
type StorageUtils = {
  uploadFile: (providerName, file, buffer, options?) => Promise<FileMetadata>
  uploadImage: (providerName, file, buffer, options?) => Promise<ImageMetadata>
  deleteFile: (providerName, filename) => Promise<void>
  deleteImage: (metadata) => Promise<void>
}
```

---

## Next Steps

- **[Field Types](/docs/concepts/field-types)** - Detailed field type reference
- **[Access Control](/docs/concepts/access-control)** - Access control patterns
- **[Hooks](/docs/concepts/hooks)** - Hook execution and examples
- **[Plugins](/docs/how-to/write-a-plugin)** - Creating custom plugins
