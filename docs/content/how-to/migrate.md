# Migration Guide

This guide covers how to migrate your existing Prisma, Next.js, or KeystoneJS projects to Stack using AI-powered tools.

{% callout type="info" %}
Migrating specifically from KeystoneJS? Start with the canonical [Migrating from KeystoneJS](/docs/how-to/migrate-from-keystone) guide, then return here for the full step-by-step walkthrough. For the `context.graphql.run` replacement, see [Queries & projections](/docs/concepts/queries).
{% /callout %}

## Introduction

Stack provides an intelligent migration system that helps you transition existing projects with minimal manual work. The migration assistant:

- **Analyzes** your current schema and project structure
- **Guides** you through an interactive wizard
- **Generates** a working `opensaas.config.ts`
- **Integrates** with Claude Code for AI assistance
- **Validates** the generated configuration

The entire migration process typically takes 10-15 minutes with AI assistance, or 30-60 minutes manually.

## Quick Start (AI-Assisted Migration)

The fastest way to migrate is with AI assistance through Claude Code:

```bash
# Navigate to your project
cd my-existing-project

# Run the migration command with AI support
npx @opensaas/stack-cli migrate --with-ai
```

This command will:

1. Detect your project type (Prisma, KeystoneJS, or Next.js)
2. Analyze your schema and count models
3. Set up Claude Code integration with migration tools
4. Provide instructions for next steps

### What You'll See

```
🚀 Stack Migration

✔ Detected: prisma, nextjs
✔ Found 8 models
   ├─ User (6 fields)
   ├─ Post (10 fields)
   ├─ Comment (5 fields)
   ├─ Tag (3 fields)
   ├─ Category (4 fields)
   ├─ Media (7 fields)
   ├─ Setting (4 fields)
   └─ Session (5 fields)
✔ Claude Code ready
   ├─ Created .claude directory
   ├─ Added opensaas-stack-marketplace
   ├─ Enabled opensaas-migration plugin (with MCP server)
   └─ Wrote .claude/settings.json and .claude/opensaas-project.json

✅ Analysis complete!

🤖 Next Steps:

   1. Open this project in Claude Code
   2. Ask: "Help me migrate to Stack"
   3. Follow the interactive wizard

📚 Documentation: https://stack.opensaas.au/docs/how-to/migrate-from-keystone
```

### Using Claude Code

After running the migration command, open your project in Claude Code:

1. **Start the conversation:**

   ```
   Help me migrate to Stack
   ```

2. **Answer the wizard questions:**
   - Whether to preserve your existing database
   - Authentication requirements
   - Access control patterns
   - Admin UI preferences

3. **Review and apply:**
   - Claude will generate `opensaas.config.ts`
   - Install suggested dependencies
   - Run the generator
   - Validate the migration

## Manual Migration

If you prefer manual migration or don't use Claude Code:

### 1. Analyze Your Project

```bash
npx @opensaas/stack-cli migrate
```

This gives you a summary of your project without setting up AI tools.

### 2. Install Dependencies

```bash
pnpm add @opensaas/stack-core @opensaas/stack-cli
pnpm add -D "prisma@^8.0.1" typescript tsx
```

Add authentication if needed:

```bash
pnpm add @opensaas/stack-auth better-auth
```

{% callout type="info" %}
**Already running better-auth?** If your project has live better-auth tables
(typically `AuthUser`/`AuthSession`/`AuthAccount`/`AuthVerification` in a separate
`auth` schema, with an app `User` that is a distinct model), don't recreate them.
Adopt the existing tables with the `adoptBetterAuthTables()` recipe so the
generated Auth lists diff clean against your live database — no destructive auth
migration — and keep your domain `User` separate from the auth identity. See
[Adopting an Existing better-auth Installation](/docs/how-to/authentication#adopting-an-existing-better-auth-installation).
{% /callout %}

### 3. Create Configuration

Create `opensaas.config.ts` in your project root. Use your existing Prisma schema as reference.

#### Example: Basic Migration

If you have this Prisma schema:

```prisma
model Post {
  id        String   @id @default(cuid())
  title     String
  content   String
  published Boolean  @default(false)
  authorId  String
  author    User     @relation(fields: [authorId], references: [id])
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}

model User {
  id    String @id @default(cuid())
  email String @unique
  name  String?
  posts Post[]
}
```

Convert it to OpenSaaS config. Post's `query` rule returns a **filter** rather than a boolean, which scopes the read: an anonymous visitor sees published posts, a signed-in author additionally sees their own drafts. Note the guard is on `session?.userId`, not on `session` — a filter value of `undefined` is refused as a validation error rather than quietly dropped, so a rule must never build one.

```typescript
// opensaas.config.ts
import { config, list } from '@opensaas/stack-core'
import { text, checkbox, relationship } from '@opensaas/stack-core/fields'

export default config({
  db: { provider: 'postgresql' },
  lists: {
    User: list({
      fields: {
        email: text({ validation: { isRequired: true } }),
        name: text(),
        posts: relationship({ ref: 'Post.author', many: true }),
      },
      access: {
        operation: {
          query: () => true,
          create: ({ session }) => !!session,
          update: ({ session, item }) => session?.userId === item?.id,
          delete: ({ session, item }) => session?.userId === item?.id,
        },
      },
    }),
    Post: list({
      fields: {
        title: text({ validation: { isRequired: true } }),
        content: text({ validation: { isRequired: true } }),
        published: checkbox({ defaultValue: false }),
        author: relationship({ ref: 'User.posts' }),
      },
      access: {
        operation: {
          query: ({ session }) =>
            session?.userId
              ? { OR: [{ published: { equals: true } }, { authorId: { equals: session.userId } }] }
              : { published: { equals: true } },
          create: ({ session }) => !!session,
          update: ({ session, item }) => session?.userId === item?.authorId,
          delete: ({ session, item }) => session?.userId === item?.authorId,
        },
      },
    }),
  },
})
```

The `db` block carries no connection string and no client constructor. The connection is resolved from the environment at runtime — `DIRECT_DATABASE_URL`, then `DATABASE_URL`, then the local Dev database — so pointing the new config at your existing database is a matter of setting `DATABASE_URL`, not of editing the config. Postgres is the only provider. See [Config API](/docs/reference/config-api) for the rest of the `db` keys.

### 4. Generate and reconcile

`opensaas dev` is the whole local loop: it starts a Dev database, runs `generate`, reconciles the schema, and spawns your app. Point `DATABASE_URL` at your existing database first if you are migrating live data — with the variable set, no Dev database is started and the loop reconciles against yours.

```bash
pnpm opensaas dev
```

Editing `opensaas.config.ts` while the loop is running regenerates and reconciles again. A **non-destructive** change applies on its own. A **destructive** one — a dropped column, a narrowed type — stops: the loop leaves both the generated bundle and the database at the previous schema, and prints the plan. The app has already loaded the edited config, so it answers with an error naming your options until you undo the edit or apply the plan from a second terminal:

```bash
pnpm db:update --plan <id>
```

A renamed field plans as a drop and an add, which would lose its data. The loop prints the command that renames it instead:

```bash
pnpm db:update --plan <id> --rename Product.stock:Product.quantity
```

The plan id is the one the loop printed with the plan; if the plan has changed since, the loop prints the new plan and id instead of applying.

#### `pnpm db:update` needs the loop

`pnpm db:update` opens no connection of its own — it hands the request to the running `opensaas dev` loop, which owns the Dev database's data directory and the staged generation. With no loop listening it exits non-zero with a message saying so, rather than reaching the database a second way. And because a client cached inside the running app would go on querying a column that no longer exists, **a destructive mid-session change restarts the app** once the update is applied. Expect the app process to come back, and expect in-flight local state to be lost with it.

Production is a different command: deploys run `prisma db migrate` from the committed `migrations/` directory. There is no `opensaas db migrate` — `opensaas db` carries `update` and `plan` (which writes a production migration package; see [Deploy](/docs/how-to/deploy)), and `opensaas migrate` is the project-analysis assistant this page is about, not a schema command.

#### Adding a required column to a populated table

Prisma's planner classes a new required column as additive, so it applies without a prompt and fills every existing row with a placeholder (`''`, `0`, `{}` or the epoch). Turning on `db.timestamps` on a populated table sets every existing `updatedAt` to `1970-01-01`. The plan output does not name the backfilled column, so the loop cannot warn you.

Give the column a real default:

```typescript
import { integer } from '@opensaas/stack-core/fields'

const rank = integer({ defaultValue: 100, db: { isNullable: false } })
```

`updatedAt` from `db.timestamps` takes neither option, so after turning timestamps on, repair the epoch rows yourself (`UPDATE "Post" SET "updatedAt" = "createdAt" WHERE "updatedAt" < '1971-01-01'`) or reset the Dev database.

Otherwise backfill in two steps: ship the column as nullable, fill it with your own data, then tighten it to `db: { isNullable: false }` in a second change.

#### Removing an extension pack

Dropping a pack from `db.extensions` (or a plugin that declares one, such as `ragPlugin`) is not a plain config edit. `opensaas generate` refuses and names the orphaned contract-space directory, because `migrations/<pack>/` is still on disk. Deleting that directory is not enough on a database that has already applied the pack: Prisma keeps an orphan row for it in `prisma.signatures`, a later apply fails with `MIGRATION.CONTRACT_SPACE_VIOLATION`, and `opensaas dev` reports that the app was not started. The stack never edits `prisma.signatures`; it is Prisma's own state.

**Local Dev database.** It is disposable, so reset it:

1. Remove the pack's fields (for example `embedding()`) and the pack from `db.extensions` or the plugin list.
2. Delete `migrations/<pack>/`, as the generate error says.
3. Delete `.opensaas/dev-db/`. The Dev database is only reachable while the loop runs, so do this with `opensaas dev` stopped.
4. Run `pnpm dev`. The database is recreated from the contract, so local rows are lost. Reseed them.

If you need to keep local rows, re-declare the pack, export what you need, then follow the steps above.

**Production.** Remove the pack's columns first, in their own deploy. Then remove the pack and its `migrations/<pack>/` directory. The orphan signature is the pack's row in `prisma.signatures`; the stack will not remove it. Whether Prisma has a command for this is unverified, so confirm with Prisma's documentation or have a DBA remove the row. Take a backup first. This sequence has not been exercised against real Postgres with pgvector, so rehearse it on a copy of the database.

#### Adopting an existing many-to-many table

Prisma's implicit many-to-many tables (`_Lesson_teachers(A, B)`) have no `id`. Declare a junction list mapped onto the table:

```typescript
import { config, list } from '@opensaas/stack-core'
import { relationship, text } from '@opensaas/stack-core/fields'

export default config({
  db: { provider: 'postgresql' },
  lists: {
    Lesson: list({
      fields: {
        title: text(),
        teachers: relationship({ ref: 'LessonTeacher.lesson', many: true }),
      },
    }),
    Teacher: list({
      fields: {
        name: text(),
        lessons: relationship({ ref: 'LessonTeacher.teacher', many: true }),
      },
    }),
    LessonTeacher: list({
      fields: {
        lesson: relationship({
          ref: 'Lesson.teachers',
          db: { foreignKey: { map: 'A' }, isNullable: false },
        }),
        teacher: relationship({
          ref: 'Teacher.lessons',
          db: { foreignKey: { map: 'B' }, isNullable: false },
        }),
      },
      db: {
        map: '_Lesson_teachers',
        indexes: [{ fields: ['lesson', 'teacher'], unique: true }, { fields: ['teacher'] }],
      },
    }),
  },
})
```

`isNullable: false` keeps `A` and `B` `NOT NULL`. Then, before reconciling, add and backfill the surrogate `id` on every existing table that lacks one:

```bash
opensaas migrate junction-ids            # print the SQL
opensaas migrate junction-ids --out junction-ids.sql
opensaas migrate junction-ids --apply    # run it in one transaction
```

It backfills `uuid7`, `cuid2`/`cuid` and `int autoincrement` ids with database expressions, sets the column `NOT NULL` and makes it the primary key. No rows are lost, and a table that already has an `id` is left alone. Composite primary keys stay refused (ADR-0048).

An app still on Prisma 7 inserts only `A` and `B`, which the new `NOT NULL` id refuses. If both releases share the database for a while, or you want to be able to roll back, set `idDatabaseDefault: true` in the junction list's `db`. The command then gives the id a database default as well, and the contract declares it:

<!-- doc-check: whole="the `db:` property of the junction list above, on its own" -->

```typescript
db: {
  map: '_Lesson_teachers',
  idDatabaseDefault: true,
  indexes: [{ fields: ['lesson', 'teacher'], unique: true }, { fields: ['teacher'] }],
}
```

### 5. Update Application Code

Replace direct Prisma calls with context. A read is composed on `context.db.<List>` — the list's own PascalCase key, not a camelCase one — and ends in a terminal that resolves access:

**Before:**

<!-- doc-check: excuses="TS2307 './lib/prisma'" reason="the reader's own pre-migration file" -->

```typescript
import { prisma } from './lib/prisma'

const posts = await prisma.post.findMany({
  where: { published: true },
})
```

**After:**

<!-- doc-check: excuses="session, TS2339 'Post'" reason="`session` is a bare name the prose supplies, and `Post` is not one of the three lists the prelude models" -->

```typescript
import { getContext } from '@/.opensaas/context'

const context = await getContext({ userId: session.userId })
const posts = await context.db.Post.where({ published: { equals: true } }).all()
```

There is no `findMany`, `findUnique`, `findFirst` or `count()`. The terminals are `all()`, `first()`, `aggregate()` and `nearest()`; `where` and `orderBy` accumulate across calls, while `select`, `limit`, `offset` and `cursor` replace. A denied read is silent — `all()` gives `[]`, `first()` gives `null`, `aggregate()` zeroes every key — so every `first()` result is a null check.

## Supported Project Types

### Prisma Projects

**Detection:** Looks for `prisma/schema.prisma`

**What's Migrated:**

- All models → Lists
- Fields → Field types
- Relations → Relationship fields
- Enums → Select fields
- Database provider → DB config

**Example:**

```bash
npx @opensaas/stack-cli migrate --type prisma
```

### KeystoneJS Projects

**Detection:** Looks for `keystone.config.ts` or `keystone.ts`

**What's Migrated:**

- Lists → Lists
- Field types → OpenSaaS field types
- Access control → Access control patterns
- Hooks → Hooks
- Authentication → Auth plugin
- `context.graphql.run` queries → composed `context.db` reads (see [Migrating context.graphql.run](#migrating-contextgraphqlrun) below)

**Example:**

```bash
npx @opensaas/stack-cli migrate --type keystone
```

### Next.js Projects

**Detection:** Looks for `next` in `package.json`

**What's Migrated:**

- Existing Prisma models (if present)
- API routes → Server actions (manual)
- Authentication patterns → Auth plugin

**Example:**

```bash
npx @opensaas/stack-cli migrate --type nextjs
```

## Migration Wizard Questions

When using AI assistance, the wizard asks these questions:

### 1. Database Configuration

**Question:** "Do you want to preserve your existing database?"

- **Yes** → Uses your existing `DATABASE_URL`, preserves data
- **No** → Leaves the variable unset, so `opensaas dev` starts a local Dev database

There is no provider question. Postgres is the only provider, so a migration from a MySQL or SQLite source is also a database port: move the data across first, then point `DATABASE_URL` at the Postgres instance.

### 2. Authentication

**Question:** "Do you need authentication?"

- **Yes** → Adds auth plugin, User/Session lists
- **No** → No auth, anonymous access patterns

**Question:** "Which auth providers?" (if yes above)

Options:

- Email/Password
- GitHub OAuth
- Google OAuth
- Discord OAuth
- Twitter OAuth

### 3. Access Control

**Question:** "What default access control pattern?"

Options:

- **Public read, authenticated write** - Most common for blogs, content sites

  <!-- doc-check: whole="a bare `access:` object-literal property, not a statement" -->

  ```typescript
  access: {
    operation: {
      query: () => true,
      create: ({ session }) => !!session,
      update: ({ session }) => !!session,
      delete: ({ session }) => !!session,
    }
  }
  ```

- **Private (owner-only)** - For user-specific data. `query` returns a filter, so users only ever see their own records; the guard is on `session?.userId` because a filter value of `undefined` is refused, not ignored.

  <!-- doc-check: whole="a bare `access:` object-literal property, not a statement" -->

  ```typescript
  access: {
    operation: {
      query: ({ session }) =>
        session?.userId ? { userId: { equals: session.userId } } : false,
      create: ({ session }) => !!session,
      update: ({ session, item }) => session?.userId === item?.userId,
      delete: ({ session, item }) => session?.userId === item?.userId,
    }
  }
  ```

- **Admin only** - For protected resources

  <!-- doc-check: whole="a bare `access:` object-literal property, not a statement" -->

  ```typescript
  access: {
    operation: {
      query: ({ session }) => session?.role === 'admin',
      create: ({ session }) => session?.role === 'admin',
      update: ({ session }) => session?.role === 'admin',
      delete: ({ session }) => session?.role === 'admin',
    }
  }
  ```

- **Public** - For truly public data
  <!-- doc-check: whole="a bare `access:` object-literal property, not a statement" -->
  ```typescript
  access: {
    operation: {
      query: () => true,
      create: () => true,
      update: () => true,
      delete: () => true,
    }
  }
  ```

### 4. Admin UI

**Question:** "Where should the admin UI be mounted?"

Common options:

- `/admin` (default)
- `/dashboard`
- `/manage`
- Custom path

## Field Type Mapping

The migration system automatically maps field types:

### Prisma → OpenSaaS

| Prisma Type | OpenSaaS Field   | Import                        |
| ----------- | ---------------- | ----------------------------- |
| `String`    | `text()`         | `@opensaas/stack-core/fields` |
| `Int`       | `integer()`      | `@opensaas/stack-core/fields` |
| `Boolean`   | `checkbox()`     | `@opensaas/stack-core/fields` |
| `DateTime`  | `timestamp()`    | `@opensaas/stack-core/fields` |
| `Enum`      | `select()`       | `@opensaas/stack-core/fields` |
| Relations   | `relationship()` | `@opensaas/stack-core/fields` |

### KeystoneJS → OpenSaaS

Keystone field builders map onto same-named OpenSaaS builders (`text()` → `text()`, `select()` → `select()`, and so on). For the **complete** mapping — including `float()` / `decimal()`, `image()` / `file()`, `document()`, and the `relationship()` `ref`-format differences — see the field-type table in the canonical [Migrating from KeystoneJS](/docs/how-to/migrate-from-keystone#2-field-type-mapping) guide.

## Claude Code Integration

### MCP Tools Available

The migration system provides these MCP tools to Claude:

#### Schema Analysis

- **`opensaas_introspect_prisma`** - Detailed Prisma schema analysis
- **`opensaas_introspect_keystone`** - KeystoneJS config analysis

#### Migration Wizard

- **`opensaas_start_migration`** - Begin interactive migration
- **`opensaas_answer_migration`** - Answer wizard questions

#### Documentation

- **`opensaas_search_migration_docs`** - Search migration docs

### Available Slash Commands

After running `migrate --with-ai`, you get these commands:

- **`/analyze-schema`** - Detailed schema breakdown
- **`/generate-config`** - Generate the config file
- **`/validate-migration`** - Validate configuration

### Migration Assistant Agent

The opensaas-migration plugin ships a specialized agent (`migration-assistant`) that:

- Understands your project context
- Guides you through the wizard
- Explains technical concepts simply
- Validates your choices
- Generates working code
- Provides next steps

## Common Migration Scenarios

### Blog with Authentication

**Original Prisma:**

```prisma
model User {
  id       String   @id @default(cuid())
  email    String   @unique
  password String
  name     String
  posts    Post[]
}

model Post {
  id        String   @id @default(cuid())
  title     String
  content   String
  published Boolean  @default(false)
  authorId  String
  author    User     @relation(fields: [authorId], references: [id])
}
```

**Generated Config:**

Post's `query` rule returns `true` for a signed-in visitor and a filter for an anonymous one, so anonymous visitors see published posts and nothing else:

```typescript
import { config, list } from '@opensaas/stack-core'
import { text, checkbox, relationship } from '@opensaas/stack-core/fields'
import { authPlugin } from '@opensaas/stack-auth'

export default config({
  plugins: [
    authPlugin({
      emailAndPassword: { enabled: true },
      sessionFields: ['userId', 'email', 'name'],
    }),
  ],
  db: { provider: 'postgresql' },
  lists: {
    Post: list({
      fields: {
        title: text({ validation: { isRequired: true } }),
        content: text({ validation: { isRequired: true } }),
        published: checkbox({ defaultValue: false }),
        author: relationship({ ref: 'User.posts' }),
      },
      access: {
        operation: {
          query: ({ session }) => (session ? true : { published: { equals: true } }),
          create: ({ session }) => !!session,
          update: ({ session, item }) => session?.userId === item?.authorId,
          delete: ({ session, item }) => session?.userId === item?.authorId,
        },
      },
    }),
  },
})
```

**Note:** User list is auto-generated by `authPlugin`.

### E-commerce Platform

**Key Considerations:**

- Product catalog (public read)
- Orders (owner-only access)
- Admin management (role-based)
- Inventory tracking

**Migration Steps:**

1. Identify public vs. private models
2. Set up role-based access (admin, customer)
3. Configure relationships (Order → Product)
4. Add hooks for inventory updates

**Access Control Pattern:** the product catalogue is publicly readable and admin-writable; `Order.query` returns `true` for an admin and an owner filter for everybody else. The filter names the relationship's foreign-key column, `customerId`, not the relationship field.

<!-- doc-check: whole="bare `Product:`/`Order:` object-literal properties — entries of a `lists:` object — not statements" -->

```typescript
Product: list({
  fields: {
    name: text({ validation: { isRequired: true } }),
    price: decimal(),
  },
  access: {
    operation: {
      query: () => true,
      create: ({ session }) => session?.role === 'admin',
      update: ({ session }) => session?.role === 'admin',
      delete: ({ session }) => session?.role === 'admin',
    },
  },
}),
Order: list({
  fields: {
    customer: relationship({ ref: 'User.orders' }),
  },
  access: {
    operation: {
      query: ({ session }) =>
        session?.role === 'admin'
          ? true
          : session?.userId
            ? { customerId: { equals: session.userId } }
            : false,
      create: ({ session }) => !!session,
      update: ({ session }) => session?.role === 'admin',
      delete: ({ session }) => session?.role === 'admin',
    },
  },
}),
```

### SaaS Application with Teams

**Key Considerations:**

- Multi-tenant data isolation
- Team-based access
- Role hierarchies (owner, admin, member)
- Shared resources

**Migration Steps:**

1. Add Team model if not present
2. Link resources to teams
3. Implement team-scoped access
4. Add role checks

**Access Control Pattern:** an access rule may run its own read on `context.db` to resolve membership. Both rules below return `false` rather than a filter when there is no membership — building `{ teamId: undefined }` would be refused as a validation error, and returning it would be a security bug in any case.

<!-- doc-check: whole="a bare `Project:` object-literal property — an entry of a `lists:` object — not a statement" -->

```typescript
Project: list({
  fields: {
    name: text(),
    team: relationship({ ref: 'Team.projects' }),
  },
  access: {
    operation: {
      query: async ({ session, context }) => {
        if (!session?.userId) return false
        const membership = await context.db.TeamMember.where({
          userId: { equals: session.userId },
        }).first()
        if (!membership) return false
        return { teamId: { equals: membership.teamId } }
      },
      create: ({ session }) => !!session,
      update: async ({ session, item, context }) => {
        if (!session?.userId) return false
        const membership = await context.db.TeamMember.where({
          userId: { equals: session.userId },
          teamId: { equals: item.teamId },
          role: { in: ['owner', 'admin'] },
        }).first()
        return !!membership
      },
    },
  },
}),
```

## Data Preservation

### Existing Database

To preserve your existing database:

1. **Keep the same DATABASE_URL:**

   ```env
   DATABASE_URL=postgresql://user:pass@localhost:5432/mydb
   ```

2. **Reconcile through the dev loop, and read the plan before consenting:**

   ```bash
   pnpm opensaas dev
   ```

   With `DATABASE_URL` set, no Dev database starts and the loop reconciles against yours. A destructive plan stops and prints itself rather than applying — that printout is your review step, and nothing is dropped until you run `pnpm db:update --plan <id>`.

3. **OpenSaaS generates schema compatible with existing data:**
   - Same table names (PascalCase models)
   - Same field names
   - Same relationships
   - Additional access control metadata (runtime only)

### Migration Safety

The migration system is **non-destructive**:

- ✅ Existing data is preserved
- ✅ Table structure remains the same
- ✅ Foreign keys maintained
- ✅ Indexes preserved
- ⚠️ No automatic backups (back up manually first!)

**Best Practice:**

```bash
# Backup before migration
pg_dump mydb > backup.sql

# Then migrate
npx @opensaas/stack-cli migrate --with-ai
```

## Troubleshooting

### Project Not Detected

**Error:**

```
No recognizable project found
```

**Solutions:**

- Ensure you're in the project root
- Check for `prisma/schema.prisma` (Prisma)
- Check for `keystone.config.ts` (Keystone)
- Check for `next` in package.json (Next.js)
- Use `--type` flag to force detection:
  ```bash
  npx @opensaas/stack-cli migrate --type prisma
  ```

### Schema Analysis Failed

**Error:**

```
Failed to analyze schema
```

**Solutions:**

- Verify Prisma schema syntax
- Ensure schema file is readable
- Check for TypeScript errors in Keystone config
- Run `npx prisma format` to fix formatting

### Claude Code Not Working

**Error:**

```
MCP server not responding
```

**Solutions:**

1. Check `.claude/settings.json` was created and enables the plugin:
   ```json
   {
     "extraKnownMarketplaces": {
       "opensaas-stack-marketplace": {
         "source": { "source": "github", "repo": "OpenSaasAU/stack" }
       }
     },
     "enabledPlugins": {
       "opensaas-migration@opensaas-stack-marketplace": true
     }
   }
   ```
2. Restart Claude Code
3. The MCP server (named `opensaas-stack`) is declared by the plugin's own manifest — no `mcpServers` entry is written to settings.json
4. Check for errors in Claude Code console

### Generated Config Errors

**Error:**

```
TypeScript errors in opensaas.config.ts
```

**Solutions:**

- Check imports are correct
- Verify field types are valid
- Ensure database config is complete
- Run `npx tsx opensaas.config.ts` to test
- Ask Claude to fix specific errors

### Database Connection Issues

**Error:**

```
Can't reach database server
```

**Solutions:**

- Check DATABASE_URL in `.env`
- Verify database is running
- Test connection with Prisma:
  ```bash
  npx prisma db schema
  ```
- Check firewall/network settings

## Next Steps After Migration

### 1. Verify Generated Files

```bash
# Should exist:
opensaas.config.ts          # Your config
.opensaas/context.ts        # Generated context factory
.opensaas/types.ts          # Generated types
.opensaas/lists.ts          # Generated list metadata
prisma/contract.ts          # Generated contract module (+ contract.json, contract.d.ts)
prisma.config.ts            # Prisma CLI config
```

### 2. Install Dependencies

```bash
pnpm install
```

### 3. Run the dev loop

```bash
pnpm opensaas dev
```

One command generates, reconciles the schema and starts the app. Mid-session config edits regenerate and reconcile again; a destructive one waits for `pnpm db:update --plan <id>`.

### 4. Update Application Code

Replace Prisma calls with context. `context.db` is keyed by the list's PascalCase name, and a read is composed rather than passed a single args object:

<!-- doc-check: whole="a before/after pair sharing one fence: both snippets bind `posts`, and `prisma`/`session` are bare names the prose supplies" -->

```typescript
// Before
const posts = await prisma.post.findMany()

// After
import { getContext } from '@/.opensaas/context'
const context = await getContext({ userId: session.userId })
const posts = await context.db.Post.all()
```

### 5. Add Admin UI

The admin surface takes the generated `getContext()` result and the generated `config`, plus a server action you own — there is no separate admin-context helper.

```tsx
// app/admin/[[...admin]]/page.tsx
import { AdminUI } from '@opensaas/stack-ui'
import type { ServerActionInput } from '@opensaas/stack-ui/server'
import { getContext, config } from '@/.opensaas/context'

async function serverAction(props: ServerActionInput) {
  'use server'
  const context = await getContext()
  return await context.serverAction(props)
}

interface AdminPageProps {
  params: Promise<{ admin?: string[] }>
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

export default async function AdminPage({ params, searchParams }: AdminPageProps) {
  const resolvedParams = await params
  return (
    <AdminUI
      context={await getContext()}
      config={await config}
      params={resolvedParams.admin}
      searchParams={await searchParams}
      basePath="/admin"
      serverAction={serverAction}
    />
  )
}
```

### 6. Test Access Control

A denied read is silent, so verify by comparing what two sessions see rather than by expecting a throw:

<!-- doc-check: excuses="getContext" reason="a bare name the prose supplies" -->

```typescript
const anonContext = await getContext()
const publicPosts = await anonContext.db.Post.all()

const authContext = await getContext({ userId: 'user-123' })
const myPosts = await authContext.db.Post.all()
```

The anonymous read should come back with published posts only; the authenticated one should additionally carry that user's drafts. A single record is checked the same way — `first()` answers `null` for both "no such row" and "not yours", which is deliberate: the two are indistinguishable to a caller.

### 7. Update API Routes

Convert to server actions:

<!-- doc-check: excuses="prisma, TS2307 '@/lib/auth', TS2339 'Post'" reason="`prisma` is a bare name the prose supplies, `@/lib/auth` is the reader's own file, and `Post` is not one of the three lists the prelude models" -->

```typescript
// Before (API route)
// app/api/posts/route.ts
export async function GET() {
  const posts = await prisma.post.findMany()
  return Response.json(posts)
}

// After (Server action)
// app/actions/posts.ts
;('use server')
import { getContext } from '@/.opensaas/context'
import { getSession } from '@/lib/auth'

export async function getPosts() {
  const session = await getSession()
  const context = session ? await getContext(session) : await getContext()
  return await context.db.Post.where({ published: { equals: true } }).all()
}
```

## Migrating context.graphql.run

If you're migrating from KeystoneJS, your project likely uses `context.graphql.run()` or `context.graphql.raw()` for type-safe database access. Stack has no GraphQL layer — a read is composed on `context.db.<List>` and narrowed with `.select()`, which the engine honours exactly. There is no fragment to declare and no codegen step: the generated types give each list's surface its own shape.

{% callout type="info" %}
The full set of `context.graphql.run` → `context.db.*` recipes — including the harder cases (relation-filter `where`-shape translation, Keystone's `connect` / `disconnect` / `set` nested writes, and gql.tada typed documents) — lives in the canonical [Migrating from KeystoneJS](/docs/how-to/migrate-from-keystone) guide and the [Queries & projections](/docs/concepts/queries) reference. This section is a short summary that points there rather than duplicating them.
{% /callout %}

### Quick reference

| Keystone                                             | Stack                                                                 |
| ---------------------------------------------------- | --------------------------------------------------------------------- |
| GraphQL fragment string                              | `.select('id', 'title')` on the read itself                           |
| `ResultOf<typeof query>` (codegen)                   | inferred from the generated list types — no codegen step              |
| `context.graphql.run({ query, variables })` — list   | `context.db.Post.where(...).select(...).all()`                        |
| `context.graphql.run({ query, variables })` — single | `context.db.Post.where({ id: { equals: id } }).select(...).first()`   |
| Nested relationship filtering                        | `.include('comments', (comments) => comments.where(...).select(...))` |

### Simple list query

<!-- doc-check: whole="a before/after Keystone pair sharing one fence, both binding `posts`, followed by a single-record example whose `return` sits outside a function" -->

```typescript
// Before (Keystone)
const { posts } = await context.graphql.run({
  query: `query { posts(where: { published: true }) { id title } }`,
})

// After (Stack)
const posts = await context.db.Post.where({ published: { equals: true } })
  .select('title')
  .all()

// Single record
const post = await context.db.Post.where({ id: { equals: postId } })
  .select('title')
  .first()
if (!post) return notFound()
```

`.select()` replaces any previous call rather than accumulating, and the result matches it exactly — the engine widens the query for what a computed field declared and strips the difference back out.

### Nested / related data

A relation is reached with `.include()`, whose refinement is a read of the related list — it takes its own `where`, `orderBy`, `limit`, `offset` and `.select()`:

<!-- doc-check: excuses="TS2339 'Post', TS7006 'author', TS7006 'comments'" reason="`Post` is not one of the three lists the prelude models, and the `.include()` callbacks are typed by the relation they are attached to" -->

```typescript
const posts = await context.db.Post.where({ published: { equals: true } })
  .orderBy({ publishedAt: 'desc' })
  .select('title', 'publishedAt')
  .include('author', (author) => author.select('name', 'email'))
  .include('comments', (comments) =>
    comments
      .where({ approved: { equals: true } })
      .orderBy({ createdAt: 'desc' })
      .limit(5)
      .select('body'),
  )
  .all()
```

Arity decides nullability, not the foreign key's: a to-one include lands as `Row | null` and a to-many as `Row[]`, so `post.author?.name` stays a null-check even where the column is `NOT NULL`. The full statement, including why, is at [Cost: every to-one read off an included row is a null-check](/docs/reference/context-api#cost-every-to-one-read-off-an-included-row-is-a-null-check).

Composability comes from the query value itself: it is immutable, so a partially composed read can be shared and narrowed at each call site.

<!-- doc-check: excuses="TS2339 'Post'" reason="`Post` is not one of the three lists the prelude models" -->

```typescript
const publishedPosts = context.db.Post.where({ published: { equals: true } })

const recent = await publishedPosts.orderBy({ publishedAt: 'desc' }).limit(10).all()
const titles = await publishedPosts.select('title').all()
```

Every operation runs through the secured terminals, so access control is enforced automatically and a denied read comes back as `[]` or `null` rather than throwing. For the dedicated reference see [Queries & projections](/docs/concepts/queries); for the complete Keystone-specific recipes, see the canonical [Migrating from KeystoneJS](/docs/how-to/migrate-from-keystone) guide.

## Upgrading from 0.43

0.44 moves the stack onto Prisma 8's contract-driven ORM. The config keeps its shape, but the generated output, the query surface and the database workflow all change. Work through these in order.

### 1. Update the config

- `db.provider` is `'postgresql'` and nothing else, and the connection URL is no longer a config key: the runtime reads `DATABASE_URL`, or the Dev database when it is unset.
- New lists get `uuid7` ids. To keep the ids an existing database already holds, set `db.idField` to match them: `'cuid'` for Prisma 7's `cuid()` text ids, `'int autoincrement'` for integers.
- `createdAt`/`updatedAt` are off by default. Set `db.timestamps: true` (on `db` or per list) to keep them, and `db.defaults.timestamp` to keep `timestamp(3)` columns instead of `timestamptz`.
- `createdAt` and `timestamp({ defaultValue: { kind: 'now' } })` default to `clock_timestamp()`, so rows created in one transaction keep increasing times, as Prisma 7's did. The adoption plan sets that default on each such column and changes no stored value.
- Many-to-many is no longer implicit. Declare a junction list with its own id and a unique pair index.
- A `select()` stored as a native enum must list its options in the enum's own order, and a required `text()` refuses `defaultValue: ''`. Relax the field's validation, or give it a real default.
- A relation named in an access rule's filter now also gets the related list's own rule. See [Access rules that reach through a relation](#access-rules-that-reach-through-a-relation).
- An array-form `needs` now reaches one hop. See [Chained `needs` from 0.43](#chained-needs-from-043).
- MCP write tools are off until a list turns them on in its own `mcp.tools`, and `mcp.defaultTools` takes `read` only.

Delete the keys 0.44 no longer has:

| Removed in 0.44                                           | Use instead                                                                                                                                      |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `db.prismaClientConstructor`                              | `db.client`, for pool options or your own `pg` client                                                                                            |
| `db.extendPrismaSchema`                                   | The field and list `db` options, `db.indexes`, `db.foreignKeys` and `db.extensions`                                                              |
| `db.joinTableNaming`                                      | A junction list with `db.map` set to the join table's name                                                                                       |
| `output.prismaSchema`                                     | `output.contractModule`                                                                                                                          |
| `session`                                                 | Nothing. It was never read                                                                                                                       |
| `mcp.auth`, `mcp.resource`                                | The `mcp()` plugin in `authPlugin({ betterAuthPlugins })`                                                                                        |
| `ragPlugin({ storage })`                                  | Nothing. An `embedding()` is a pgvector column                                                                                                   |
| `ragPlugin({ chunking })`, `ragPlugin({ buildTime })`     | [One row per chunk](/docs/how-to/rag-advanced#chunking-long-documents). `buildTime` never did anything                                           |
| `getPrismaType()`, `getTypeScriptType()` on custom fields | `getContractField()` and `outputType`. See [Creating third-party field packages](/docs/how-to/custom-fields#creating-third-party-field-packages) |

### 2. Update application code

| 0.43                                            | 0.44                                                                                                                   |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `context.db.post.findMany({ where })`           | `context.db.Post.where(where).all()`                                                                                   |
| `context.db.post.findUnique({ where: { id } })` | `context.db.Post.where({ id: { equals: id } }).first()`                                                                |
| `context.db.post.count({ where })`              | `context.db.Post.where(where).aggregate((a) => ({ count: a.count() }))`                                                |
| `context.db.post.update({ where, data })`       | `context.db.Post.update({ where: { id }, data })`                                                                      |
| Nested `create` / `set` / `disconnect`          | `connect` on the field that owns the foreign key, `null` to clear it, and separate writes inside `context.transaction` |
| `context.prisma`                                | `context.unsafe`                                                                                                       |
| `context.sudo()` in a hook or an access rule    | `elevate(context)` from `@opensaas/stack-core`                                                                         |
| `defineFragment`, `runQuery`, `runQueryOne`     | A function that returns a composed read, whose result type is inferred                                                 |
| `uniqueConstraintOf(error)`                     | `isUniqueConstraintViolation(error)`                                                                                   |
| `transaction(fn, { isolationLevel })`           | `.forUpdate()` on the parent row, taken first inside `context.transaction`                                             |
| `queryToState`, `stateToQuery`                  | `parseFilterQuery`, `serializeFilterQuery` from `@opensaas/stack-core/client-safe`                                     |

List properties use the config's PascalCase key. A write takes no `select` or `include`, so read the row back afterwards. See [Queries & projections](/docs/concepts/queries) and the [Context API](/docs/reference/context-api).

A page that renders `ItemCreateForm` or `ItemEditForm` itself now passes them values prepared on the server by `serializeFieldConfigs` and `serializeItemForForm`. See [ItemEditForm](/docs/reference/ui#itemeditform).

A custom MCP `getSession` now receives the `Request`, not its headers, and must return the `clientId` the credential was issued to.

These changes compile and still behave differently, so check them by hand:

- With `authPlugin`, `context.db` refuses to write `User.email`, `User.phoneNumber`, `User.username` and the credential fields. Use better-auth's own flows, or reopen one with `authPlugin({ fieldAccess })`.
- A password reset signs the user out everywhere else. Set `betterAuthOptions.emailAndPassword.revokeSessionsOnPasswordReset: false` in `authPlugin` to keep the old behaviour.
- `acceptedExtensions` is checked against the type a file is stored as, not its filename, and a `file()` with no accepted types stores executables as inert `.bin` files.
- An optional text field emptied in the admin reaches your hooks as `null`, not `''`.
- **Save** in the admin stays on the item. **Save and close** returns to the list.

### 3. Adopt the existing database

A database created under 0.43 carries Prisma 7's migration history, which Prisma 8 does not read. Baseline it instead:

1. Run `prisma contract infer` against the live database to get a contract of the database as it is.
2. In that contract, rename each to-one foreign-key member to `<field>Id`, mapped to its existing column (`@map("<field>")`). The storage hash does not change, and the planner can now match the members to your new contract.
3. Run `prisma contract emit`, then `prisma db sign` to write the marker.
4. Seed `migrations/` with `refs/db.json` and `snapshots/<hash>/` copied from the emitted contract.
5. Run `pnpm generate`, then `opensaas db plan` against the generated contract, and read the plan before you apply it.

`_prisma_migrations` can stay where it is.

These tools shrink the plan to the changes you meant:

- `db.foreignKeyNaming: 'prisma7'` keeps each foreign-key column named after its relationship field, so no column is renamed and the old release can keep running against the database.
- `opensaas migrate junction-ids` adds and backfills the surrogate id a junction list needs. See [Adopting an existing many-to-many table](#adopting-an-existing-many-to-many-table).
- `db.indexNaming: 'prisma7'` keeps Prisma 7's index, unique and foreign-key names.
- `opensaas migrate fk-renames` is the alternative to `foreignKeyNaming`: it renames each foreign-key column from `<field>` to `<field>Id` (print, `--out <file>` or `--apply`). The old release stops working the moment it runs.
- Per-list `db.foreignKeys` keeps composite foreign keys, and a `db.indexes` entry with `where` and `name` keeps a partial index.

### Access rules that reach through a relation

In 0.43 a rule's filter was handed to the database as written. In 0.44 a relation inside it also gets the related list's own `query` rule. Two things follow:

- **A rule can throw.** Two lists scoped through each other, or a junction list whose rule is "visible if the parent is" while the parent is scoped through the junction, raise `AccessFilterRecursionError`. This happens on the first read by a session whose rule returns a filter, so an admin sees nothing wrong.
- **A rule can get narrower.** `{ author: { some: { … } } }` now matches only authors the session may read, so rows can go missing without an error.

[Two lists scoped through each other](/docs/concepts/access-control#two-lists-scoped-through-each-other) shows the replacement. To find the rules that throw, call `refusedReads(context)` from `@opensaas/stack-core/testing` once per role. For the ones that got narrower, compare row counts per role before and after.

### Hooks that called `context.sudo()`

A hook's context has no `sudo()` or `withSession()` in 0.44. Replace `context.sudo()` with `elevate(context)`: it stays in the write's transaction, as the old call did. Do not use `(await getContext()).sudo()` there, which opens a second connection. See [Reading past the caller's access](/docs/concepts/hooks#reading-past-the-callers-access).

### Access rules generate now asks for

`pnpm generate` stops on a field that looks like it needed an access rule and has none: the relationship that says whose row it is, a session field users can change on their own row, and a field made from one with a `read` rule. Each message names the fix. If the field is open on purpose, `() => true` says so. See [What `opensaas generate` refuses](/docs/concepts/access-control#what-opensaas-generate-refuses).

### Chained `needs` from 0.43

In 0.43 an array-form `needs` also fetched what the related list's own computed fields needed. It now reaches one hop, so a hook reading past it finds nothing there. `pnpm generate` warns on each such field and prints its replacement.

```typescript
// 0.43: Post.label declares needs: ['author'], so Comment.label received post.author too
label: virtual({ type: 'string', needs: ['post'] /* … */ })

// Now: spell the chain out, with each column the hook reads off a spelled-out row
label: virtual({ type: 'string', needs: { post: { title: true, author: true } } /* … */ })
```

See [Reaching past one hop](/docs/reference/fields-api#reaching-past-one-hop).

## Best Practices

### Start Small

- Migrate one model at a time
- Test access control for each list
- Add complexity gradually

### Use Version Control

```bash
# Create migration branch
git checkout -b migrate-to-opensaas

# Commit frequently
git add opensaas.config.ts
git commit -m "Add initial OpenSaaS config"
```

### Test Thoroughly

- Test anonymous access
- Test authenticated access
- Test different roles
- Test edge cases (null values, empty lists)

### Name your access rules

A filter-returning rule inlined into `access.operation` is the hardest part of a migrated config to read six months later. Lift it into a named function instead — the name carries the policy, and the same rule can then be reused and unit-tested on its own:

```typescript
import { config, list } from '@opensaas/stack-core'
import type { Session } from '@opensaas/stack-core'
import { checkbox, relationship, text } from '@opensaas/stack-core/fields'

const publishedOrOwnDrafts = ({ session }: { session: Session | null }) =>
  session?.userId
    ? { OR: [{ published: { equals: true } }, { authorId: { equals: session.userId } }] }
    : { published: { equals: true } }

export default config({
  db: { provider: 'postgresql' },
  lists: {
    Post: list({
      fields: {
        title: text({ validation: { isRequired: true } }),
        published: checkbox({ defaultValue: false }),
        author: relationship({ ref: 'User.posts' }),
      },
      access: { operation: { query: publishedOrOwnDrafts } },
    }),
    User: list({
      fields: { posts: relationship({ ref: 'Post.author', many: true }) },
    }),
  },
})
```

### Plan for Rollback

Keep your old code:

```bash
# Tag before migration
git tag pre-opensaas-migration

# Easy rollback if needed
git reset --hard pre-opensaas-migration
```

## Getting Help

### Documentation

- [Stack Docs](https://stack.opensaas.au/)
- [Access Control Guide](https://stack.opensaas.au/docs/concepts/access-control)
- [Field Types Reference](https://stack.opensaas.au/docs/concepts/field-types)
- [Authentication Guide](https://stack.opensaas.au/docs/how-to/authentication)

### Community

- [GitHub Issues](https://github.com/OpenSaasAU/stack/issues)
- [GitHub Discussions](https://github.com/OpenSaasAU/stack/discussions)

### AI Assistance

Use Claude Code for help:

- "Explain this access control pattern"
- "How do I migrate this Prisma relation?"
- "What's the OpenSaaS equivalent of this Keystone field?"
- "Debug this configuration error"

## Advanced Topics

### Custom Field Types

If you have custom Prisma types, create custom fields:

```typescript
// lib/fields/slug.ts
import { z } from 'zod'
import type {
  BaseFieldConfig,
  ContractFieldDescriptor,
  FieldKeys,
  TypeInfo,
} from '@opensaas/stack-core/extend'

export type SlugField<
  TTypeInfo extends TypeInfo = TypeInfo,
  TKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
> = BaseFieldConfig<TTypeInfo, TKey> & {
  type: 'slug'
  from?: string
}

export function slug<
  TTypeInfo extends TypeInfo = TypeInfo,
  TKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
>(options?: Omit<SlugField<TTypeInfo, TKey>, 'type'>): SlugField<TTypeInfo, TKey> {
  return {
    type: 'slug',
    ...options,
    getContractField: (fieldName): ContractFieldDescriptor => ({
      kind: 'column',
      name: fieldName,
      type: { pack: 'pg', type: 'text' },
      nullable: false,
    }),
    getZodSchema: () => z.string(),
  }
}
```

### Complex Relationships

Implicit many-to-many is **refused**: a config with `many: true` on both sides of a relationship fails `opensaas generate` with an error naming both ends. A Prisma schema like this:

```prisma
model Post {
  tags Tag[]
}
model Tag {
  posts Post[]
}
```

becomes a junction you author yourself — a list with a to-one relationship to each side, its own surrogate id, and a unique `db.indexes` entry over the two fields so the pair cannot be inserted twice. Both outer lists then point at the junction with `many: true`:

<!-- doc-check: whole="bare `Post:`/`Tag:`/`PostTag:` object-literal properties — entries of a `lists:` object — not statements" -->

```typescript
Post: list({
  fields: {
    tags: relationship({ ref: 'PostTag.post', many: true }),
  },
}),
Tag: list({
  fields: {
    posts: relationship({ ref: 'PostTag.tag', many: true }),
  },
}),
PostTag: list({
  fields: {
    post: relationship({ ref: 'Post.tags' }),
    tag: relationship({ ref: 'Tag.posts' }),
  },
  db: {
    indexes: [{ fields: ['post', 'tag'], unique: true }],
  },
}),
```

The join table Prisma used to manage invisibly becomes a model you name, own and can add columns to — an `addedAt`, an ordering, a `role`. For an existing database this is also the point at which you choose the junction's physical table name with `db.map`, so the new model lands on the rows you already have.

### Migrating Hooks

KeystoneJS hooks map to OpenSaaS hooks:

<!-- doc-check: whole="a KeystoneJS/OpenSaaS `hooks:` pair sharing one fence, both bare object-literal properties" -->

```typescript
// KeystoneJS
hooks: {
  resolveInput: async ({ resolvedData }) => {
    if (resolvedData.status === 'published') {
      return { ...resolvedData, publishedAt: new Date() }
    }
    return resolvedData
  },
}

// OpenSaaS (same!)
hooks: {
  resolveInput: async ({ resolvedData }) => {
    if (resolvedData.status === 'published') {
      return { ...resolvedData, publishedAt: new Date() }
    }
    return resolvedData
  },
}
```

### Deployment Configuration

The config does not change between environments — the connection does. Set `DATABASE_URL` (and `DIRECT_DATABASE_URL` where a pooler sits in front, so schema commands reach a connection that can run DDL), and deploy by running `prisma db migrate` from the committed `migrations/` directory.

Two `db` keys matter beyond the provider on a real deployment: `extensions`, which declares the extension packs your column types come from, and `client`, which carries pool options and a `pg` factory for serverless Postgres.

```typescript
export default config({
  db: {
    provider: 'postgresql',
    extensions: [{ name: 'pgvector', from: '@prisma/orm-extension-pgvector' }],
  },
  lists: {/* ... */},
})
```

See [Config API](/docs/reference/config-api) for `db.client` and the rest.

## Summary

The Stack migration system provides:

✅ **Automated detection** of Prisma, KeystoneJS, Next.js projects
✅ **AI-guided wizard** through Claude Code integration
✅ **Schema introspection** and analysis
✅ **Config generation** with sensible defaults
✅ **Data preservation** - non-destructive migration
✅ **Access control patterns** for common scenarios
✅ **Validation tools** to verify migration
✅ **Documentation** and examples throughout

**Time to migrate:** 10-15 minutes with AI, 30-60 minutes manually

**Next:** [Authentication Guide](/docs/how-to/authentication) or [Access Control](/docs/concepts/access-control)
