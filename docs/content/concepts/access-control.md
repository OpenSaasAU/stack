# Access Control

The access-control engine is why Stack exists. Application code — yours or your AI agent's — never talks to the database directly; it talks to a secured context, and the engine applies your access rules to **every** query, create, update, and delete. Security stops being a property of each handler someone remembered to write and becomes a property of the framework: the secure path is the only path.

## Overview

Every operation goes through the context wrapper, and every context operation passes access control before anything is returned.

Reads are composed on `context.db.<List>`, keyed by the **PascalCase list name**
the config uses, and reach the database only through a terminal:

```typescript
const posts = await context.db.Post.where({ status: { equals: 'published' } }).all()
```

There is no unscoped sibling of that call to reach for by accident. The
deliberate bypass — `context.unsafe` — is a different name on a different
object, and every use of it is meant to say why.

Two defaults set the tone:

- **Deny by default.** A list with no access rules isn't open — it's inaccessible. Nothing ships readable by accident.
- **Silent failure.** A denied operation returns `null` (single record) or `[]` (many), indistinguishable from "not found" — so callers can't probe for records they aren't allowed to see.

## How It Works

Writes check operation-level access, filter writable fields, then persist. Reads are a **two-phase** pipeline:

1. **Access Filter** (pre-query): the engine evaluates operation-level `query` access and ANDs the resulting filter into the read's own `where` and into each `include` — rows and relations a session can't see never leave the database. This only runs for relations the caller actually asked for, one hop at a time: a read with no `include` fetches the row's own columns and computed fields only, matching the ORM's own semantics, and naming a relation fetches that relation's own columns and stops — reaching further means naming further. A relation nobody named never has its list's `query` access evaluated at all. See [Queries & projections](/docs/concepts/queries).
2. **Field Visibility** (post-query): on the returned rows, fields the session can't read are removed, `resolveOutput` hooks run, and virtual fields are computed.

In order:

1. **Define access rules** in your `opensaas.config.ts`
2. **Operations go through context**: `context.db.Post.update({ where, data })`
3. **Access control engine checks** operation-level access
4. **Access filters are ANDed** into the read's `where`
5. **Field-level access** controls which fields are readable/writable
6. **Operations return** `null` or `[]` on access denial (silent failures)

## Access Control Types

### Operation-Level Access

Controls whether a user can perform an operation at all:

Each slot takes a **function**, not a literal — `query: true` is a compile
error, `query: () => true` is the rule that always allows:

```typescript
Post: list({
  fields: { title: text() },
  access: {
    operation: {
      query: () => true,
      create: ({ session }) => !!session?.userId,
      update: ownRows('author'),
      delete: isAdmin,
    },
  },
})
```

A rule returns one of two things, synchronously or as a `Promise`:

- **A boolean** — `true` allows the operation, `false` denies it outright.
- **A filter** — the operation proceeds, scoped to the rows the filter matches.

`create` is the exception: it accepts a **boolean result only**. There is no
existing row for a filter to scope, so a `create` rule that returns one throws
`InvalidCreateAccessResultError` rather than being read as an allow. Compare the
new row with the session instead:

### Comparing a new row with the session

A `create` rule receives `inputData`, the values the caller passed to `create`:

```typescript
create: ({ session, inputData }) => session?.userId != null && inputData.authorId === session.userId
```

- **A to-one relationship is always under its foreign key.** `inputData.authorId`
  holds the id whether the caller wrote `authorId` or
  `author: { connect: { id } }`. It is `null` when the caller cleared it and
  `undefined` when the caller left it out.
- **The id has the related list's id type.** For a list with integer ids it is a
  number, so convert a session id held as a string:
  `inputData.authorId === Number(session.userId)`. Without that, the rule
  refuses every create.
- **Check that the session value exists.** Without the first half of the rule, a
  session with no `userId` and a create that names no author would match, because
  both sides are `undefined`.
- **The rule runs before defaults and hooks**, so it does not see what they add. A
  rule about the finished row belongs in a `validate`
  [hook](/docs/concepts/hooks).
- **`inputData` is a read-only copy.** Changing it does not change the write.

When the row should always belong to whoever creates it, use
[`ownedBy`](#rows-that-belong-to-a-user), which fills the owner in.

### Scoping by returning a filter

A rule scopes a read by **returning** a filter. There is no separate
`access: { filter }` block, and no list-level `access: { fields }` — a list's
`access` is either one function applied to all four operations, or an object
whose only member is `operation`.

```typescript
query: ({ session }) => {
  if (!session?.userId) {
    return { status: { equals: 'published' } }
  }

  return {
    OR: [{ status: { equals: 'published' } }, { authorId: { equals: session.userId } }],
  }
}
```

The returned filter is ANDed into whatever `where` the caller composed, so a
session never widens its own scope by asking for more.

### Rows that belong to a user

When each row belongs to a user, name the relationship that says so:

```typescript
Post: list({
  ownedBy: 'author',
  fields: {
    title: text(),
    author: relationship({ ref: 'User.posts' }),
  },
  access: {
    operation: { query: () => true },
  },
})
```

`ownedBy` compares the owner with `session.userId` and fills in what the list does
not say itself:

| Slot                                    | What it adds                                        |
| --------------------------------------- | --------------------------------------------------- |
| `query`, `update`, `delete`             | Only the owner's rows; none when signed out         |
| `create`                                | Anyone signed in                                    |
| A new row's owner                       | The signed-in user, unless the write names an owner |
| The owner field's `create` and `update` | Refuses naming anyone but the signed-in user        |

A rule you write replaces that slot and no other, so the list above is readable by
everyone while still only its author can change it. That includes the owner field:
write `access: { update: isAdmin }` on `author` and admins can reassign a post.

- `sudo()` skips the rules, as it does everywhere, so trusted code can create a row
  for someone else by naming them.
- Assigning `null` leaves a row with no owner, which nobody can then change. Set
  `db: { isNullable: false }` on the relationship to refuse that. The generated
  create type still lets a caller leave the owner out.
- The relationship must be a to-one that holds the foreign key.

To widen a slot, build on `ownRows`, the filter `ownedBy` uses:

```typescript
import { ownRows } from '@opensaas/stack-core'
import type { AccessControl } from '@opensaas/stack-core'

const isAuthorOrAdmin: AccessControl = (args) =>
  args.session?.role === 'admin' || ownRows('author')(args)
```

### What `opensaas generate` refuses

Three access mistakes show in the config alone. `opensaas generate` and `pnpm dev`
stop on them and name the list, the field and the fix:

| Field                                                                                | Why it is refused                                                   | Fix                                              |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------- | ------------------------------------------------ |
| The relationship `update` or `delete` scopes to the signed-in user, with no own rule | A user can put someone else's id there                              | `ownedBy`, or `create` and `update` on the field |
| A `sessionFields` entry you added to the user list, with no `update` rule            | Users who may update their own row can change what your rules trust | `access: { update }` on the field                |
| A field whose `needs` names a field with a `read` rule, with no `read` rule itself   | It shows a value made from a field the reader may not see           | `access: { read }` on the field                  |

Only a field with no rule is refused. Any rule you write is taken as your decision,
so `() => true` says "this is meant to be open".

To find the first two, generate asks your operation rules what they answer for an
ordinary signed-in user. A rule that reads the database, or needs anything else that is
not there yet, is skipped. A clean run is not proof that your rules are right, so
[test them](#4-test-access-control) too.

### Two lists scoped through each other

A relation named in a returned filter also gets the related list's own `query` rule.
So these two rules never finish expanding, and every read of either list throws
`AccessFilterRecursionError`:

```typescript
// Booking: the ones I attended
query: ({ session }) =>
  session?.userId ? { attendances: { some: { staffId: { equals: session.userId } } } } : false

// Attendance: the ones on a booking I can see
query: () => ({ booking: { some: { status: { equals: 'open' } } } })
```

Resolve the ids on one side first, with an elevated read, and return them:

<!-- doc-check: excuses="TS2339 'Attendance'" reason="`Attendance` is not a list the prelude models" -->

```typescript
import { elevate, type AccessControl } from '@opensaas/stack-core'

const attendedByMe: AccessControl = async ({ session, context }) => {
  if (!session?.userId) return false
  const mine = await elevate(context)
    .db.Attendance.where({ staffId: { equals: session.userId } })
    .all()
  return { id: { in: mine.map((attendance) => attendance.bookingId) } }
}
```

`elevate(context)` skips every access rule, so ask it only for what decides this one
rule. It reads the ids on each request, so it suits a list where one user reaches
hundreds of rows, not hundreds of thousands.

Nothing says so before the first read, and only a session whose rule returns a filter
sees it. [`refusedReads`](#4-test-access-control) finds these in a test.

### The filter vocabulary is a closed set

A returned filter is written in the same grammar as `.where()`, and that grammar
is finite. Scalar operators: `equals`, `not`, `in`, `notIn`, `lt`, `lte`, `gt`,
`gte`, `contains`. Relation quantifiers: `some`, `every`, `none`. Logical keys:
`AND`, `OR`, `NOT`. A bare value means equality; `contains` is case-insensitive.
There is no `startsWith`, no `endsWith`, no `mode`, and no `is`/`isNot` — naming
one is refused, not ignored.

{% callout type="warning" %}
**`undefined` is refused, never dropped.** A filter value of `undefined` raises
a `ValidationError` instead of quietly vanishing from the predicate. This is the
fail-closed rule that matters most in an access rule: the tempting shorthand

```typescript
query: ({ session }) => ({ authorId: { equals: session?.userId } })
```

is an **error** for an anonymous session, not an unfiltered read of every post.
Branch on the session and return a real predicate — or `false` — for the
anonymous case, as the example above does.
{% /callout %}

### Field-Level Access

Control access to individual fields:

```typescript
fields: {
  internalNotes: text({
    access: {
      read: ({ session, item }) => session?.userId === item.authorId,
      create: ({ session }) => !!session?.userId,
      update: ({ session, item }) => session?.userId === item.authorId,
    },
  }),
  secret: password({
    access: {
      read: () => false,
    },
  }),
}
```

{% callout type="warning" %}
**Field-level rules are boolean-only, and are still functions.** `read: false`
is a compile error; `read: () => false` is the rule. An operation-level rule may
return a filter to scope rows; a field-level rule decides allow/deny for one
field, from `session`, the fetched `item` and — on `create`/`update` — the
`inputData`. A field rule that somehow returns a non-boolean throws rather than
defaulting to allow, so filter-returning helpers cannot be reused here.
{% /callout %}

### Requiring a field on create

A `defaultValue` the stack fills in is not a caller write, so a session that may
not set a field can still create a row that takes its default.

A field's `create` rule runs only when the caller writes that field, so a create
that leaves it out never reaches the rule. Set `evaluateCreateWhenOmitted: true`
to run it also when neither the caller nor a hook gave the field a value, even if
a `defaultValue` fills it. The rule then sees `inputData[field]` as
`undefined`, and a denial refuses the create with a `ValidationError`. `sudo()`
skips it, and updates are unaffected.

```typescript
import { list } from '@opensaas/stack-core'
import { relationship, text } from '@opensaas/stack-core/fields'

const PushSubscription = list({
  fields: {
    endpoint: text(),
    user: relationship({
      ref: 'User',
      access: {
        create: ({ session, inputData }) => {
          const user = inputData.user
          return (
            typeof user === 'object' &&
            user !== null &&
            'connect' in user &&
            typeof user.connect === 'object' &&
            user.connect !== null &&
            'id' in user.connect &&
            user.connect.id === session?.userId
          )
        },
        evaluateCreateWhenOmitted: true,
      },
    }),
  },
})
```

### What a read rule sees

A `read` rule runs on the row the read fetched, so a rule that asks about a
relation depends on whether that relation arrived. The engine does not let the
answer depend on what the caller happened to ask for: **a rule that reaches for a
relation the row does not carry denies**, whatever it returns and whatever it
throws.

A relation is withheld from a rule when the read:

- never named it, as on a bare read
- narrowed it, with `where`, `limit`, `offset`, `orderBy`, `select` or a nested
  `include`
- reduced it to counts with no rows, through `count()` or a `combine` of counts

The same rule holds one level down: `item.project.tickets` denies when `tickets`
did not arrive on the project.

| Rule                                  | Plain `include('notes')` | Not delivered |
| ------------------------------------- | ------------------------ | ------------- |
| `item.ownerId === session?.userId`    | Decides                  | Decides       |
| `item.notes.every((n) => n.public)`   | Decides                  | Denies        |
| `!item.notes?.some((n) => n.private)` | Decides                  | Denies        |
| `Array.isArray(item.notes)`           | `true`                   | Denies        |
| `item.notes.length === 0`             | Decides                  | Denies        |

A rule that never reads the relation is unaffected. A to-one with no foreign key
set is `null`, and an unshaped to-many with no rows is `[]`: both are real
answers. A `null` that stands for a row the session cannot see is not one, so an
included to-one the related list's access left out is withheld as well. On the
inverse side of a one-to-one there is no column to tell the two apart, so a rule
reading it denies whenever the related list's access can leave a row out.

So a count cannot open a rule, and neither can a `limit`. It also means a rule
reading a relation denies on every read that does not bring the relation whole,
including the rows it would have granted. The admin item view pages every
Relationship table, so such a rule leaves that table showing it can't be shown,
and the list view shows no count for it.

**Finding nothing proves nothing.** A rule looks at related rows as the session: through
an `include()`, a declared dependency, a `context.db` read inside the rule, and a
relation predicate in an Access Filter. So where the related list is scoped, a rule
granting on "no private notes" passes for the session that cannot see the private
note, and denies its author. Never grant on an absence there. Three shapes hold.

**Grant on a row the session can see.** Hiding the row can then only deny, so the
filter on the related list works with the rule rather than against it. This is the
shape of [Cross-List Access Checks](#cross-list-access-checks).

**Ask past the session.** [`elevate(context)`](/docs/concepts/hooks#reading-past-the-callers-access)
sees every row, so there an absence is real:

<!-- doc-check: excuses="TS2339 'Note'" reason="`Note` is not a list the prelude models" -->

```typescript
fields: {
  summary: text({
    access: {
      read: async ({ item, context }) =>
        (await elevate(context)
          .db.Note.where({ ticketId: { equals: item.id }, private: { equals: true } })
          .first()) === null,
    },
  }),
}
```

It runs one query for every row the read returns, so it suits a page of rows, not an
export.

**Keep the fact in a column on the row.** A column costs no query. It reads the same for every
session and on every read. The session writing the related row needs `update` on
this row, so the column has to refuse that same session lowering it, or the flag
is undone by whoever it hides from. Let it only rise:

```typescript
fields: {
  hasPrivateNote: checkbox({
    access: { update: ({ inputData }) => inputData?.hasPrivateNote === true },
  }),
  summary: text({ access: { read: ({ item }) => item.hasPrivateNote !== true } }),
}
```

Write it where the related row is written, and fail the write if it cannot be
recorded, so the two cannot drift apart:

```typescript
hooks: {
  afterOperation: async (args) => {
    if (args.operation === 'delete' || args.item.private !== true) return
    if (args.item.ticketId === null) return
    const marked = await args.context.db.Ticket.update({
      where: { id: args.item.ticketId },
      data: { hasPrivateNote: true },
    })
    if (marked === null) throw new ValidationError(['The ticket could not be marked.'])
  },
}
```

The hook runs in the write's own transaction and as the session writing the note,
so that session needs `update` access on the ticket, or the note is refused. Three
things follow from the shape:

- **The flag only rises.** Deleting the note, moving it or making it public leaves
  the flag set, which is stale but safe. Any session with `update` on the ticket
  can raise the flag directly, and so hide the summary for good.
- **Lowering it is not something a session does.** The field refuses every session any
  value other than `true`. That includes `false` on an unflagged row, so a client echoing
  the whole row fails. `Ticket`'s own `resolveInput` can lower it, as hook output is
  trusted, and so can `sudo()` or `elevate(context)`. Leave it to trusted server code
  under `context.sudo()` that recounts the rows first, inside a `context.transaction`
  holding `.forUpdate()` on the ticket.
- **Rows that predate the column read as unflagged,** so backfill it before the rule
  ships. It also tells anyone who can read it that a private note exists, as the
  stripped `summary` does; give it a `read` rule if that matters.

`item` looks like a plain object, with two exceptions. Enumerating the row a rule
was handed while it withholds a relation (`Object.keys`, a spread, `JSON.stringify`)
denies, because a copy would otherwise hide the absence from the check. Writing
through `item`, at any depth, denies and changes nothing, so use `toSorted()` rather
than `sort()` on a relation. A rule that throws because of a withheld relation denies
if the throw is the `TypeError` of reading it; any other error fails the read, which
includes passing a withheld value on, such as `undefined` into the rule's own `where`.
The reasons are in
[Access rules](https://github.com/OpenSaasAU/stack/blob/main/docs/topics/access-rules.md).

## Access Functions

An operation-level rule is called with exactly three arguments. `session` is the
app's session or `null`. `item` is the existing row — present for `update` and
`delete`, absent for `query` and `create`, which is why its type is optional.
`context` is the `AccessContext`, carrying `session`, `db`, `plugins` and
`storage`.

```typescript
import type { AccessControl } from '@opensaas/stack-core'

const rule: AccessControl = ({ session, item, context }) => {
  return !!session
}
```

The list key and the operation are not passed in: a rule is already registered
against one list under one slot, so both are known where you wrote it. A rule
that genuinely needs to serve several slots is an ordinary function you name in
each of them.

### Common Patterns

**Check if user is signed in:**

```typescript
const isSignedIn: AccessControl = ({ session }) => !!session?.userId
```

**Check if user is the author:**

```typescript
const isAuthor: AccessControl = ({ session, item }) => {
  if (!session?.userId) return false
  return item?.authorId === session.userId
}
```

**Check if user has a role:**

```typescript
const isAdmin: AccessControl = ({ session }) => {
  return session?.role === 'admin'
}
```

**Complex filter combining multiple conditions.** The `authorId` branch only
exists when there is a user id to compare against — an `undefined` there would
be refused, not skipped:

```typescript
const visibleToSession: AccessControl = ({ session }) => {
  const published = {
    AND: [
      { status: { equals: 'published' } },
      { visibility: { equals: 'public' } },
      { publishedAt: { lte: new Date() } },
    ],
  }

  const userId = session?.userId
  if (typeof userId !== 'string') return published

  return { OR: [published, { authorId: { equals: userId } }] }
}
```

## Who Is Acting: the Actor

A session a host builds carries an `actor`, which says whether a person or an agent is calling:

- The procedure HTTP host and the in-process caller (`createServerCaller`, both its `call` and its session-resolved `context()`) set `{ kind: 'human', userId, via: 'web' }`.
- The MCP handler sets `{ kind: 'agent', clientId, onBehalfOf, via: 'mcp' }`. `clientId` is the OAuth client id the session provider verified, and `onBehalfOf` is the user the agent acts for.

An agent's session keeps that user's `userId`, so a rule that scopes by `session.userId` already limits an agent to what its user can do. Read the actor when a rule or a hook should treat the two differently:

```typescript
import type { AccessControl } from '@opensaas/stack-core'

const humansOnly: AccessControl = ({ session }) => session?.actor?.kind === 'human'

const ownedByCaller: AccessControl = ({ session }) => {
  const userId = session?.userId
  if (typeof userId !== 'string') return false
  return { authorId: { equals: userId } }
}

const ownerViaWebOnly: AccessControl = (args) =>
  args.session?.actor?.kind === 'human' ? ownedByCaller(args) : false

const ownerUnlessAgent: AccessControl = (args) =>
  args.session?.actor?.kind === 'agent' ? false : ownedByCaller(args)
```

Only the procedure HTTP host and the in-process caller set a human actor. These callers carry **no actor at all**:

- the Admin UI, unless the app hands it the in-process caller's `context()`
- a server component, server action or route handler that calls `getContext(session)` itself rather than the in-process caller's `context()`
- a job runner's `context.withSession(session)`
- a test's `createTestContext(config, session)`

So `ownerViaWebOnly` admits a signed-in owner calling a procedure over HTTP or in-process, or reading through the in-process caller's `context()`, and denies every caller in that list, the Admin UI included. Put it on a list operation only when that is what you mean. `ownerUnlessAgent` is the rule that keeps agents out and leaves the Admin UI and your own server code working: every agent the stack authenticates carries an agent actor, through the MCP handler and through `mcpSessionToContextSession` under `withMcpAuth` alike.

**Check positively for the kind you want.** Absent is never human: `session?.actor?.kind === 'human'` denies a session with no actor, and `session?.actor?.kind !== 'agent'` used as a test for "a person" would admit one. Ask for `=== 'human'` when a rule grants something to people on the web host only, and for `=== 'agent'` when it treats agents differently, as the two rules above do.

**An actor belongs to its session.** A minted actor is honoured only on a session whose own `userId` equals the actor's (`userId` for a human, `onBehalfOf` for an agent, same type and value), so an actor copied onto another user's session reads as absent.

**Only a host sets the actor, and anything else is ignored.** The `actor` key is reserved. The stack keeps a private record of the actor objects its hosts created, and an `actor` that is not one of them is removed before the session reaches an access rule, a hook or a transaction, where it reads as absent. That covers a token claim, a session provider's or `getSession` result's `actor`, and an object your own code writes:

```typescript
import { getContext } from '@/.opensaas/context'

const context = await getContext({
  userId: 'user-123',
  actor: { kind: 'human', userId: 'user-123', via: 'web' },
})

context.session?.actor // undefined: no host created this actor
```

The same holds through `withSession()`, `createTestContext()`, `sudo()` and `context.transaction()`. The actor itself is frozen, and `context.session` is a frozen shallow copy of the session you passed, so an actor cannot be added to it or swapped on it afterwards; assigning to `context.session.actor` throws. Rebinding `context.session` itself throws too, on every context, including the ones a hook, an access rule or a `context.transaction()` callback receives. Your own session object is not frozen or changed. Because the copy keeps the prototype but never runs the constructor, a session must be plain data, or a class with no private (`#`) fields and no methods that write to it; a `Map`, `Date` or array session does not survive it. It is the same actor object in access rules, in hooks and inside `context.transaction()`. An anonymous caller is still a `null` session, with no actor to read.

The human actor's `userId` and the agent actor's `onBehalfOf` are the session's `userId` as given: a string, or a number when your user list uses `db.idField: 'int autoincrement'`.

## Silent Failures

Stack returns `null` (for single records) or `[]` (for multiple records) when access is denied, rather than throwing errors. This prevents information leakage about whether records exist. There is no `AccessDeniedError` to catch: a denial is not an exception, it is an empty answer.

Every access-controlled read and write is therefore nullable at the call site. `.first()`, `create`, `update` and `delete` all return `T | null`, and `.aggregate()` answers `0` under every key. Check before you dereference:

```typescript
const post = await context.db.Post.where({ id: { equals: postId } }).first()

if (!post) {
  return { error: 'Post not found' }
}
```

`null` here means the post does not exist **or** this session may not see it, and the caller cannot tell which. That conflation is the point.

**Why silent failures?**

- Prevents information leakage
- Consistent API (no try/catch needed)
- Simpler application code
- Better security by default

## Nested `include` depth limit

The Access Filter — the pass that scopes relation `include`s before the database is queried — only scopes an `include` up to a fixed nesting depth (`READ_INCLUDE_MAX_DEPTH`, currently 5 hops from the list you queried). This is a cost limit, not an inability to scope: since the walk only ever follows branches a request itself names, there is no unscoped subtree to fail open on past the cap. If a caller-supplied `include` names a relation nested **past** that depth, the engine declines to serve a tree this expensive rather than serving it anyway, so it throws `AccessScopeDepthExceededError`:

The error carries `listKey`, `fieldKey` and `depth`, which together name the hop that went too deep. The remedy is to split the read into separate, shallower ones:

```typescript
import { AccessScopeDepthExceededError } from '@opensaas/stack-core'

try {
  await context.db.Post.include('author', (author) =>
    author.include('organisation', (org) => org.include('owner')),
  ).all()
} catch (error) {
  if (error instanceof AccessScopeDepthExceededError) {
    console.error(`include too deep at ${error.listKey}.${error.fieldKey} (${error.depth})`)
  }
  throw error
}
```

This only affects a caller-supplied `include` that explicitly reaches past the cap. An ordinary read with no `include` — or one that stays within the limit — is unaffected: the cap never turns a normal, shallow read into an error, and a schema deeper than the cap is still perfectly readable one hop at a time.

## System Fields

`id` is the only column the generator adds on its own. `createdAt`/`updatedAt`
are **off by default** ([What generate writes](https://github.com/OpenSaasAU/stack/blob/main/docs/topics/what-generate-writes.md)):
a list opts in by declaring the two fields itself or by setting
`db: { timestamps: true }`, per list or on `db` for every list at once.

All three names, where the list has them, are:

- Excluded from access control (always readable)
- Excluded from field-level write operations

You cannot override access control for system fields.

## `connect` is gated by the owning relationship field's access

Relation input on the side that owns the foreign key is `{ connect: { id } }`,
or `null` to clear the edge. Those are the only two shapes: there is no
`disconnect`, and nested `create`/`update`/`delete`/`connectOrCreate`/`set`/
`updateMany`/`deleteMany` are refused. A write is one list's row.

A `connect` is gated by the **owning relationship field's create/update
field-level access** (e.g. the `access` on `Post.author`), evaluated for the
enclosing write's operation. If that field's field-level access denies the
write, the connect is denied — exactly as for any other field on the write. This
gate receives the same `item` (the row being updated) and `inputData` (the write
payload) the parent write's field-access check uses, so a rule that depends on
either evaluates identically wherever the field is enforced.

For context, the connect is **also** gated by **read/query access on the target
list** (evaluated against the database): the caller must be able to _read_ the row
to connect it, because a connect references an existing row but does not modify its
data, so it requires read access on the target, not `update`. Both checks must pass
for a connect to succeed.

Below, `Author` defines a permissive `update` but no `query` rule, so its read
access is deny-by-default:

```typescript
lists: {
  Author: list({
    fields: { name: text() },
    access: {
      operation: {
        update: () => true,
      },
    },
  }),
  Post: list({
    fields: {
      title: text(),
      author: relationship({ ref: 'Author' }),
    },
    access: { operation: { query: () => true, update: () => true } },
  }),
}
```

The connect below is therefore **denied**, and the whole write answers `null`
— one indistinguishable answer, whether the author row is missing or merely
unreadable:

```typescript
const post = await context.db.Post.update({
  where: { id: postId },
  data: { author: { connect: { id: authorId } } },
})
```

`where` on a write is identity-only: exactly one key, `id`. A secondary unique
column is a compile error, so a write can never target a row by a value the
caller happens to know.

> **Behaviour change / migration note.** Because the access engine is
> **deny-by-default** for an undefined access rule, a related list that defines a
> permissive `update` but leaves `query` **undefined** now **denies** nested
> `connect` (previously such connects were allowed). This is the correct,
> read-gated direction and is consistent with how normal reads of that list
> already behave (they return empty). If you rely on connecting to such a list,
> **define a `query` rule** that permits the connect (for example a permissive
> `query: () => true` or a scoped filter). `sudo` bypasses the check entirely.

## Nested relation input is refused, not gated

A write payload holds one list's own scalars and its owned foreign keys. Every
nested spelling on a relationship field — `create`, `update`, `delete`,
`connectOrCreate`, `disconnect`, `set`, `updateMany` and `deleteMany` — is
refused with `NestedRelationInputError`. The generated input types make each a
compile error; the refusal is the runtime half, for a payload that reached the
engine untyped (a server action's form data, an MCP tool call, a plugin) or one
a `resolveInput` hook assembled after the types had their say.

The refusal is **unconditional**: unlike an access denial, `sudo()` does not
lift it. Each of these was a second write against another list hidden inside
one call — N hook chains staged against one atomic decision — so there is no
elevated caller for whom the shape becomes safe.

```typescript
import { NestedRelationInputError } from '@opensaas/stack-core'

try {
  await context.db.Post.update({
    where: { id },
    data: { tags: { deleteMany: {} } },
  })
} catch (err) {
  if (err instanceof NestedRelationInputError) {
    // err.listName / err.fieldKey / err.kinds identify the refused write.
  }
}
```

Write the related rows against their own list, wrapped in
`context.transaction()` when they must land together. To clear an edge, assign
`null` to the relationship field **that owns the foreign key** — the
replacement for `disconnect`. That is a foreign-key column on the row being
written, so it carries the enclosing write's own operation and field-level
access and names no target row to gate.

`null` is only ever that column's own spelling, so it goes where the column is.
On a field that owns no foreign key — a to-many, the non-owning half of a
one-to-one, a synthetic back-relation — `null` is refused with
`NonOwningRelationInputError` exactly as `connect` is. Clearing such an edge is
an update against the **target** list, assigning `null` to the field there that
owns the column:

```typescript
// Not `Author.posts`, which owns no column:
await context.db.Post.update({ where: { id: postId }, data: { author: null } })
```

## Uniqueness and existence

A unique constraint is enforced by the database across every row, including rows the session cannot read. When a write collides with one, the resulting `UniqueConstraintViolation` (with its `fieldErrors`, for any constraint the generator emitted) tells the caller that some row holds that value. A scoped `User` list shows the shape:

```typescript
import { list } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'

const User = list({
  fields: { email: text({ isIndexed: 'unique' }) },
  access: {
    operation: {
      query: ({ session }) => (session === null ? false : { id: { equals: session.userId } }),
      update: ({ session }) => (session === null ? false : { id: { equals: session.userId } }),
    },
  },
})
```

A session that updates its own `email` to another user's address receives the violation, confirming that address is taken even though it cannot read that user. The same applies to `create` for any caller with create access. A restrictive foreign key (`onDelete: 'restrict'`) likewise reveals, by blocking a delete, that rows the session cannot read still reference the target.

No check inside the stack can close this for a write whose success the caller observes: the database alone knows about the colliding row, and any outcome other than success differs from success. The stack keeps the field-mapped message on purpose (see ADR-0042). Mitigate in the schema and at the edge:

- **Scope the constraint to the access boundary.** On a tenant-scoped list, make the pair unique so a caller can only collide with rows in its own tenant. This only holds when the access filter or a `resolveInput` hook pins the tenant to the session's own; a caller who can choose any tenant can still probe other tenants' values:

  ```typescript
  import { list } from '@opensaas/stack-core'
  import { relationship, text } from '@opensaas/stack-core/fields'

  const Member = list({
    fields: {
      tenant: relationship({ ref: 'Tenant.members' }),
      email: text(),
    },
    db: { indexes: [{ fields: ['tenant', 'email'], unique: true }] },
  })
  ```

- **Return a uniform response** where the caller does not need the written row (registration, invitations, password recovery): catch the violation in your endpoint and answer exactly as you would a success, so an existing value is indistinguishable from a new one. This is the mitigation when uniqueness must stay global.
- **Rate-limit** create and update on endpoints that expose a unique field to untrusted callers.
- **Avoid `restrict`** on references that cross the access boundary, where the domain allows it. `onDelete` is set on the relationship field as `db: { onDelete: 'setNull' }` (or `'cascade'`). A cascade deletes the children past their own `delete` access and hooks, because the database does it.

## Access Control Execution Order

For **write operations** (create/update):

1. List-level operation access check
2. Field-level write access check (filter writable fields)
3. Hook execution (`resolveInput`, `validate`, …)
4. Database operation
5. Field-level read access check (filter readable fields in response)

For **read operations** (query):

1. List-level operation access check
2. AND the returned access filter into the read's `where`
3. Database operation
4. Field-level read access check (filter readable fields in response)

## Best Practices

### 1. Default to Restrictive

Start with restrictive access and open up as needed:

```typescript
access: {
  operation: {
    query: isSignedIn,
    create: isAdmin,
    update: isAdmin,
    delete: isAdmin,
  },
}
```

### 2. Use Named Functions

Extract access functions for reusability:

```typescript
const isAdmin: AccessControl = ({ session }) => session?.role === 'admin'

const isAdminOrAuthor: AccessControl = (args) => isAdmin(args) || ownRows('author')(args)
```

Forward the whole argument object rather than picking fields out of it: a rule
that reconstructs `{ session, item }` by hand drops `context`, and stops
compiling the moment it needs it.

### 3. Always Check for Session

Guard against null sessions:

```typescript
update: ({ session, item }) => {
  if (!session?.userId) return false
  return item?.authorId === session.userId
}
```

### 4. Test Access Control

Always test your access rules with different user scenarios:

- Anonymous users
- Authenticated users
- Authors vs non-authors
- Admin vs regular users

`refusedReads(context)` reads every list and every relation as one session and returns
the reads whose rules throw. Run it once per role:

```typescript
import { createTestDatabase, refusedReads } from '@opensaas/stack-core/testing'

const database = await createTestDatabase(config)

test.each(['admin', 'teacher', 'parent'])('a %s can read every list', async (role) => {
  expect(await refusedReads(database.context({ userId: 'u1', role }))).toEqual([])
})
```

It finds rules that throw, not rules that hide too much, and a field rule runs only on
the rows the test has written.

A rule that loads ids first can say how the person gets to its rows with `withRoutes`, for the
report `opensaas graph access` writes. The rule still decides alone:

```typescript
import { elevate, withRoutes } from '@opensaas/stack-core'

const readableComments = withRoutes(
  async ({ session, context }) => {
    if (!session) return false
    const posts = await elevate(context)
      .db.Post.where({ authorId: { equals: session.userId } })
      .all()
    return { postId: { in: posts.map((post) => post.id) } }
  },
  ({ session }) => (session ? [{ post: { some: { authorId: { equals: session.userId } } } }] : []),
)
```

`checkRoutes(context, list)` compares those routes with the real rule over the rows in the test
database. `undeclared` holds the ids the rule lets through by a way nobody declared, and `unused`
the routes no such row came by. Write a row for each way in and one the person must not reach:

```typescript
import { checkRoutes, createTestDatabase } from '@opensaas/stack-core/testing'

const database = await createTestDatabase(config)

test('comments say how an editor reaches them', async () => {
  const editor = database.context({ userId: 'u1' })
  expect(await checkRoutes(editor, 'Comment')).toEqual({ undeclared: [], unused: [] })
})
```

It checks the `query` rule. Pass `'update'` or `'delete'` as a third argument for those. A declared route
may nest relations more deeply than the five levels a query's own `where` may.

## Advanced Patterns

### Conditional Field Access

Fields can have different access rules based on context:

Admins read every address; everyone else reads only their own:

```typescript
email: text({
  access: {
    read: ({ session, item }) => {
      if (session?.role === 'admin') return true
      return session?.userId === item.id
    },
  },
})
```

### Cross-List Access Checks

A rule can read another list through `context.db`. That read is itself access
controlled, so it answers `null` when the session cannot see the membership row
— which is the same answer as "there is no such membership", and the right one
either way. Guard the session first so no filter value can be `undefined`:

```typescript
const isOrgAdmin: AccessControl<{ orgId: string }> = async ({ session, item, context }) => {
  const userId = session?.userId
  if (typeof userId !== 'string' || item === undefined) return false

  const membership = await context.db.OrgMembership.where({
    userId: { equals: userId },
    orgId: { equals: item.orgId },
    role: { equals: 'admin' },
  }).first()

  return membership !== null
}
```

### Time-Based Access

Editable for the first 24 hours, and by the author alone:

```typescript
const isRecentAndMine: AccessControl<{ authorId: string; createdAt: Date }> = ({
  session,
  item,
}) => {
  if (item === undefined) return false
  const dayInMs = 24 * 60 * 60 * 1000
  const isRecent = Date.now() - item.createdAt.getTime() < dayInMs

  return session?.userId === item.authorId && isRecent
}
```

## Common Pitfalls

### Forgetting to Check Session

Dereferencing a null session throws inside the rule, which fails the whole
operation rather than denying it. Guard first, and return `false`:

```typescript
update: ({ session, item }) => {
  if (!session?.userId || item === undefined) return false
  return item.authorId === session.userId
}
```

### Building a Filter Out of an Optional

The single most expensive mistake on this page. `session?.userId` is
`string | undefined`, and `undefined` in a filter is a `ValidationError` — so
this rule does not "match nothing" for an anonymous caller, it fails the read:

```typescript
query: ({ session }) => ({ authorId: { equals: session?.userId } })
```

Narrow to a value the vocabulary accepts, and decide explicitly what the
anonymous case should see:

```typescript
query: ({ session }) => {
  const userId = session?.userId
  if (typeof userId !== 'string') return { status: { equals: 'published' } }
  return { authorId: { equals: userId } }
}
```

### Over-Permissive Defaults

`create: () => true` lets anyone write. Spell out who may:

```typescript
access: {
  operation: {
    query: () => true,
    create: isSignedIn,
  },
}
```

### Not Testing Access Denial

Always test that access is denied when it should be. A non-author's update
resolves to `null` rather than throwing, so a test that only checks for an
absence of exceptions passes against a broken rule:

```typescript
const post = await context.db.Post.update({
  where: { id: postId },
  data: { title: 'New Title' },
})

expect(post).toBe(null)
```

## Next Steps

- **[Hooks System](/docs/concepts/hooks)** - Add data transformation
- **[Field Types](/docs/concepts/field-types)** - Explore field options
- **[Context API](/docs/reference/context-api)** - Full context reference
- **[Anonymous & Pre-Account Access](/docs/how-to/anonymous-access-control)** - Keep pre-account and anonymous flows on the access-scoped context instead of `sudo()`
