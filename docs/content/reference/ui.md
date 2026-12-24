# @opensaas/stack-ui

Composable React UI components for building admin interfaces with Stack. Built on top of shadcn/ui primitives with full TypeScript support and multiple levels of abstraction.

## Overview

The UI package provides everything you need to build admin interfaces, from complete out-of-the-box solutions to low-level primitives for custom UIs:

1. **AdminUI** - Complete admin interface with routing, navigation, and CRUD operations
2. **Standalone Components** - Drop-in components for forms, tables, and common UI patterns
3. **Field Components** - Individual field inputs with validation and type safety
4. **Primitives** - Low-level shadcn/ui components for building custom interfaces

## Installation

```bash
pnpm add @opensaas/stack-ui
```

The UI package has peer dependencies on `@opensaas/stack-core`, `next`, `react`, and `react-dom`.

## Quick Start

### Full Admin Interface

The simplest way to add an admin interface to your Next.js app:

```tsx
// app/admin/[[...admin]]/page.tsx
import { AdminUI } from '@opensaas/stack-ui'
import type { ServerActionInput } from '@opensaas/stack-ui/server'
import { getContext, config } from '@/.opensaas/context'
import { getSession } from '@/lib/auth'
import { signOutAction } from '@/lib/actions/auth'
import { redirect } from 'next/navigation'
import { getUrlKey } from '@opensaas/stack-core'
import '@opensaas/stack-ui/styles'

async function serverAction(props: ServerActionInput) {
  'use server'
  const session = await getSession()
  const context = await getContext(session ?? undefined)
  const result = await context.serverAction(props)
  if (result && typeof result === 'object' && 'success' in result && result.success) {
    redirect(`/admin/${getUrlKey(props.listKey)}`)
  }
  return result
}

interface AdminPageProps {
  params: Promise<{ admin?: string[] }>
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

export default async function AdminPage({ params, searchParams }: AdminPageProps) {
  const resolvedParams = await params
  const resolvedSearchParams = await searchParams
  const session = await getSession()
  if (!session) {
    return <div>You must be signed in to access the admin interface.</div>
  }
  return (
    <AdminUI
      context={await getContext(session)}
      config={await config}
      params={resolvedParams.admin}
      searchParams={resolvedSearchParams}
      basePath="/admin"
      serverAction={serverAction}
      onSignOut={signOutAction}
    />
  )
}
```

This gives you a complete admin interface with:

- Dashboard with list summaries and quick actions
- List views with search, sorting, and pagination
- Create and edit forms with validation
- Delete confirmation dialogs
- Responsive navigation sidebar

![Admin Dashboard](/images/ui-admin-dashboard.png)

## Package Exports

The UI package uses multiple export paths for different levels of abstraction. A `'use client'`
module imports from `/primitives`, `/fields`, `/cells` or `/standalone`, never the main export: that
one reaches `AdminUI` and the server graph, which `next build --webpack` refuses to bundle.

<!-- doc-check: excuses="TS2882 '@opensaas/stack-ui/styles'" reason="a fragment of the app the prose describes" -->

```typescript
// Main export - Full admin UI (a server component) and utilities
import { AdminUI } from '@opensaas/stack-ui'

// Primitives - shadcn/ui components
import { Button, Card, Input, Table } from '@opensaas/stack-ui/primitives'

// Field components - Individual field inputs, and the registry a 'use client' module registers with
import {
  TextField,
  SelectField,
  RelationshipField,
  registerFieldComponent,
} from '@opensaas/stack-ui/fields'

// Cell components and their registry
import { TextCell, registerCellComponent } from '@opensaas/stack-ui/cells'

// Standalone components - Composable CRUD components
import { ItemCreateForm, ItemEditForm, ListTable } from '@opensaas/stack-ui/standalone'

// Server utilities - the session-aware form serialisers and server-action types
import { serializeFieldConfigs, serializeItemForForm } from '@opensaas/stack-ui/server'
import type { ServerActionInput } from '@opensaas/stack-ui/server'

// Styles - Tailwind CSS
import '@opensaas/stack-ui/styles'
```

## Core Components

### AdminUI

The `AdminUI` component provides a complete admin interface with routing, navigation, and CRUD operations.

Place it at `app/admin/[[...admin]]/page.tsx`. The catch-all segment is what carries the URL into `params`; without `params`, every URL renders the Dashboard. The `params` key must match the folder's name: `[[...admin]]` gives `resolvedParams.admin`, and `[[...slug]]` would give `resolvedParams.slug`.

```tsx
import { AdminUI } from '@opensaas/stack-ui'
import type { ServerActionInput } from '@opensaas/stack-ui/server'
import { getContext, config } from '@/.opensaas/context'
import { getSession } from '@/lib/auth'
import { signOutAction } from '@/lib/actions/auth'

async function serverAction(props: ServerActionInput) {
  'use server'
  const session = await getSession()
  const context = await getContext(session ?? undefined)
  return context.serverAction(props)
}

interface AdminPageProps {
  params: Promise<{ admin?: string[] }>
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

export default async function AdminPage({ params, searchParams }: AdminPageProps) {
  const resolvedParams = await params
  const resolvedSearchParams = await searchParams
  const session = await getSession()
  return (
    <AdminUI
      context={await getContext(session ?? undefined)}
      config={await config}
      params={resolvedParams.admin}
      searchParams={resolvedSearchParams}
      basePath="/admin"
      serverAction={serverAction}
      onSignOut={signOutAction}
    />
  )
}
```

**Props:**

- `context` - Access-controlled context from `.opensaas/context`
- `config` - OpenSaas configuration object
- `params?` - The catch-all segments (`resolvedParams.admin`) that select the view: none is the Dashboard, `[list]` the list, `[list, 'create']` the create form, `[list, id]` the edit form. Omitted, every URL renders the Dashboard
- `searchParams?` - The page's resolved search params, for list search, sorting and paging
- `basePath?` - Where the page is mounted, default `/admin`. Set it when the route lives elsewhere so links resolve
- `serverAction` - `'use server'` wrapper around `context.serverAction` for mutations
- `onSignOut?` - Ends the session and should `redirect()` to the sign-in page, which keeps Next's `basePath`; one that returns without redirecting reloads the page. It must be a server action, because it crosses to a client component; see [Auth actions](/docs/reference/auth#auth-actions) for `signOutAction`. Without it no Sign Out control renders, and it is ignored when `navigation` is supplied: that chrome renders its own `UserMenu` and passes the action there
- `signInHref?` - Where a user whose session ended while a form was open signs in again. The refused save links there in a new tab, so the form keeps what was typed. Defaults to `basePath`, which suits an admin page that redirects a visitor with no session
- `navigation?` - Replaces the built-in sidebar wholesale (see [Admin chrome slot](#admin-chrome-slot-and-navitems) below)
- `navItems?` - Adds host-supplied links to the built-in sidebar (see below); ignored when `navigation` is also supplied

**Page titles:** give each admin page its own document title with `adminMetadata`. It takes the same `params` as `AdminUI` and returns "Posts - Acme Console", "New Post - Acme Console", "Edit Post - Acme Console" or "Dashboard - Acme Console", where the app's name is `ui.brand.name`. It reads the config only, so a title never shows a value from a record.

```tsx
import { adminMetadata } from '@opensaas/stack-ui'
import { config } from '@/.opensaas/context'

export async function generateMetadata({ params }: { params: Promise<{ admin?: string[] }> }) {
  const { admin } = await params
  return adminMetadata({ config: await config, params: admin })
}
```

**Features:**

- Automatic routing based on URL segments
- Navigation sidebar with list links
- Dashboard with list summaries
- List views with search and sorting
- Create and edit forms
- Delete confirmations

### Sidebar, brand and list names

The built-in sidebar shows the wordmark, Dashboard, every list the session may
query under **Lists**, singletons under **Settings**, any `navItems`, and a footer
with the user menu (or only the theme toggle with no session). A list is active
on its own pages only: `/admin/post` and `/admin/post/…`, never `/admin/post-tag`.

Lists are named in the plural, in the sidebar, on the list page, on the
dashboard and in "Back to …" links ("Posts", "Categories"), using `ui.plural`
when a list sets one. Pages about one record keep the singular ("Create Post").

The wordmark defaults to "OpenSaas Admin". Set your product's name, and an
optional logo, with `ui.brand`; it shows in the sidebar and the narrow-screen top
bar:

```typescript
import { config } from '@opensaas/stack-core'

export default config({
  db: { provider: 'postgresql' },
  lists: {},
  ui: { brand: { name: 'Acme Console', logo: '/acme.svg' } },
})
```

Under a nonce-based Content-Security-Policy, pass `nonce` to `AdminUI` so the
inline `<style>` carrying `ui.theme` is allowed.

### Admin chrome slot and `navItems`

When `AdminUI` is mounted at a sub-path alongside a host application's own
navigation, the built-in sidebar has no link back out. Two props address this
(ADR-0021):

**`navItems`** — the smallest change, for adding one or more links to the
built-in sidebar. Each item renders as a `NavLink` after the Lists and
Settings groups, above the footer:

```tsx
<AdminUI
  context={context}
  config={config}
  serverAction={serverAction}
  navItems={[{ label: 'Back to App', href: '/', icon: <HomeIcon className="h-4 w-4" /> }]}
/>
```

**`navigation`** — replaces the sidebar wholesale with any React node, for
hosts building their own chrome entirely. `AdminUI` still owns routing, the
per-route Suspense skeletons, and theme compilation; the supplied node owns
its own width/height like the built-in sidebar does. When `navigation` is
supplied, `AdminUI` skips `resolveNavCounts` — host-owned chrome resolves its
own access-scoped counts (it's already exported for this). The node renders in
the page flow from the `md` breakpoint up and in the menu button's drawer below
it, so it should not hide itself at narrow widths; following a link in the
drawer closes it. Those are two instances, so state the node holds does not
carry between them, and the drawer's resets each time it opens. `navigation={false}`
renders no navigation, with no top bar or menu button:

```tsx
import { NavLink, deriveCurrentPath } from '@opensaas/stack-ui'
import { resolveNavCounts } from '@opensaas/stack-core'

const currentPath = deriveCurrentPath(params.admin)
const navCounts = await resolveNavCounts(context, config)

<AdminUI
  context={context}
  config={config}
  serverAction={serverAction}
  navigation={
    <nav className="w-64 border-r p-4">
      <NavLink href="/" icon={<HomeIcon className="h-4 w-4" />}>Back to App</NavLink>
      <NavLink href="/admin/post" active={currentPath.startsWith('/post')} count={navCounts.Post}>
        Posts
      </NavLink>
    </nav>
  }
/>
```

If both `navigation` and `navItems` are supplied, `navigation` wins and
`navItems` is ignored, with a development-only console warning.

`NavLink` (importable from `@opensaas/stack-ui`) is the same component the
built-in sidebar uses, so host-supplied entries render identically — same
active-state fill, icon box, count badge, and `data-slot="nav-link"` handle.
Both `active` (default `false`) and `icon` are optional.

`deriveCurrentPath(params)` derives the `currentPath` string `AdminUI` computes
internally from the route params array, so host-owned chrome that needs it for
active-state highlighting doesn't have to re-derive the rule.

### Route loading state

`AdminLoading` is the whole admin while a route loads, in the same frame as the
built-in chrome, so with the built-in sidebar the layout holds still at every
width. It always draws that chrome, so under a custom `navigation` or
`navigation={false}` the layout shifts while a route loads. Render it from the
admin route's `loading.tsx`:

```tsx
import { AdminLoading } from '@opensaas/stack-ui'

export default function Loading() {
  return <AdminLoading />
}
```

### Dashboard

The dashboard shows an overview of your lists with item counts and quick actions.

![Dashboard](/images/ui-admin-dashboard.png)

**Features:**

- List summary cards with item counts
- "View all" links to list views
- Quick action buttons for creating items
- Responsive grid layout

### ListView

The list view displays items in a table with search, sorting, and actions.

![List View](/images/ui-list-view.png)

**Features:**

- Sortable columns, from a column header or the toolbar's Sort menu
- A column picker
- Comfortable and compact density
- Search functionality
- A menu of [Row actions](#row-actions) on every row, and a row title that links to the item page
- Pagination — `page` and `pageSize` props, defaulting to `1` and `50`. The
  admin picks 25, 50 or 100 rows per page once there are more than 25 rows;
  `?pageSize=` still accepts any size up to the cap of 200, and a size outside
  the presets shows as its own pressed option. The total is the same access-scoped read counted in the
  database, so it can only ever equal the number of rows the session may page
  through.
- Cards on phones: below the `md` breakpoint each row renders as a card, with
  every cell labelled by its column and the Row actions menu pinned to its top
  corner, so nothing scrolls sideways

#### Columns

`?columns=title,status,views` sets the visible columns, in that order. The
toolbar's Columns menu writes it, and a "Reset columns" item drops it again.
`AdminUI` hands the selection to `ListView` as `visibleColumns`, and `ListView`
resolves it on the server against the list's displayable fields:

- A name the list does not display is ignored, unless
  `ui.listView.initialColumns` names it. When no valid name remains, the view
  falls back to `ui.listView.initialColumns`, else the default columns.
- A to-many relationship is counted only for a column that is shown, so the
  server resolves the set before it reads. A count in a column you add is
  therefore the same access-scoped count a default column shows.
- Field Visibility still applies. A field the session can never read (its
  `read` rule denies regardless of the row) is not offered as a column, and a
  `?columns=` naming it is ignored. A field whose `read` rule depends on the
  row shows its column, and a cell it denies reads "Hidden", so it is not
  mistaken for an empty one.

A pick that lands back on the default set drops `?columns=`, so the default
set never appears in the URL.

A field the applied query filters on is shown even when the chosen or default
columns hide it, so you can see why each row matched. The server adds it to
the visible set for that render only: it is appended after the other columns,
never becomes the row's title column, the Columns menu shows it ticked and
locked, and it is never written to `?columns=`. Free text adds no column. `ListViewClient` takes these as
`autoColumns`.

`ListViewClient` takes the resolved set as `columns`, every pickable column as
`availableColumns`, the fallback set as `defaultColumns`, and `columnsChosen`
to say whether `columns` came from the URL, which is what navigation then
carries along. The Columns menu renders only when `availableColumns` is
supplied, and the rows-per-page control only when `pageSizeControl` is set,
since each works only on a page that reads its param back.

`ListView` passes both only when its `urlControls` prop is set, which says the
page reads `?columns=` and `?pageSize=` back into `visibleColumns` and
`pageSize`. `AdminUI` sets it. A host rendering `ListView` on its own gets
neither control unless it reads those params and sets `urlControls`.

#### Sorting

Sort stays single-column. The toolbar's Sort menu offers the same columns the
headers do, so sorting works when the headers are hidden on a phone, and a
relationship column is never sortable from either.

#### Density

Density is a per-browser preference, stored in `localStorage` under
`opensaas-list-density` (`DENSITY_STORAGE_KEY`), the same way the theme choice
is. The server always renders comfortable, and the stored choice applies once
the page hydrates, so a remembered compact table never causes a hydration
mismatch. The table wrapper carries `data-density="comfortable" | "compact"` for
styling.

#### Slots

The list view adds `list-view-toolbar`, `list-view-sort`, `list-view-columns`,
`list-view-density`, `list-view-table` (with `data-density`),
`list-view-pagination` and `list-view-page-size`. The table's own `table-*`
slots are unchanged.

A column offers a sort only when this session's read can order by it, and a
`?sort=` naming anything else is ignored. `ListView` works that out on the
server and hands `ListViewClient` one boolean per column as `sortableFields`.
If you render the exported `ListViewClient` directly, pass `sortableFields`
yourself: a column it does not mark `true` has no sort affordance, so omitting
the prop leaves the table unsortable.

### Row actions

Each row has a menu of **Row actions**. Edit, Copy link and Delete are built in;
Delete asks for confirmation, and shows only where the list's `delete` access is
not statically `false` and `ui.hideDelete` does not hide it. Per-row update and
delete access is not computed, so a delete the session may not perform reports
"“Draft one” not deleted. It may already be gone, or you may not have access."
in the status line, which never says which. The row title links to the item
page. The title column is the label column, else the first non-relationship
column, else the first column. When it is a relationship, or renders through a
`ui.cell` override or a Cell a package registered, whose markup may hold its own
link, the item link sits beside the cell as "Open" rather than wrapping it.

A list declares its own Row actions under `ui.listView.rowActions`. They appear
between the built-ins, in declaration order:

```typescript
import { list } from '@opensaas/stack-core'
import { select, text } from '@opensaas/stack-core/fields'

const Post = list({
  fields: {
    title: text(),
    status: select({
      options: [
        { label: 'Draft', value: 'draft' },
        { label: 'Published', value: 'published' },
      ],
    }),
  },
  ui: {
    listView: {
      rowActions: [
        {
          key: 'publish',
          label: 'Publish now',
          icon: 'send',
          destructive: false,
          hasAccess: ({ session }) => session !== null,
          isAvailable: ({ item }) => item.status !== 'published',
          handler: async ({ id, context }) => {
            const post = await context.db.Post.update({
              where: { id },
              data: { status: 'published' },
            })
            return { message: post ? 'Published' : 'Not published' }
          },
        },
      ],
    },
  },
})
```

| Option        | Required | Meaning                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `key`         | yes      | Stable id the client sends back to dispatch the action. Unique within the list: `config()` throws on a duplicate, naming the list and the key.                                                                                                                                                                                                                                                                                                                             |
| `label`       | yes      | Menu item text.                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `icon`        | no       | One of `archive`, `check`, `copy`, `download`, `eye`, `eye-off`, `flag`, `lock`, `mail`, `refresh`, `send`, `star`, `trash`, `undo`, `unlock`, `upload`.                                                                                                                                                                                                                                                                                                                   |
| `destructive` | no       | Styles the item as destructive and confirms before running.                                                                                                                                                                                                                                                                                                                                                                                                                |
| `hasAccess`   | no       | `({ session, context, listKey }) => boolean \| Promise<boolean>`. Resolved once per request; only `true` shows and runs it, and anything else, or a throw, hides it on every row and refuses it.                                                                                                                                                                                                                                                                           |
| `isAvailable` | no       | `({ item, session }) => boolean`, **synchronous**, evaluated on the server for each row, so a page of rows never fans out into queries. `item` is the row's own columns, foreign keys and computed fields, read with no includes exactly as dispatch re-reads it. If that read fails, each row offers only the actions that declare no `isAvailable`. A result that is not a boolean, a Promise included, is logged and treated as unavailable here and at dispatch alike. |
| `handler`     | yes      | `({ listKey, id, item, context }) => { message? }`. `id` is the list's own id type. Runs on the server inside a transaction holding a row lock on the target row; do all work through `context.db`.                                                                                                                                                                                                                                                                        |

Only `key`, `label`, `icon` and `destructive` cross to the client, and each row
receives only the keys available on it. Handlers, `hasAccess` and `isAvailable`
never leave the server. Without a `serverAction` the list view offers no custom
actions, so it skips the availability read altogether.

Running an action dispatches `{ action: 'rowAction', key, id }` through the
admin's `serverAction`. The server re-runs `hasAccess` before it touches the
row, so a refused session never takes a lock. It then opens a transaction, takes
a row lock on the target row (`.forUpdate()`), re-reads the row through the
secured context in its own statement after the lock, and re-runs `isAvailable`
against that read before the handler runs. A row that is missing, that the session can
no longer read, or that is no longer eligible all answer with the same "not run"
outcome, so a stale page can neither run an action nor learn why it was refused.

The handler runs inside that transaction, still holding the lock, and its
`context` is bound to it. Its `context.db` writes commit atomically with the
check: a handler that throws rolls them back, and two concurrent dispatches of a
one-shot action (`isAvailable: ({ item }) => item.sentAt === null`) run the
handler once, the second answering "not run". Because the lock is held for as
long as the handler runs, keep slow external calls (an email, a payment API)
short, or make them after the handler returns. The outcome — the handler's
`message`, or that the action was not run — appears in the list's status line,
which survives the refresh that follows. When the dispatch itself fails (the
network drops, or a deploy invalidated the server action), the server may still
have run it, so the status line says the result is unknown and the list
refreshes. Choosing another action, or confirming a Delete, on a row whose
action is still running runs nothing and says that another action is still
running. The status line has a ✕ that dismisses it.

### Selection and Bulk actions

Rows get checkboxes when the list offers bulk Delete or a custom Bulk action (see
[Custom Bulk Actions](/docs/how-to/bulk-actions)). The header checkbox selects the
page; the selection survives paging, sorting and a reload of the tab, and clears
when the filter changes. While a Bulk action runs, every control in the selection
bar is disabled. When it finishes, its outcome shows in the status line, the
selection clears and the table refreshes on the same page; a page left empty moves
to the last page. A dispatch that cannot reach the server says "Delete 2 posts:
the result is unknown — refresh to check" and refreshes.

The confirmations name the list in the plural by English rules ("Delete 2
categories"). A list with an irregular plural sets `ui.plural`:

```typescript
import { list } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'

const Person = list({ fields: { name: text() }, ui: { plural: 'People' } })
```

The menu is keyboard operable: Enter, Space or ArrowDown on the trigger opens
it, the arrow keys, Home and End move through it, Escape closes it, and focus
returns to the trigger, including after a confirmation dialog closes. Its parts
carry the `row-actions-trigger`, `dropdown-menu-content` and `dropdown-menu-item`
slots, and the row title link carries `row-title-link`.

### Preset views

A list can offer **Preset views**: named starting points shown as tabs above
the Filter builder, after an implicit **All** tab. Declare them under
`ui.listView.presets`, each with a non-empty key unique within the list
(`config()` throws otherwise):

```tsx
import { quoteFilterValue } from '@opensaas/stack-core'

ui: {
  listView: {
    presets: [
      {
        key: 'my-drafts',
        label: 'My drafts',
        // A string, or a function of the session returning one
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

- **`search`** is a query in the [`?search=` grammar](#filtering-and-sorting),
  or a function of `{ session, context, listKey }` returning one. It is
  resolved on the server for every request, then runs through the same filter
  engine and secured `context.db` as a typed `?search=`, so a preset can only
  narrow what the session may already see. To match the session's own records,
  use `author:#<id>`: it matches exactly that related record, where
  `author:"Ada"` would match every author whose name contains "Ada". Quote any
  other value built from session data with `quoteFilterValue` from
  `@opensaas/stack-core`: it always reads back as exactly one value, whatever
  quotes, backslashes, commas or operators the data holds.
- **`sort`** applies while the preset is open. It goes through the same check as
  `?sort=`, so a field the session cannot order by is ignored. An explicit
  `?sort=` wins over it; without either, `initialSort` applies.
- **`hasAccess`** hides the tab from a session. Only `true` opens it; any other
  result, or a throw, counts as denied.

`?preset=<key>` opens a preset. Because the server resolves `search` against
the session of whoever opens the link, a shared "My drafts" link shows each
recipient their own drafts. Paging keeps `?preset=`. The first edit — a filter,
sort, column or page-size change — writes the preset's resolved query out as
`?search=` (with `?sort=`) and drops `?preset=`, so nothing on screen changes
and the admin carries on refining from there. The All tab returns to the plain
list.

A plain `YYYY-MM-DD` on a timestamp field in a preset's `search` means that day
in the viewer's time zone, not the UTC day a plain date in a URL means. The
admin records the browser's IANA zone in an `opensaas-tz` cookie, and the
server rewrites those days as offset instants before the read, so "Published
today" is today wherever the admin is, and the `?search=` a first edit writes
out keeps the same rows. Until that cookie exists (the very first request) the
day is the UTC day. `ListView` takes `timeZone` to set the zone itself
(ADR-0087).

A key the list does not declare, one whose `hasAccess` denies the session, or
one whose `search` throws opens the plain list, exactly as a link with no
`?preset=` would. While a preset is open, `?search=` is ignored.

Tabs carry no counts. Only each visible preset's `key` and `label`, and the
open preset's resolved query and sort, cross to the client; `search` and
`hasAccess` never leave the server. `ListView` takes the key as its `preset`
prop, which `AdminUI` reads from `?preset=`, and hands `ListViewClient` the tabs
as `presets` and the open key as `activePreset`. The tabs are links in a
`nav` labelled "<List> views", the open one marked `aria-current="page"`, and
carry the `preset-tabs` and `preset-tab` slots. All is current only on the plain
list; while a `?search=` filters it, no tab is. An open preset with no rows names
the preset ("No rows in “My drafts”") rather than its resolved query.

### Filtering and sorting

The list view's Filter builder and the `?search=` query it serialises are one
grammar. A token is `field:value`, optionally with a comparison
(`views:>100`); a bare word is free text, OR-matched across every field that
declares itself free-text. A value with spaces is quoted
(`title:"Ada Lovelace"`), and quoted text is always literal: `"status:draft"`
searches for those words rather than filtering on `status`. Inside quotes, `\"`
is a literal quote and `\\` a literal backslash. Tokens combine with implicit
AND. A token with an empty value (`title:` or `""`) filters nothing, and a token
the list cannot honour — an unknown field or an unsupported operator — degrades
to free text rather than erroring.

| Syntax                 | Meaning                                                 |
| ---------------------- | ------------------------------------------------------- |
| `field:value`          | Is, or contains on a text or relationship field         |
| `-field:value`         | Is not, or does not contain                             |
| `field:a,b`            | Is any of these values; each value is quoted on its own |
| `field:!` / `-field:!` | Is empty / is not empty, on a field that can be empty   |
| `field:"!"`            | The literal text `!`                                    |
| `(a OR b)`             | An OR group: rows matching any of its tokens            |

"Is not" keeps the rows with no value: `-category:product` returns uncategorised
rows too, which SQL's `NOT` alone would drop. `field:!` is understood only on a
field whose Filter spec says what empty means; on any other field it degrades to
free text. A token that cannot map in any part is searched as one free-text
word, and its chip shows exactly that word. A positive token searches its
values with the field name dropped: `nosuchfield:Findable` searches `Findable`,
and `status:draft,bogus` searches `draft,bogus` rather than for drafts. When
the field is one this session does not have, the chip says so: "Text contains
Findable", noted "no field called nosuchfield", so a mistyped field never reads
as a working filter. A
negated token searches its whole literal and is never negated: `-secret:x`, on
a field the session cannot read or the list does not have, searches for
`-secret:x`, so negation never turns an unreadable field into a filter. A comma
in a free-text word is part of the word.

An OR group joins two or more tokens: `(status:draft OR author:#42) views:>100`
is drafts or anything of that author's, with more than 100 views. The keyword
is uppercase `OR`, the `(` sits directly before the first token and the `)`
directly after the last, no member holds an unquoted parenthesis of its own, and
groups do not nest. Anything else keeps its literal meaning: `a OR b` without
parentheses, a lowercase `(a or b)`, a quoted `"OR"`, an unmatched parenthesis,
a nested `((a OR b) OR c)` and `(see OR note(1) later)` are all free-text
words. Quote a value to keep a parenthesis in it: `(title:"f(x)" OR beta)`. Each token in a group maps exactly as it would on its own, negation
included, and a range inside a group is one `a..b` token. A token in a group
that cannot map stays in place as its free-text alternative and is never
dropped: `(status:draft OR secret:x)`, on a field the session cannot read,
matches drafts or rows whose text contains `x`, and a negated one searches its
literal `-secret:x`. Inside a group, two values on one field are both kept.
Whatever the query, it is ANDed with the list's access filter, so a group can
only ever narrow what the session may see.

Each field type declares which operators it accepts. Text fields accept `eq`
only, and lower it to `contains`. Numbers, decimals, big integers, timestamps
and calendar days accept `eq`, `gt`, `gte`, `lt` and `lte`. A timestamp takes
anything JavaScript's `Date` parses; a calendar day takes a `YYYY-MM-DD` date, and
one the month does not have, such as `2026-02-31`, degrades to free text.

`field:a..b` is an inclusive range in one token: `views:1000..5000` is
`views:>=1000 views:<=5000`. It splits at the first `..`, and any field that
accepts both `gte` and `lte` takes one, because the engine lowers each bound
through that field's own `gte` and `lte` conditions. A range with a bound the
field does not take (`views:ten..20`) degrades to free text as `ten..20`, like
any other unmappable token, and a quoted `"1..2"` is always a literal value.
On a field that takes no range, `field:a..b` keeps the meaning it always had:
that field's own `is`/`contains` on the literal `a..b`, so `title:wait...what`
is still "Title contains wait...what". The two-token form stays valid and is
never rewritten. `-views:1000..5000` excludes the range, keeping the rows with
no value like any other "is not", and a list is never a range:
`title:a..b,c` matches either of the literal values `a..b` and `c`.
A to-one relationship takes the related record's Item label, matched as
`contains` (`author:pri`), or one record by its id, written `field:#id`
(`author:#0190a3c2-…`). An id token matches exactly that record through the
relation, so the related list's `query` access applies and a record the session
cannot read matches nothing. The id is parsed as the related list's id
strategy declares (`uuid7`, `cuid2`, `int autoincrement`); one that list cannot
hold degrades to free text. `-author:#id` excludes that record, keeping the rows
with no author, and `author:#a,#b` matches either. A quoted `author:"#42"` is
label text, never an id.

#### The Filter builder bar

The Filter builder is one bar at the top of the list. Focusing it lists every
filterable field. Typing suggests fields whose names match, values a field
enumerates in config (`draft` offers "Status is Draft"), plain phrases such as
`views > 5000`, `views at least 5000`, `status is draft` or `status draft`, and always a free-text
search for exactly what was typed. The words a chip shows read the same as their
symbols: "greater than", "at least", "less than" and "at most" are `>`, `>=`, `<`
and `<=`. Suggestions come from each field's Filter
spec and the config only, never from the list's data.

Choosing a field goes straight to its values with the field's default
condition. A condition row above the values switches it by click, by Tab or by
Alt+← →:
the field's own operators, then "is not" (or "does not contain" on a text field), "is any of"
on a field with enumerated values, and "is empty" and "is not empty" on a field
that can be empty, and "between" on a field that takes ranges. "Is any of" turns the values into a multi-select list: each
tick updates the one chip and the list at once, and the menu stays open for
the next. Phrases such as `status is not draft`, `views != 3` and
`author is empty` read the same way. Typing `>`, `>=`, `<` or `<=`
at the start of a value sets the comparison. A value that does not fit the
field (`abc` for a whole number) is explained under the suggestions instead of
being applied. "Search all text" reads what was typed in the URL grammar, so a
quoted `"Ada Lovelace"` stays one phrase.

A field that takes ranges also offers **between**. Its value is typed as
`1000-5000`, `1000 to 5000` or `1000..5000` (the dash that leaves two values
the field takes is the separator, so `-10--5` and `2026-01-01-2026-01-31`
read as expected), and the plain phrase `views between 1000 and 5000` works
too. A range is always written to the URL as one `a..b` token. Pasted `>=` and
`<=` tokens on one field, side by side, read back as one "between" chip, while
the URL keeps the two tokens exactly as written; editing that chip writes it
back as one range.

Timestamp and calendar day fields add date inputs and presets: Today, Last 7
days, Last 30 days, This month, Last month and This year. A preset writes the
absolute dates it covers on the day it is picked, and the chip shows them, so a
bookmarked preset filter keeps its dates and reads as stale; there is no
relative-date grammar. A calendar day is written as plain `YYYY-MM-DD` dates. A
timestamp is written as full ISO instants in the browser's own offset, from the
first millisecond of the first day to the last millisecond of the last, so the
whole end day is included and results follow the admin's time zone:
`publishedAt:2026-11-02T00:00:00.000+11:00..2026-11-08T23:59:59.999+11:00`. A
plain date typed or pasted against a timestamp is read the same way: "is
2026-11-03" covers that local day, "at most" runs to its end and "at least"
from its start, and `created at 2026-01-01 to 2026-01-31` is a range. Any other
time typed against a timestamp is written as an ISO instant in the browser's
offset, and text that is not a time is explained rather than applied. A
comparison or range chip shows an instant on a day boundary as its date, an
"is" chip shows its instant as written, and a plain date already in a URL is
shown as written until the chip is edited and applied again.

Which day a date means depends on where it is written. A numeric date typed in
the builder (`04/08/2026`, `4.8.2026`) is read in the day/month order of the
viewer's locale, the order the list cells use, so it is 4 August under en-AU and
8 April under en-US; one that is not a real date in that order is explained, not
searched as text. The builder's chip is the browser-local day. A date-only
`YYYY-MM-DD` in a URL is the **UTC** day, and its chip says "(UTC)": "is `2026-08-04`"
covers that whole UTC day, and the end of a range such as
`releasedAt:2026-08-03..2026-08-04` includes the whole of its last day. Only an
exact `YYYY-MM-DD` has this meaning; `2026-08` is not a day. A Preset view is
the exception: its plain days on a timestamp field mean the viewer's local day
(see [Preset views](#preset-views)).

On a field with date inputs, Tab moves from the bar into them and on to
**Apply dates**, and Shift+Tab from the first date input returns to the bar.
There, Alt+← → switches the condition instead of Tab.
Choosing a to-one relationship field lists the first page of its records, from
the same access-scoped search the item form's relationship picker uses, and
typing searches them. Typing the field and the text together, such as
`author pri`, goes straight to the matching records: the leading words name the
field (the longest field name or label the text starts with) and the rest is the
search (a wholly quoted search such as `author "pri"` searches the words
inside the quotes), so the first suggestions are the records, followed by
"Author contains pri" and a free-text search. While the text could still be
the start of a longer field's name, such as `author em` beside an Author Email
field, nothing is looked up. Relationships are searched only once their field is
named. When the related list's label cannot be searched for this session, typing
hides the records and offers only the "contains" text. Where its records can be picked, a
to-one relationship field's conditions read "is" and "is not"; any other
relationship field keeps "contains" and "does not contain". Picking a record writes `field:#id` and its chip shows the record's Item
label ("Author is Priya Nair"), while the URL carries the id. Picking under
"is not" writes `-field:#id` ("Author is not Priya Nair"). Typing without
picking writes label text instead, shown as "contains" ("Author contains pri"),
or "does not contain" under "is not". The list view resolves
the label of each id in the URL through the secured context, so a bookmarked
link shows the label too, and a record the session cannot read shows its raw
id. An id the related list cannot hold is shown as the free text the list
searches for ("Text contains #abc"). Without a `serverAction` the builder cannot search, and a relationship
field takes typed label text only.

On a to-many count Cell, the count links to the other list filtered to this row
(`/admin/post?search=author:%23<id>`), where the relationship names its other
side, the other list has a list view (it is not a singleton), and the session
may query that list and filter that side by id.

#### Filtering from the table

- **Header funnels.** A column whose field this session may filter shows a
  funnel button ("Filter by Status") in its header. It opens the Filter builder
  with that field staged, so the next step is picking a condition or value.
- **Value funnels.** A select (or other enumerated) value and a to-one
  relationship value show a funnel beside the Cell ("Filter to Status is
  Draft"). It adds `status:draft`, quoted where the grammar needs it, or
  `author:#<id>` to the current query, replacing an earlier `is` on the same
  field the way the builder does. On an open Preset view it expands the preset
  to `?search=` first, so the rows on screen are only narrowed. The funnel is a
  wrapper the list view puts around the rendered Cell: the Cell registry and
  custom Cells are unchanged, and the label column gets none, nor does a value
  the query already filters its field to. Both funnels appear only on fields
  in this session's Filter specs, and both build on the Filter builder's
  current query, so a chip whose navigation has not landed yet is kept.
- **The zero-results empty state.** When the query returns no rows, the list
  view counts, for each of the first five terms, how many rows the query
  returns with that term removed, and offers the one that returns the most:
  "Remove “Status is Draft” to see 12 rows". A paired `>=`/`<=` range is one
  term, and so is an OR group, which is removed whole. **Clear filters** (**Show all** on a Preset view) is always offered,
  and is the only way out when no single removal returns rows. Each count is
  one secured `context.db` count with the access filter ANDed, run in parallel
  and only when the total is zero, so it reveals nothing the session could not
  already list. `ListViewClient` takes the result as `filterRemoval`
  (`{ search, query, sentence, rows }`: the query it was counted against, the
  query without the term, the term's chip text and the rows left).

`FilterBuilder` takes a `ref` whose `FilterBuilderHandle` has
`startFilter(field)` (the header funnel), `addTokens(tokens)` (the value
funnel, which adds its filter outside any OR group), `currentQuery()` and `applyQuery(query)` (the removal). The funnels'
slots are `list-view-header-filter`, `list-view-value-filter` and
`list-view-value-filter-button`; the empty state's removal is
`list-view-empty-remove`.

Each committed Filter token becomes a chip, and the list updates at once: the
builder navigates with `router.push` inside a transition, so the current rows
stay on screen with a progress indicator and Back steps through each change.
There is no Apply button, and text still being typed never navigates. Clicking
any part of a chip edits it in place, its × removes it, and **Clear** removes
every chip. A second `is` or `is any of` filter on a field replaces the first,
while an `is not` never does, and typing two
at once (`status:draft status:published`) keeps the last; a hand-written pair in
the URL stays as written and matches nothing. Pasting a query in the URL grammar
turns it into chips, and a filtered URL reproduces the same chips. A token whose
value the field does not take (`views:abc`) shows as a "Text contains" chip,
because the engine searches it as free text, and is written back exactly as it
was read.

Chips are joined by connector buttons. Between two filters the connector reads
**and**; clicking it joins them into an OR group, and the group is drawn as one
bordered unit whose members are joined by **or**. Clicking an **or** splits the
group there. Typing `or` and a space after the last filter starts an
alternative to it, and Backspace on the empty bar backs out of it. This
happens whenever `or ` starts an empty input with chips present, so a search for
a phrase that starts with "or" is typed quoted: `"or else"`. An
alternative is one filter, since groups do not nest: while one is being typed,
only suggestions that write a single filter are offered. Typing `draft or priya`
searches for those words by default, as the URL reads them, and offers the
whole group as the next suggestion, each side read as a filter or as text to
search for. An `or` inside quotes, or inside an option's exact label, never
splits. Typing or pasting a group in the URL grammar, `(draft OR priya)`,
applies exactly that group. A group left with one member
stops being a group. The "replace the first `is`" rule above applies outside
groups only: inside one, `status:draft` and `status:published` are both kept,
and a filter added outside never removes a group's member. A "between" chip
joins a group as its one `a..b` token. One whose ends cannot be written that
way, such as `title:>="Ada L" title:<=Bob`, stays a `>=` and `<=` pair, and the
builder refuses to put it in a group, with a hint saying why. `>=` and `<=`
tokens are never read as one "between" chip across a group's edge.

| Key             | Does                                                         |
| --------------- | ------------------------------------------------------------ |
| `/`             | Focuses the bar from anywhere on the page                    |
| ↑ ↓             | Moves through the suggestions                                |
| Enter           | Takes the active suggestion, or edits the selected chip      |
| Tab / Shift+Tab | Switches the condition while a field is staged               |
| Tab (dates)     | Moves into the date inputs of a field with dates             |
| Alt+← →         | Switches the condition while a field is staged               |
| Backspace, ← →  | Selects a chip from an empty bar; Backspace again removes it |
| Esc             | Cancels the filter being built and closes the suggestions    |
| `or` then space | Starts an alternative to the last filter                     |

The bar is a labelled combobox. DOM focus stays on its input and
`aria-activedescendant` names the active suggestion; the number of suggestions
and the list's result count are announced through live regions.

`FilterBuilder` is exported from `@opensaas/stack-ui` and
`@opensaas/stack-ui/standalone`. It takes `suggestions` (from core's
`collectFilterSuggestions`), `defaultValue` (the current `?search=`) and an
optional `onApply(query)`, called inside a transition on every commit; without
it the builder navigates to `?search=` on the current path itself. Optional
`label`, `placeholder` and `resultCount` name the combobox, prompt the empty
bar and announce the row count. With `listKey` and `serverAction` it looks up
relationship records, and `recordLabels` (keyed by field, `{ id, label }`
pairs, with a `null` label for a record the session cannot read) names the
records the `field:#id` tokens in `defaultValue` point at. Its
slots are `filter-builder` (root),
`filter-builder-bar`, `filter-builder-chip` (with `data-armed` and
`data-editing`), `filter-builder-chip-field`, `filter-builder-chip-condition`,
`filter-builder-chip-value`, `filter-builder-chip-note` (the "no field called" note), `filter-builder-chip-remove`,
`filter-builder-group` (an OR group, with `data-alternative` while one is being
added to it), `filter-builder-connector` (the **and** or **or** button between
chips, with `data-joined` on an **or**), `filter-builder-alternative` (the
**or** shown while an alternative is being typed), `filter-builder-draft`, `filter-builder-input`, `filter-builder-clear`,
`filter-builder-progress`, `filter-builder-menu`,
`filter-builder-menu-conditions`, `filter-builder-menu-condition`,
`filter-builder-dates`, `filter-builder-option` (with `data-active`), `filter-builder-option-check`
(the tick on an "is any of" value) and `filter-builder-hint`. An "is empty"
chip has no `filter-builder-chip-value` part.

#### What filtering costs

Three consequences of lowering these filters onto the secured read's closed
`where` vocabulary. Each is a deliberate trade, not a defect:

- **`contains` and text `eq` in filter URLs are case-insensitive.** The
  vocabulary's `contains` lowers to `ilike`, and a text field's `eq` lowers to
  `contains` — so `?search=title:Draft` also matches `draft`. There is no `mode`
  option to make either case-sensitive.
- **A to-many count filter other than presence degrades to free text.** Only
  three count expressions map onto a relation quantifier: `orders:0` becomes
  `none`, and `orders:>0` and `orders:>=1` both become `some`. Anything else —
  `orders:3`, `orders:>=2`, `orders:<5` — has no quantifier to lower to, so it
  falls through to the free-text pass. The builder offers exactly those three.
- **Sorting by a to-many count is gone.** `orderBy` takes this list's own scalar
  columns; a relationship is refused. Order by a stored counter column if you
  need that ordering.

(ADR-0055.)

### ItemForm

Forms for creating and editing items with validation and field-level access control.

![Create Form](/images/ui-create-form.png)
![Edit Form](/images/ui-edit-form.png)

**Features:**

- Automatic field rendering based on field type
- Client-side and server-side validation
- Field-level access control
- Required field indicators
- Error messages
- Cancel and delete actions

An edit page is titled with the item's label, with the list name beneath it, and
never says "Edit" on a read-only form. **Save** writes only the changed fields and
stays on the item, showing "Saved." (or "No changes to save."); **Save and close**
returns to the list, which shows "Changes saved". Pressing Enter in a field saves
and stays. Creating returns to the list with "Item created", and deleting with
"Item deleted". A singleton offers only Save and stays on its editor.

If someone else changed a field you edited since you opened the page, nothing is
saved and "This record changed" shows your value beside the saved one, field by
field. Pick which to keep and save again, or go back to editing. A field only they
changed never asks: your save doesn't touch it. An [in-place cell edit](#relationship-tables)
asks the same way. `context.db` and MCP writes are not checked.

A server action that cannot be reached (the network drops, or a deploy invalidated
it) may still have run, so the form says so rather than showing the browser's error:
"Couldn't reach the server. Your changes may or may not have been saved, so reload
to check before trying again." Delete says the same of the item.

#### Relationship tables

Each to-many relationship shows on the item page as a table of its related rows
(`ui.itemView.displayMode: 'table'`, the default). Columns are the related list's
default columns without the field that points back, or `ui.itemView.columns`.

- **Paging.** `ui.itemView.take` rows a page (10 by default). The footer reads
  "Showing 11–20 of 42 rows" with Previous and Next, which page the table in place
  through a `<field>Page` URL parameter, so each table on the page keeps its own
  page. A page past the end moves to the last one. **View all** opens the related
  list filtered to this record. A `ui.itemView.sum` total covers the visible rows.
- **Opening a row.** Each row's label cell is a link to the related record, so it
  can be tabbed to and opened in a new tab. Clicking elsewhere on the row opens it
  too; clicking an editable cell edits it instead.
- **Editing in place.** Columns the session may update edit in place and save that
  one field; a refusal puts the old value back and shows why. If someone else
  changed that cell since you opened it, nothing is saved and you pick between your
  value and the saved one. A change to another cell of the row never asks.
- **+ Add** creates a related record already linked to this one.
- **Link** searches the records not already linked to this one and links the one
  picked.
- **✕** follows `ui.itemView.removeAction`. `'disconnect'` (the default) unlinks the
  row at once and shows "Unlinked “Hello world”" with **Undo** for a few seconds.
  `'delete'` asks first ("Delete this Post? “Hello world” will be permanently
  deleted. This cannot be undone."). `'none'` hides it. Each ✕ is named for its
  row ("Unlink “Hello world”"). Through a junction list, ✕ removes only the link.

## Standalone Components

Standalone components allow you to build custom admin interfaces by composing individual components.

### ItemCreateForm

A standalone form for creating new items.

The form renders the field configs you hand it and calls `onSubmit` with the
collected values. It never touches the database itself — it holds no context, so
the write stays on the server, where access control and hooks run. Its field
configs come from `serializeFieldConfigs(context, listKey, 'create')` on
`@opensaas/stack-ui/server`, which reads the session's Session vocabulary: a
field the session can never read is withheld and a field it can never write is
marked read-only, so no access rule runs in the browser. Below, the write is an
inline server action; it works the same when the action lives in its own
`'use server'` module.

```tsx
// app/posts/new/page.tsx
import { ItemCreateForm } from '@opensaas/stack-ui/standalone'
import { serializeFieldConfigs } from '@opensaas/stack-ui/server'
import { getContext } from '@/.opensaas/context'
import type { PostCreateInput } from '@/.opensaas/types'

export default async function CreatePostPage() {
  const fields = await serializeFieldConfigs(await getContext(), 'Post', 'create')

  async function createPost(data: PostCreateInput) {
    'use server'
    const context = await getContext()
    const post = await context.db.Post.create({ data })
    if (!post) return { success: false, error: 'Could not create the post' }
    return { success: true }
  }

  return (
    <ItemCreateForm<PostCreateInput>
      fields={fields}
      onSubmit={createPost}
      submitLabel="Create Post"
    />
  )
}
```

`create()` returns `null` on denial as well as on failure, so the handler turns a
falsy result into `{ success: false }` rather than dereferencing it — the form
renders whatever `error` you return. After a successful create the form clears and
says "Created.", so a page that stays put is ready for the next one. A handler that
throws (the server could not be reached, or a deploy invalidated the action) shows
"Couldn't reach the server. Your changes may or may not have been saved, so reload
to check before trying again." and keeps the values.

**Props:**

- `fields` - The serialised field configs, from `serializeFieldConfigs(context, listKey, 'create')`
- `onSubmit` - `(data) => Promise<{ success: boolean; error?: string }>`; returning `success: false` keeps the form open and shows `error`
- `onCancel?` - Called when the cancel button is pressed; the button is hidden without it
- `relationshipData?` - Pre-fetched `{ id, label }` options per relationship field
- `submitLabel?`, `cancelLabel?` - Button text
- `className?`, `classNames?` - Root class and per-part `data-slot` class overrides

### ItemEditForm

A standalone form for editing existing items.

`ItemEditForm` is `ItemCreateForm` plus `initialData` — the values the form opens
with. There is no `itemId` prop and no fetching inside the component: the server
reads the row with `serializeItemForForm`, seeds the form from it, and you decide
what the update does.

```tsx
// app/posts/[id]/page.tsx
import { notFound } from 'next/navigation'
import { ItemEditForm } from '@opensaas/stack-ui/standalone'
import { serializeFieldConfigs, serializeItemForForm } from '@opensaas/stack-ui/server'
import { getContext } from '@/.opensaas/context'
import type { PostUpdateInput } from '@/.opensaas/types'

export default async function EditPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const context = await getContext()

  const initialData = await serializeItemForForm(context, 'Post', id)
  if (initialData === null) notFound()

  const fields = await serializeFieldConfigs(context, 'Post', 'update', initialData)

  async function updatePost(data: PostUpdateInput) {
    'use server'
    const context = await getContext()
    const updated = await context.db.Post.update({ where: { id }, data })
    if (!updated) return { success: false, error: 'Could not update the post' }
    return { success: true }
  }

  return <ItemEditForm fields={fields} initialData={initialData} onSubmit={updatePost} />
}
```

`serializeItemForForm` reads the row itself and returns `null` for a row that does
not exist and for one this session may not read, so the `notFound()` branch covers
both. The same is true of
`update()`'s `null`.

The form sends only the fields you changed. A successful save says "Saved." until
the next edit; Save with nothing changed says "No changes to save." and calls
`onUnchanged` instead of `onSubmit`. A handler that throws gets the same message as
on the create form.

**Props:**

- `fields` - The serialised field configs, from `serializeFieldConfigs(context, listKey, 'update')`
- `initialData` - The values the form opens with, from `serializeItemForForm(context, listKey, id)` on the server. The form does not run a field's `ui.valueForClientSerialization` itself
- `onSubmit` - `(data) => Promise<{ success: boolean; error?: string }>`
- `onCancel?` - Called when the cancel button is pressed
- `onUnchanged?` - Called instead of `onSubmit` when Save is pressed with nothing changed
- `relationshipData?` - Pre-fetched `{ id, label }` options per relationship field
- `submitLabel?`, `cancelLabel?`, `basePath?` - Button text and the admin base path for links
- `className?`, `classNames?` - Root class and per-part `data-slot` class overrides

### ListTable

A standalone table component for displaying lists of items.

`ListTable` renders rows you have already read. It takes no list key and no
context — you compose the read, and you tell the table how to render each column
with `fieldTypes`, a map from column name to field type name.

```tsx
// app/posts/page.tsx
import { ListTable } from '@opensaas/stack-ui/standalone'
import { getContext } from '@/.opensaas/context'

export default async function PostsPage() {
  const context = await getContext()

  const posts = await context.db.Post.orderBy({ createdAt: 'desc' }).limit(20).all()

  return (
    <div>
      <h1>Posts</h1>
      <ListTable
        items={posts}
        fieldTypes={{ title: 'text', status: 'select', createdAt: 'timestamp' }}
        columns={['title', 'status', 'createdAt']}
        sortable
        emptyMessage="No posts yet."
      />
    </div>
  )
}
```

A denied read is an empty array, so the table shows `emptyMessage` rather than
failing. Sorting is on by default and sorts the rows you passed, by value for
numbers, by time for timestamps and calendar days, and as text otherwise, with
empty values last in either direction. With `onRowClick`, each row can be tabbed to
and opened with Enter. Columns are keys of the row objects you pass, which need not be list
fields — map a relation onto a scalar of its own (`authorName`) and give it a
`fieldTypes` entry, or declare the relation in `relationshipRefs`.

**Props:**

- `items` - The rows to render
- `fieldTypes` - Field type per column (`{ title: 'text', status: 'select' }`), which decides how each cell renders
- `columns?` - Which columns to show, in order (defaults to the `fieldTypes` keys, curated by `fields`)
- `relationshipRefs?` - `ref` string per relationship column, e.g. `{ author: 'User.posts' }`
- `fieldOptions?` - Select options per column, so a `select` column resolves its label and badge variant
- `fields?` - Serialised field configs, used only to honour `ui.listView.defaultColumn` when `columns` is absent
- `onRowClick?`, `renderActions?` - Row click handler, and a per-row actions cell
- `sortable?`, `emptyMessage?`, `basePath?` - Client-side column sorting (default `true`), empty-state text, admin base path for links
- `className?`, `classNames?` - Root class and per-part `data-slot` class overrides

### SearchBar

A search input with button for filtering list views.

```tsx
import { SearchBar } from '@opensaas/stack-ui/standalone'

export default function SearchPage() {
  return (
    <SearchBar
      placeholder="Search posts..."
      onSearch={(query) => {
        console.log('Searching for:', query)
      }}
    />
  )
}
```

Without `onSearch`, it navigates to the current path with `?search=…`, keeping the
page's other parameters and dropping `page` so results start at the first page.
The ✕ clears the box and searches for nothing: `onSearch('')`, or the URL without
`search`.

**Props:**

- `placeholder?` - Placeholder text for the search input
- `onSearch?` - Called with the trimmed text on submit, and with `''` when cleared
- `onClear?` - Also called when the ✕ clears the box
- `defaultValue?`, `searchLabel?` - The starting text, and the button and input label

### DeleteButton

A button with confirmation dialog for deleting items.

The button owns the confirmation dialog and the error banner; it does not own the
delete. `onDelete` takes no arguments — it closes over whatever row you are
deleting — and its result decides whether the dialog closes or shows an error.

```tsx
// app/posts/[id]/page.tsx
import { DeleteButton } from '@opensaas/stack-ui/standalone'
import { getContext } from '@/.opensaas/context'

export default async function PostActions({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  async function deletePost() {
    'use server'
    const context = await getContext()
    const removed = await context.db.Post.delete({ where: { id } })
    if (!removed) return { success: false, error: 'Could not delete the post' }
    return { success: true }
  }

  return (
    <DeleteButton
      onDelete={deletePost}
      itemName="post"
      confirmMessage="This will permanently delete the post and all its comments."
      buttonVariant="destructive"
    />
  )
}
```

`delete()` answers `null` for a row that is gone and for one this session may not
delete — indistinguishable by design — so a single falsy branch covers both.

**Props:**

- `onDelete` - `() => Promise<{ success: boolean; error?: string }>`; `success: false` keeps the dialog open and shows `error`
- `itemName?` - Used in the default confirmation copy ("Delete post") and in the message when the server cannot be reached
- `confirmTitle?`, `confirmMessage?`, `confirmLabel?`, `cancelLabel?`, `buttonLabel?` - Override the dialog and trigger text
- `variant?` - `'danger'` (default) or `'warning'`, the dialog's tone
- `buttonVariant?`, `size?`, `disabled?` - Trigger button styling and state
- `className?`, `classNames?` - Root class and per-part `data-slot` class overrides

## Field Components

Field components are used internally by forms but can also be used directly for custom UIs.

### Available Field Components

- `TextField` - Text input for string fields
- `IntegerField` - Number input for integer fields
- `DecimalField` - Text input for `decimal` fields (reads and writes numeric text, never a JS `number` or `Decimal`)
- `CheckboxField` - Checkbox for boolean fields
- `SelectField` - Dropdown for enum fields
- `TimestampField` - Date/time picker for timestamp fields
- `CalendarDayField` - Date-only picker for `calendarDay` fields (reads and writes `YYYY-MM-DD`, never timezone-shifted)
- `PasswordField` - Password input (hidden by default)
- `RelationshipField` - Combobox for relationship fields

### Field Component Props

All field components share a common set of props:

```typescript
type FieldComponentProps = {
  name: string
  id?: string
  value: unknown
  onChange: (value: unknown) => void
  label: string
  error?: string
  disabled?: boolean
  required?: boolean
  nullable?: boolean
  mode?: 'read' | 'edit'
}
```

`value` and `onChange` are `unknown` on the shared type because each field type
narrows them differently — a `TextField` takes a `string`, an `IntegerField` a
`number`. A concrete component declares its own narrowed props and receives any
extra keys the field's `ui` options carry. `FieldComponentProps` is exported
from `@opensaas/stack-ui`.

A field holding input it can't commit calls `useFieldValidity(name, invalid, focusTarget)`, exported from `@opensaas/stack-ui` and `@opensaas/stack-ui/fields`, and the item forms refuse to submit until it clears. See the custom fields how-to.

Every item form sets `noValidate` and reads the browser's constraint check itself, so a failed submit puts the message on the field through its `error` prop and focuses the first field with an error, in declaration order.

### Example Usage

A `SelectField` clears to `null` rather than to an empty string, so its state has
to admit `null` — `useState('draft')` infers `string` and rejects the handler.

```tsx
import { TextField, SelectField } from '@opensaas/stack-ui/fields'
import { useState } from 'react'

export default function CustomForm() {
  const [title, setTitle] = useState('')
  const [status, setStatus] = useState<string | null>('draft')

  return (
    <form>
      <TextField name="title" value={title} onChange={setTitle} label="Title" required />

      <SelectField
        name="status"
        value={status}
        onChange={setStatus}
        label="Status"
        options={[
          { label: 'Draft', value: 'draft' },
          { label: 'Published', value: 'published' },
        ]}
      />
    </form>
  )
}
```

## Primitives

Low-level shadcn/ui components for building custom interfaces.

### Available Primitives

**Form Controls:**

- `Input` - Text input
- `Textarea` - Multi-line text input
- `Label` - Form label
- `Button` - Button component
- `Checkbox` - Checkbox input
- `Select` - Dropdown select with full component set (SelectTrigger, SelectContent, SelectItem, etc.)
- `Combobox` - Searchable select with autocomplete

**Layout:**

- `Card`, `CardHeader`, `CardContent`, `CardFooter` - Card components
- `Dialog`, `DialogContent`, `DialogHeader`, `DialogFooter` - Modal dialogs
- `Popover`, `PopoverTrigger`, `PopoverContent` - Popover components
- `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuItem`,
  `DropdownMenuCheckboxItem`, `DropdownMenuRadioGroup`, `DropdownMenuRadioItem`,
  `DropdownMenuLabel`, `DropdownMenuSeparator` and the submenu parts - Menus on
  Radix's dropdown menu, keyboard-navigable, with a `dropdown-menu-*`
  `data-slot` on the rendered parts (trigger, content, items, label, shortcut,
  separator and submenu trigger and content). `DropdownMenuItem` takes `destructive`

**Data Display:**

- `Table`, `TableHeader`, `TableBody`, `TableRow`, `TableCell` - Table components

**Date/Time:**

- `Calendar` - Calendar component
- `TimePicker` - Time picker component
- `DateTimePicker` - Combined date and time picker

### Example Usage

```tsx
import { Card, CardHeader, CardContent, Button, Input } from '@opensaas/stack-ui/primitives'

export default function CustomCard() {
  return (
    <Card>
      <CardHeader>
        <h2>Custom Form</h2>
      </CardHeader>
      <CardContent>
        <Input placeholder="Enter text..." />
        <Button>Submit</Button>
      </CardContent>
    </Card>
  )
}
```

## Customizing Field Components

The UI package uses a component registry pattern that allows you to customize how fields are rendered.

### Global Registration

Register a component globally to use it across multiple fields:

<!-- doc-check: excuses="TS2307 './components/ColorPickerField'" reason="the reader's own files, the generated bundle and Next.js or Prisma modules, which only exist in a generated app" -->

```typescript
// lib/register-fields.ts
'use client'

import { registerFieldComponent } from '@opensaas/stack-ui/fields'
import { ColorPickerField } from './components/ColorPickerField'

registerFieldComponent('color', ColorPickerField)
```

Then use it in your config:

```typescript
// opensaas.config.ts
import { config, list } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'

export default config({
  db: { provider: 'postgresql' },
  lists: {
    Theme: list({
      fields: {
        primaryColor: text({ ui: { fieldType: 'color' } }),
        secondaryColor: text({ ui: { fieldType: 'color' } }),
      },
    }),
  },
})
```

### Per-Field Override

Pass a component directly for one-off customization:

<!-- doc-check: excuses="TS2307 './components/SlugField'" reason="the reader's own component" -->

```typescript
// opensaas.config.ts
import { config, list } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'
import { SlugField } from './components/SlugField'

export default config({
  db: { provider: 'postgresql' },
  lists: {
    Post: list({
      fields: {
        slug: text({ ui: { component: SlugField } }),
      },
    }),
  },
})
```

### Component Resolution Priority

The `FieldRenderer` resolves components in the following order:

1. `field.ui.component` - Per-field override (highest priority)
2. `field.ui.fieldType` - Global registry lookup by custom type
3. `field.type` - Default registry lookup by field type

## Server Utilities

The `@opensaas/stack-ui/server` export provides TypeScript types for server action integration.

### ServerActionInput

`ServerActionInput` is the type for the props passed to your server action wrapper. Import it to type the `serverAction` function you pass to `<AdminUI />`.

<!-- doc-check: excuses="TS2307 '@/lib/auth'" reason="the reader's own files, the generated bundle and Next.js or Prisma modules, which only exist in a generated app" -->

```typescript
import type { ServerActionInput } from '@opensaas/stack-ui/server'
import { getContext } from '@/.opensaas/context'
import { getSession } from '@/lib/auth'

async function serverAction(props: ServerActionInput) {
  'use server'
  const session = await getSession()
  const context = await getContext(session ?? undefined)
  return context.serverAction(props)
}
```

There is no `getAdminContext` helper in this package. The host application is responsible for resolving the session and constructing the context using `getContext` from the generated `.opensaas/context` module.

### serializeFieldConfigs

`serializeFieldConfigs(context, listKey, purpose?, item?)` returns a list's field configs in the client-safe shape the standalone forms take, resolved for the session `context` carries. It is the only way field configs leave the server: there is no form of it that skips the session.

<!-- doc-check: excuses="session, post" reason="names the surrounding prose supplies" -->

```typescript
import { serializeFieldConfigs } from '@opensaas/stack-ui/server'
import { getContext } from '@/.opensaas/context'

const context = await getContext(session)
const createFields = await serializeFieldConfigs(context, 'Post', 'create')
const editFields = await serializeFieldConfigs(context, 'Post', 'update', post)
```

It reads the session's Session vocabulary for the list:

- A field the session can never read is withheld. On a `'create'` or `'update'` form, a field it may write but never read stays and is not required. An `'update'` form shows "You can't view this value" for it, with a **Replace** button.
- A field the session can never write for `purpose` carries `readOnly: true`, and the form renders it as a value rather than a control. A rule that reads the row (`item?.ownerId === session.userId`) is row-dependent and keeps the field editable; the write itself still decides.
- `item` is the stored record an `'update'` form edits. Pass it and each row-dependent write rule is answered for the row with its `id`, against that row as stored, as the update decides it, so a field the rule denies there carries `readOnly: true` too. A row-dependent `read` rule keeps its field: Field Visibility applies it on the read that produced the form's values. It is ignored for `'create'` and `'display'`.
- `purpose` is `'create'`, `'update'` or `'display'` (the default). `'display'` withholds every never-readable field and marks read-only a field the session can write on neither operation.

A `listKey` the context's config does not declare throws `SessionVocabularyUnavailableError`.

### serializeItemForForm

`serializeItemForForm(context, listKey, id, purpose?)` prepares one record as `ItemEditForm`'s `initialData`. It takes the record's `id`, not the record: it reads the row itself through the session's own secured surface, so Field Visibility applies every `read` rule, one that depends on the row included, and a row from `context.unsafe`, a `sudo()` read or a hand-built object has no way in. It then applies each field's `ui.valueForClientSerialization` (a `password()` field becomes `{ isSet }`), leaves out every field `serializeFieldConfigs(context, listKey, purpose)` withholds, and reduces a to-one relationship to its related id. `purpose` defaults to `'update'`.

On an `'update'`, a value the session may not read arrives as `{ hiddenFromSession: true }`, which says nothing about whether the field holds anything. The form shows "You can't view this value" there, with a **Replace** button when the session may write the field, and never submits the marker, so a save that leaves it alone keeps the stored value. If you read `initialData` yourself, test a value with `isHiddenValue` from `@opensaas/stack-ui/server`.

The access that applies is that of the context you pass: pass `context.sudo()` and the row is read as sudo.

A to-many relationship is not prefilled: the serialiser does not read its children, so the standalone form shows it empty and read-only even when the row has children. Render to-many edges yourself, or use the admin's item view.

On a singleton list, pass the singleton's own id. The row is read through `get()`, but the serialiser never creates it: a singleton with no stored row answers `null`.

`id` is parsed against the list's `db.idField`, the same boundary coercion an admin URL segment goes through, so a string from route params works for an `int autoincrement` list too. It returns `null` when the session may not read the row, when no row has that id, and when the id is not one the list's key type can hold. Branch on it as you would on `first()`.

<!-- doc-check: excuses="TS2307 'next/navigation', id, TS2345" reason="Next.js is not present in this repo, so `notFound()` does not narrow `initialData`; `id` is supplied by the surrounding prose" -->

```typescript
import { notFound } from 'next/navigation'
import { serializeFieldConfigs, serializeItemForForm } from '@opensaas/stack-ui/server'

const initialData = await serializeItemForForm(context, 'Post', id)
if (initialData === null) notFound()
const fields = await serializeFieldConfigs(context, 'Post', 'update', initialData)
```

It throws `SessionVocabularyUnavailableError` for a list the config does not declare.

## Styling

The UI package includes Tailwind CSS v4 styles. Import them in your root layout:

```tsx
// app/layout.tsx
import '@opensaas/stack-ui/styles'

export default function RootLayout({ children }) {
  return (
    <html>
      <body>{children}</body>
    </html>
  )
}
```

### Custom Theming

The UI package is themed through a single set of named CSS custom property
tokens (`--color-*`, `--font-*`, `--radius`, `--shadow-*`) defined once in the
package stylesheet. You override them from `opensaas.config.ts` (`ui.theme`) or
from your own stylesheet — both layers write to the same tokens. Values are any
valid CSS colour/length string:

<!-- doc-check: excuses="TS2345" reason="a fragment of the app the prose describes" -->

```typescript
// opensaas.config.ts
export default config({
  // ...
  ui: {
    theme: {
      preset: 'modern', // 'modern' | 'classic' | 'neon'
      colors: { primary: 'oklch(0.55 0.2 264)' },
      darkColors: { primary: 'oklch(0.62 0.19 264)' },
      radius: 0.5,
    },
  },
})
```

Dark mode is driven by a `data-theme` attribute on `<html>` (with a `ThemeToggle`
and `ThemeScript` for user control), and component design is customizable through
a tokens → `classNames` → `data-slot` → composition ladder.

See the [Theming guide](/docs/how-to/theming) for the full token vocabulary,
override paths, dark mode, and the customization ladder, and the
[Theme Presets gallery](/docs/how-to/theme-presets) for `modern` / `classic` /
`neon` in light and dark.

## Type Safety

All components are fully typed with TypeScript:

- Context types are inferred from your Prisma client
- Field props are typed based on field config
- Form data is validated with react-hook-form + Zod

## Performance

The UI package is optimized for performance:

- Server components by default (AdminUI, standalone components)
- Client components only where needed (forms, interactive elements)
- Minimal client-side JavaScript
- Data fetching on the server reduces bundle size

## Examples

### Custom Dashboard

Build a custom dashboard using standalone components. One page does the reading
and the writing; the components render what it hands them.

```tsx
// app/dashboard/page.tsx
import { ListTable, ItemCreateForm } from '@opensaas/stack-ui/standalone'
import { Card, CardHeader, CardContent } from '@opensaas/stack-ui/primitives'
import { serializeFieldConfigs } from '@opensaas/stack-ui/server'
import { getContext } from '@/.opensaas/context'
import type { PostCreateInput } from '@/.opensaas/types'

export default async function CustomDashboard() {
  const context = await getContext()
  const fields = await serializeFieldConfigs(context, 'Post', 'create')

  const posts = await context.db.Post.orderBy({ createdAt: 'desc' }).limit(10).all()

  async function createPost(data: PostCreateInput) {
    'use server'
    const context = await getContext()
    const post = await context.db.Post.create({ data })
    if (!post) return { success: false, error: 'Could not create the post' }
    return { success: true }
  }

  return (
    <div className="grid gap-4 p-4">
      <Card>
        <CardHeader>
          <h2>Recent Posts</h2>
        </CardHeader>
        <CardContent>
          <ListTable
            items={posts}
            fieldTypes={{ title: 'text', status: 'select', createdAt: 'timestamp' }}
            columns={['title', 'status', 'createdAt']}
            emptyMessage="No posts yet."
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <h2>Create New Post</h2>
        </CardHeader>
        <CardContent>
          <ItemCreateForm<PostCreateInput> fields={fields} onSubmit={createPost} />
        </CardContent>
      </Card>
    </div>
  )
}
```

### Custom Field Component

Create a custom field component:

```tsx
// components/ColorPickerField.tsx
'use client'

import type { FieldComponentProps } from '@opensaas/stack-ui/fields'

export function ColorPickerField({
  name,
  value,
  onChange,
  label,
  error,
  required,
}: FieldComponentProps) {
  return (
    <div>
      <label>
        {label}
        {required && <span className="text-red-500">*</span>}
      </label>
      <input
        type="color"
        name={name}
        value={typeof value === 'string' ? value : '#000000'}
        onChange={(e) => onChange(e.target.value)}
      />
      {error && <p className="text-red-500">{error}</p>}
    </div>
  )
}
```

Then register it:

<!-- doc-check: excuses="TS2307 '@/components/ColorPickerField'" reason="the reader's own files, the generated bundle and Next.js or Prisma modules, which only exist in a generated app" -->

```typescript
// lib/register-fields.ts
'use client'

import { registerFieldComponent } from '@opensaas/stack-ui/fields'
import { ColorPickerField } from '@/components/ColorPickerField'

registerFieldComponent('color', ColorPickerField)
```

## Related Packages

- `@opensaas/stack-core` - Core configuration and access control
- `@opensaas/stack-auth` - Authentication with Better-auth
- `@opensaas/stack-tiptap` - Rich text editor field type

## See Also

- [Composability guide](/docs/how-to/composability) - Building custom admin surfaces from these pieces
- [Custom fields guide](/docs/how-to/custom-fields) - Writing your own field components
- [Config API reference](/docs/reference/config-api) - Config and field types
- [Custom Field Example](https://github.com/OpenSaasAU/stack/tree/main/examples/custom-field) - Complete example of custom field components
- [Composable Dashboard Example](https://github.com/OpenSaasAU/stack/tree/main/examples/composable-dashboard) - Using standalone components
