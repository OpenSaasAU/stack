# Custom Bulk Actions

The admin list view lets an admin select rows with checkboxes and act on the
whole selection at once. Delete is the only built-in Bulk action; every other
action is **list-specific** and declared in that list's config. This guide shows
how to add a custom Bulk action and documents a CSV-export recipe built on the
same surface.

## How it works

You declare Bulk actions under `ui.listView.bulkActions`. Each action has a
stable `key`, a `label`, an optional button `variant`, and a server-side
`handler` that receives the **selected ids** and the **secured context**:

```typescript
import { config, list } from '@opensaas/stack-core'
import { text, select } from '@opensaas/stack-core/fields'

export default config({
  db: { provider: 'postgresql' },
  lists: {
    Post: list({
      fields: {
        title: text({ validation: { isRequired: true } }),
        status: select({
          options: [
            { label: 'Draft', value: 'draft' },
            { label: 'Published', value: 'published' },
          ],
          defaultValue: 'draft',
        }),
      },
      ui: {
        listView: {
          bulkActions: [
            {
              key: 'publish',
              label: 'Publish',
              handler: async ({ ids, context }) => {
                let published = 0
                for (const id of ids) {
                  const updated = await context.db.Post.update({
                    where: { id },
                    data: { status: 'published' },
                  })
                  if (updated) published++
                }
                return { message: `Published ${published} of ${ids.length}`, changed: published }
              },
            },
          ],
        },
      },
    }),
  },
})
```

Each `update` returns the row or `null`, so the counter above only advances for
rows the session was actually allowed to write — a denied row is indistinguishable
from a missing one, which is the point.

The action's button appears in the selection bar, in declaration order,
alongside the built-in Delete. While it runs, the whole bar is disabled. When it
completes, its returned `message` shows in the status line, the selection clears,
and the table refreshes on the same page. Return `changed`, the number of rows
the handler changed, and a run that changed fewer than were selected shows as a
warning that the rest may be gone or not permitted, without saying which. Leave
it out for an action that changes no rows, such as an export. If the server cannot be reached, the
status line says the result is unknown and the table refreshes.

The handler runs inside **one transaction**, and its `context` is bound to it: a
handler that throws part way rolls back every write it made, and the admin sees
"Action failed". The transaction stays open for as long as the handler runs, so
make slow external calls (an email, a payment API) after the writes are decided,
or from a job the handler enqueues.

## The secured-context / serialisation boundary

Three rules keep custom actions safe:

1. **The `handler` runs entirely server-side and must do all its work through
   `context.db`** — never `context.unsafe`. Each id therefore goes through the
   list's access control and hooks, exactly like any other write. A row the
   session may not touch returns `null` (Silent failure); count it out of your
   result rather than surfacing which ids were denied. Never leak _which_ rows
   failed.
2. **The `handler` never crosses to the client.** Only the serialisable
   metadata — `key`, `label`, `variant`, `destructive` — is sent to the browser.
   Clicking the button sends the `key` and the selected ids back through the
   admin's server action, which looks the handler up by `key` and runs it with a
   freshly-rebuilt secured context.
3. **The ids are checked before the handler runs.** The server action is a
   public endpoint, so it refuses anything but an array of strings, and at most
   `BULK_ACTION_ID_LIMIT` (1,000) of them, with `Access denied` before the
   handler is called. The same limit applies to bulk delete. Each id is still
   only a string: nothing has checked that it names a row, or one this session
   may see or change. The admin offers its actions on every row it lists, so a
   handler regularly receives ids it will be refused. Whatever it does with an
   id outside `context.db` is the handler's to validate.

## Options

- **`variant`** — the button style (`'default'`, `'destructive'`, `'outline'`,
  `'secondary'`, `'ghost'`, `'link'`). Defaults to `'outline'`.
- **`destructive`** — when `true`, the admin must confirm in a dialog before the
  action runs (the same affordance as the built-in Delete).
- **`hasAccess`** — an optional server-side gate, `({ session, context, listKey })
=> boolean | Promise<boolean>`. Only `true` shows the button and runs the
  action; anything else, or a throw, hides it and refuses it. It is re-checked on dispatch, so hiding a button is a
  UX affordance — the real boundary is your `handler` running through the secured
  context.

Dispatch also requires the list's `query` operation access: a session denied it
(a rule returning `false`, or none) gets the generic denial and the handler never
runs. A rule returning a filter counts as allowed. A handler with side effects
outside `context.db` (email, external calls, `context.unsafe`) still needs its own
`hasAccess`.

In the action below `hasAccess` keeps the button off non-admin screens, and the
`where` on each write is identity-only — a Bulk action addresses rows by the ids
the selection handed it, never by a secondary column:

<!-- doc-check: excuses="TS7031 'session', TS7031 'ids', TS7031 'context'" reason="parameters typed by what the block leaves to the app" -->

```typescript
bulkActions: [
  {
    key: 'suspend',
    label: 'Suspend',
    variant: 'destructive',
    destructive: true,
    hasAccess: ({ session }) => session?.role === 'admin',
    handler: async ({ ids, context }) => {
      let n = 0
      for (const id of ids) {
        const updated = await context.db.User.update({
          where: { id },
          data: { suspended: true },
        })
        if (updated) n++
      }
      return { message: `Suspended ${n} of ${ids.length}`, changed: n }
    },
  },
]
```

## Recipe: CSV export

CSV export is **not** a built-in — it is a custom Bulk action. Read the selected
rows through the secured context (so an admin only ever exports rows they may
see), build the CSV, and hand the result back. Because the action reports a
status message rather than streaming a file, persist the CSV somewhere the admin
can retrieve it (for example your storage provider) and return the location in
the message.

The read below is the composed form: `.where({ id: { in: ids } })` narrows to the
selection, `.select()` names the columns the CSV needs, and `.all()` is the
terminal that runs it. `all()` returns `[]` when access denies everything, so
`rows.length` is already the count of rows this admin may legitimately export:

<!-- doc-check: excuses="TS7031 'ids', TS7031 'context', TS7006 'r'" reason="parameters typed by what the block leaves to the app" -->

```typescript
bulkActions: [
  {
    key: 'export-csv',
    label: 'Export CSV',
    handler: async ({ ids, context }) => {
      const rows = await context.db.Post.where({ id: { in: ids } })
        .select('id', 'title', 'status')
        .all()

      const header = ['id', 'title', 'status']
      const escape = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`
      const csv = [
        header.join(','),
        ...rows.map((r) => [r.id, r.title, r.status].map(escape).join(',')),
      ].join('\n')

      return { message: `Exported ${rows.length} rows` }
    },
  },
]
```

To hand the file back rather than just a count, persist the CSV through your
configured storage provider inside the handler and put the resulting URL in the
`message` — the action reports a status line, it does not stream a response.

The same pattern generalises to any batch operation — re-index, send a
notification, enqueue a job — as long as the work runs through `context.db` (or
another access-checked service) and reports a non-leaking summary.
