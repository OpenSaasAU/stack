# @opensaas/stack-ui

## 0.52.0

### Patch Changes

- Updated dependencies []:
  - @opensaas/stack-core@0.52.0

## 0.51.1

No changes in this release.

## 0.51.0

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

- [#3048](https://github.com/OpenSaasAU/stack/pull/3048) [`9bb03f7`](https://github.com/OpenSaasAU/stack/commit/9bb03f785b219711ba631cfdd92bc2d18ea06040) Thanks [@borisno2](https://github.com/borisno2)! - `select()` takes options declared `as const`, so a field and a scenario table can share one constant.
  `checkRoutes` checks a declared route nested more than five relations deep.
- Updated dependencies [[`586cc6f`](https://github.com/OpenSaasAU/stack/commit/586cc6f684cc8caa50f6fbbad29a6dbcf26fc592), [`9bb03f7`](https://github.com/OpenSaasAU/stack/commit/9bb03f785b219711ba631cfdd92bc2d18ea06040), [`c3207b6`](https://github.com/OpenSaasAU/stack/commit/c3207b693861b7041ee93111d4a0206d69484dd3), [`632e2c5`](https://github.com/OpenSaasAU/stack/commit/632e2c5036977e1830e40054801813d086ee78db), [`d44be55`](https://github.com/OpenSaasAU/stack/commit/d44be55625547af7a1c874e8af6039770f4a7cca), [`3c3985e`](https://github.com/OpenSaasAU/stack/commit/3c3985e5d6ce40e90397b3f202b33f4770acec69)]:
  - @opensaas/stack-core@0.50.0

## 0.49.0

### Patch Changes

- [#3040](https://github.com/OpenSaasAU/stack/pull/3040) [`eb6a3db`](https://github.com/OpenSaasAU/stack/commit/eb6a3db08d9e834575f5c4a4943e5838674abd96) Thanks [@borisno2](https://github.com/borisno2)! - A bulk delete that empties the last page of a list keeps its "N of M deleted" report

  The server answers with an earlier page when the page in the URL no longer exists, and the list took that for the person moving to another page, so the report vanished as the table refreshed. `ListViewClient` takes an optional `requestedPage`, the page the URL asks for, and clears the report only when that changes. `AdminUI` passes it for you.

- Updated dependencies [[`fc7243c`](https://github.com/OpenSaasAU/stack/commit/fc7243c9ec91d1753bade0b8675118826fadfe55), [`90e52d5`](https://github.com/OpenSaasAU/stack/commit/90e52d5062d9cd580e73714e40d974fc89518b7e), [`0e394fe`](https://github.com/OpenSaasAU/stack/commit/0e394feb98db5f72bb4ccf62344ab6bcdbb1cfdd), [`1fd0612`](https://github.com/OpenSaasAU/stack/commit/1fd0612abf3a9651ef5730650bdd23ef5a3b1568)]:
  - @opensaas/stack-core@0.49.0

## 0.48.0

### Patch Changes

- [#3019](https://github.com/OpenSaasAU/stack/pull/3019) [`ef6fb1d`](https://github.com/OpenSaasAU/stack/commit/ef6fb1d17d43725cbad95fcc30914db8d0f227fd) Thanks [@borisno2](https://github.com/borisno2)! - Correct the access control guide: a field's `read` rule can ask past the session with `elevate(context)`, so it may safely grant when a related row is absent

- [#3003](https://github.com/OpenSaasAU/stack/pull/3003) [`8e74439`](https://github.com/OpenSaasAU/stack/commit/8e744393840fb829fea19ea4614b47218a94931b) Thanks [@borisno2](https://github.com/borisno2)! - Document that removing a row across a junction list deletes the junction row by default, and test seven admin behaviours that had no test

- [#3015](https://github.com/OpenSaasAU/stack/pull/3015) [`59dc97f`](https://github.com/OpenSaasAU/stack/commit/59dc97f961dcb21a9c999c46ba830d4c47cbbf3a) Thanks [@borisno2](https://github.com/borisno2)! - Correct the hooks guide: transaction-boundary hooks run for the one list a write names, since nested writes no longer exist, and a field the caller may not write throws a `ValidationError` instead of answering `null`

- [#3014](https://github.com/OpenSaasAU/stack/pull/3014) [`9ee71c0`](https://github.com/OpenSaasAU/stack/commit/9ee71c076d27333d8fb5b686060dde3ebd6fd22d) Thanks [@borisno2](https://github.com/borisno2)! - Correct the row lock documentation: a row read with `.forUpdate()` carries its current values, so a capacity check can use the locked row
- Updated dependencies [[`a390dba`](https://github.com/OpenSaasAU/stack/commit/a390dba41bbc6a5e0ad9e5a9840bec8d52e09c8d), [`ef6fb1d`](https://github.com/OpenSaasAU/stack/commit/ef6fb1d17d43725cbad95fcc30914db8d0f227fd), [`8e74439`](https://github.com/OpenSaasAU/stack/commit/8e744393840fb829fea19ea4614b47218a94931b), [`59dc97f`](https://github.com/OpenSaasAU/stack/commit/59dc97f961dcb21a9c999c46ba830d4c47cbbf3a), [`9ee71c0`](https://github.com/OpenSaasAU/stack/commit/9ee71c076d27333d8fb5b686060dde3ebd6fd22d)]:
  - @opensaas/stack-core@0.48.0

## 0.47.0

### Patch Changes

- Updated dependencies [[`c1dc93f`](https://github.com/OpenSaasAU/stack/commit/c1dc93f2652fea9535305730f64e92ce8d6dec17)]:
  - @opensaas/stack-core@0.47.0

## 0.46.0

### Patch Changes

- Updated dependencies [[`6c33784`](https://github.com/OpenSaasAU/stack/commit/6c33784814d8d180bd56b6a790d1d57cd508bb77)]:
  - @opensaas/stack-core@0.46.0

## 0.45.0

### Patch Changes

- Updated dependencies [[`dc8511c`](https://github.com/OpenSaasAU/stack/commit/dc8511cd757c941df2ff1e5022146fa878dff446), [`70878c5`](https://github.com/OpenSaasAU/stack/commit/70878c545fa461eb9e0ea29428c655b66914c074)]:
  - @opensaas/stack-core@0.45.0

## 0.44.2

No changes in this release.

## 0.44.1

No changes in this release.

## 0.44.0

### Minor Changes

- [#2841](https://github.com/OpenSaasAU/stack/pull/2841) [`28ff927`](https://github.com/OpenSaasAU/stack/commit/28ff9277f97110193d389d62eeb29111a272838c) Thanks [@borisno2](https://github.com/borisno2)! - The Admin UI runs on 0.44's secured surface, and shows a session only what its access rules allow. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

  **Breaking**

  - `ItemCreateForm` and `ItemEditForm` take the result of `serializeFieldConfigs(context, listKey, operation)`, and an edit form's values come from `serializeItemForForm(context, listKey, id)`. Both are on `@opensaas/stack-ui/server`, and neither sends the browser a value the session may not read.
  - `queryToState`, `stateToQuery`, `FilterRow` and `FilterBuilderState` are gone. Use core's `parseFilterQuery` and `serializeFilterQuery`. `FilterBuilder` is one filter bar, so its old row slots and `classNames` keys are gone too.
  - A built-in field's control no longer has `id` equal to its name. Select it with `[name="title"]`.
  - **Save** stays on the item. **Save and close** returns to the list.
  - The Sign Out control renders only when `AdminUI` is given `onSignOut`.
  - Client modules import from the client-safe subpaths, such as `@opensaas/stack-ui/fields` and `@opensaas/stack-ui/cells`, never from the package root.

  **New in lists**

  - Preset views, Row actions, a column picker, density, page sizes, a sort menu, and cards in place of the table on phones.
  - The filter bar suggests fields, values and records as you type, and adds "is not", "is any of", "between", "is empty", OR groups and date presets. Column headers and values filter from the table.
  - Bulk actions run in one transaction and say when they changed fewer records than asked.

  **New on item pages**

  - A warning before unsaved edits are lost, and a side-by-side choice when someone else changed the same field, also when editing a table cell in place.
  - A value the session may not read says so instead of looking empty.
  - To-many tables page in place, link only unlinked records, undo an unlink, and decide editing row by row.

  **New throughout**

  - `ui.brand`, plural list names, page titles through `adminMetadata`, a CSP `nonce` on `AdminUI`, and `signInHref` for a session that ended.
  - Keyboard and screen reader support across pickers, tables, dialogs and form errors, and a layout for phones.
  - A custom field gets `id` and `nullable`, `describeField` ties its label and error, and `useFieldValidity` blocks submit while its input is invalid.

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

- [#2957](https://github.com/OpenSaasAU/stack/pull/2957) [`f79a850`](https://github.com/OpenSaasAU/stack/commit/f79a8505462edba58cfafbe24097e4c9bb62d083) Thanks [@borisno2](https://github.com/borisno2)! - Add `adminMetadata`, which gives each admin page its own document title

  ```tsx
  export async function generateMetadata({ params }: AdminPageProps) {
    const { admin } = await params
    return adminMetadata({ config: await config, params: admin })
  }
  ```

  Titles read "Posts - Acme Console", "New Post - Acme Console" and "Edit Post - Acme Console", with the app's name from `ui.brand.name`.

- [#2961](https://github.com/OpenSaasAU/stack/pull/2961) [`b084c54`](https://github.com/OpenSaasAU/stack/commit/b084c543215556f4a30ff148bd17bad939ff2c3a) Thanks [@borisno2](https://github.com/borisno2)! - Move to Prisma ORM 8.0.0-rc.30 and Prisma CLI 8.0.0-rc.46

  Install the matching versions, run `pnpm generate`, and commit the result. Deploy every pending migration with your current release first, then sign each existing database once after `prisma db migrate`:

      prisma db migrate
      prisma db sign --no-advance-ref

  With pgvector, the generated contract now declares the Postgres extension and `migrations/pgvector/` goes away. An app that has migrations adds one line to its first vector migration. The deploy guide has the steps.

  `postgresExtension` on a `db.extensions` entry names the Postgres extension a pack needs, or the schema to install it in.

  A `db.extensions` name may no longer be `autoincrement`, `extension`, `now`, `postgres15`, `postgresDriver` or `sql`, because the generated contract imports those names.

- [#2957](https://github.com/OpenSaasAU/stack/pull/2957) [`f79a850`](https://github.com/OpenSaasAU/stack/commit/f79a8505462edba58cfafbe24097e4c9bb62d083) Thanks [@borisno2](https://github.com/borisno2)! - Add `ui.itemView.fieldMode: 'read'`, and leave out related tables a session can never query

  Use it for a field a hook, a default or `ownedBy` fills in. The item page shows its value with no control, and the create form leaves it out:

  ```typescript
  author: relationship({ ref: 'User.posts', ui: { itemView: { fieldMode: 'read' } } })
  ```

  An item page no longer shows a table for a related list whose `query` rule always refuses the session.

### Patch Changes

- [#2957](https://github.com/OpenSaasAU/stack/pull/2957) [`f79a850`](https://github.com/OpenSaasAU/stack/commit/f79a8505462edba58cfafbe24097e4c9bb62d083) Thanks [@borisno2](https://github.com/borisno2)! - Keep a list's title readable and its Actions column in view at 1280px, make row checkboxes 24px targets, and give tinted text enough contrast.

- [#2957](https://github.com/OpenSaasAU/stack/pull/2957) [`f79a850`](https://github.com/OpenSaasAU/stack/commit/f79a8505462edba58cfafbe24097e4c9bb62d083) Thanks [@borisno2](https://github.com/borisno2)! - Stop marking a related record as "Hidden" when it is empty or was not asked for.

## 0.44.0-alpha.24

### Minor Changes

- [#2916](https://github.com/OpenSaasAU/stack/pull/2916) [`fb16506`](https://github.com/OpenSaasAU/stack/commit/fb165061643859a69b8a623f12609e9c4f944ece) Thanks [@borisno2](https://github.com/borisno2)! - The admin no longer shows a value the session may not read as if it were empty ([#2887](https://github.com/OpenSaasAU/stack/issues/2887)).

  In an edit form the field says "You can't view this value". When the session may write it, a **Replace** button opens the control, and a save that leaves it alone keeps the stored value. In list views and relationship tables a denied cell reads "Hidden" instead of "-".

  `serializeItemForForm` now sends `{ hiddenFromSession: true }` for such a value on an `'update'`, where it used to leave the key out. `ItemEditForm` handles it. If you read the result yourself, check with `isHiddenValue`:

  ```typescript
  import { isHiddenValue, serializeItemForForm } from '@opensaas/stack-ui/server'

  const values = await serializeItemForForm(context, 'Post', id)
  const canSeeNotes = values !== null && !isHiddenValue(values.notes)
  ```

### Patch Changes

- [#2863](https://github.com/OpenSaasAU/stack/pull/2863) [`b122540`](https://github.com/OpenSaasAU/stack/commit/b12254052117ba51c5519643d44dc829849904a1) Thanks [@borisno2](https://github.com/borisno2)! - Keyboard focus no longer drops to the page after an and/or switch, a filter removal, clearing the selection, or an inline cell edit closed with Enter or Escape.

- [#2913](https://github.com/OpenSaasAU/stack/pull/2913) [`1d6964b`](https://github.com/OpenSaasAU/stack/commit/1d6964bc64f7d48b93407fd9bed334091cfa7589) Thanks [@borisno2](https://github.com/borisno2)! - Point package guidance and TSDoc at the docs that now hold each subject instead of the root CLAUDE.md

## 0.44.0-alpha.23

### Minor Changes

- [#2847](https://github.com/OpenSaasAU/stack/pull/2847) [`55f1c14`](https://github.com/OpenSaasAU/stack/commit/55f1c1455512654136c217fb43fd988a73f636e8) Thanks [@borisno2](https://github.com/borisno2)! - Add `ui.itemView.fieldMode: 'hidden'` to every field, which leaves the field off the admin item (edit) page and out of what that page sends the browser

  Use it for a field that is too large or too internal to render, without denying anyone read access to it:

  ```typescript
  fields: {
    nodes: json({ ui: { itemView: { fieldMode: 'hidden' } } }),
  }
  ```

  The value never reaches the browser on the item page. The create form and list tables are unchanged, and `context.db`, MCP and procedures still return the field to every session its `access.read` allows.

### Patch Changes

- [#2843](https://github.com/OpenSaasAU/stack/pull/2843) [`14a355a`](https://github.com/OpenSaasAU/stack/commit/14a355a8778bfa0b54169e2bbbfc2f5eaebea7d2) Thanks [@borisno2](https://github.com/borisno2)! - Admin no longer reveals field names the session can never read: `ui.itemView` stays on the server, an unreadable relationship's foreign key leaves the edit form, and a denied field, an unknown field, a query-denied list and an unknown list each get the same answer from the admin's actions ([#2503](https://github.com/OpenSaasAU/stack/issues/2503))

- [#2843](https://github.com/OpenSaasAU/stack/pull/2843) [`14a355a`](https://github.com/OpenSaasAU/stack/commit/14a355a8778bfa0b54169e2bbbfc2f5eaebea7d2) Thanks [@borisno2](https://github.com/borisno2)! - Calendar days move with the arrow keys, long text cells clamp, focus lands on the table instead of the page when its control or a confirm dialog goes, Replace is named by its visible text, and a remounted password field keeps what it shows and sends in step and never sends `$undefined` ([#2223](https://github.com/OpenSaasAU/stack/issues/2223), [#2225](https://github.com/OpenSaasAU/stack/issues/2225), [#2216](https://github.com/OpenSaasAU/stack/issues/2216), [#2574](https://github.com/OpenSaasAU/stack/issues/2574))

- [#2846](https://github.com/OpenSaasAU/stack/pull/2846) [`1ba766a`](https://github.com/OpenSaasAU/stack/commit/1ba766ab578e6a134c68e9b73df041b47f7c9e56) Thanks [@borisno2](https://github.com/borisno2)! - The admin list keeps your column choice per list, sorts empty values last on both directions, shows busy while sorting or paging, words a no-results filter plainly, warns in development when a preset's search doesn't parse, and ships the enter/exit animation utilities its menus use ([#2311](https://github.com/OpenSaasAU/stack/issues/2311))

- [#2842](https://github.com/OpenSaasAU/stack/pull/2842) [`d5ae6a5`](https://github.com/OpenSaasAU/stack/commit/d5ae6a54d254163f2c2a3ee2b325a2a12b251ce7) Thanks [@borisno2](https://github.com/borisno2)! - The admin, storage's reference check and the type generator read foreign-key names, part columns and singleton status from the List member resolver, and a list with no `fields` no longer throws while its members are walked.

- [#1522](https://github.com/OpenSaasAU/stack/pull/1522) [`c322241`](https://github.com/OpenSaasAU/stack/commit/c322241a7a8a293ce6824df13dcb9765cd9479a2) Thanks [@borisno2](https://github.com/borisno2)! - Published tarballs drop source maps and test fixtures and include `CHANGELOG.md`, and the storage packages declare their MIT license.

- [#2853](https://github.com/OpenSaasAU/stack/pull/2853) [`5ed1a88`](https://github.com/OpenSaasAU/stack/commit/5ed1a8852b7951d54356f9add16971b6ba9382de) Thanks [@borisno2](https://github.com/borisno2)! - The admin UI reads foreign-key ownership, including the `invalid` reason, from core's list-member resolver instead of deciding it itself ([#2850](https://github.com/OpenSaasAU/stack/issues/2850))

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

- [#2825](https://github.com/OpenSaasAU/stack/pull/2825) [`776ac1c`](https://github.com/OpenSaasAU/stack/commit/776ac1c58fda0afbc84507442582c82e028fa806) Thanks [@dependabot](https://github.com/apps/dependabot)! - Move `@radix-ui/react-dialog` to 1.3.4 and `@radix-ui/react-select` to 2.4.4 alongside `@radix-ui/react-popover` 1.3.4, so all three share one focus and dismiss stack and a date or picker popover inside a drawer stays clickable and focusable.

## 0.44.0-alpha.20

No changes in this release.

## 0.44.0-alpha.19

No changes in this release.

## 0.44.0-alpha.18

No changes in this release.

## 0.44.0-alpha.17

### Minor Changes

- [#2785](https://github.com/OpenSaasAU/stack/pull/2785) [`f711bba`](https://github.com/OpenSaasAU/stack/commit/f711bba3550d867e6f9ff4e67ed6e5b66d0f37a9) Thanks [@borisno2](https://github.com/borisno2)! - The admin renders a relationship with invalid foreign-key ownership as a visible configuration error naming the list, field and reason, instead of a silently read-only control.

### Patch Changes

- [#2722](https://github.com/OpenSaasAU/stack/pull/2722) [`aec9776`](https://github.com/OpenSaasAU/stack/commit/aec9776bc911c48e82f1392ce1a3a58b7b4acd78) Thanks [@dependabot](https://github.com/apps/dependabot)! - Bump `@radix-ui/react-label` to 2.1.18.

## 0.44.0-alpha.16

No changes in this release.

## 0.44.0-alpha.15

### Patch Changes

- [#2728](https://github.com/OpenSaasAU/stack/pull/2728) [`778bbad`](https://github.com/OpenSaasAU/stack/commit/778bbad77fb79791992a17ba03569f0fe7489470) Thanks [@borisno2](https://github.com/borisno2)! - A list page past the last one now clamps to the last page instead of showing the empty state.

## 0.44.0-alpha.14

### Patch Changes

- [#2702](https://github.com/OpenSaasAU/stack/pull/2702) [`49c4c52`](https://github.com/OpenSaasAU/stack/commit/49c4c52d7cb0767785ba38e90db24cdb5324fd0b) Thanks [@borisno2](https://github.com/borisno2)! - Filter builder: regression tests pin that a to-many field offers only presence-count conditions and an empty row is not applied.

- [#2711](https://github.com/OpenSaasAU/stack/pull/2711) [`4020182`](https://github.com/OpenSaasAU/stack/commit/402018204c201f814d513e003aa45e5055ff0a35) Thanks [@borisno2](https://github.com/borisno2)! - A malformed item id now renders the in-shell "Item not found" page, like an unknown well-formed id, instead of Next's bare 404.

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

- [#2671](https://github.com/OpenSaasAU/stack/pull/2671) [`e3bbd94`](https://github.com/OpenSaasAU/stack/commit/e3bbd9438f494797400e5712b0eec3d7675d818d) Thanks [@borisno2](https://github.com/borisno2)! - Upgrade `@testing-library/jest-dom` to 8.x and drop the local Vitest `Assertion` augmentations.

## 0.44.0-alpha.9

### Patch Changes

- [#2650](https://github.com/OpenSaasAU/stack/pull/2650) [`765ec69`](https://github.com/OpenSaasAU/stack/commit/765ec69899f562f846846ded842d3ba583107b66) Thanks [@borisno2](https://github.com/borisno2)! - Narrow the stored row selection with a type guard instead of a cast.

## 0.44.0-alpha.8

### Minor Changes

- [#2590](https://github.com/OpenSaasAU/stack/pull/2590) [`fc7c981`](https://github.com/OpenSaasAU/stack/commit/fc7c981ae3f76e58bfed48095af10d402fd0dc26) Thanks [@borisno2](https://github.com/borisno2)! - The Relationship table resolves inline edit and removal per row

  A cell is editable only on rows the related list's row-dependent `update` rule allows, and the remove/disconnect control follows each row's `delete` (or `update`) answer. The answers come from one batched stored-row read per render, so the table and the edit form no longer disagree.

### Patch Changes

- [#2585](https://github.com/OpenSaasAU/stack/pull/2585) [`fa27141`](https://github.com/OpenSaasAU/stack/commit/fa271411ae0df550a1fd1a98f6977cd97ad68549) Thanks [@borisno2](https://github.com/borisno2)! - The admin's list and item reads now follow the Session vocabulary: a field whose read rule throws is left out of the read, and a relationship to a list whose `query` rule throws renders as unavailable, so a throwing rule no longer takes the list and related screens down.

  A to-many count over a list the session cannot query is now unknown (empty cell) rather than `0`.

- [#2599](https://github.com/OpenSaasAU/stack/pull/2599) [`5bb73d8`](https://github.com/OpenSaasAU/stack/commit/5bb73d8e7f4e36423ec475dd8473e26b73ba5179) Thanks [@borisno2](https://github.com/borisno2)! - The Filter builder keeps an open field draft and its hint when Enter is pressed on an invalid value, instead of turning it into a free-text search. "greater than", "at least", "less than" and "at most" now work as typed phrases.

- [#2604](https://github.com/OpenSaasAU/stack/pull/2604) [`65813a1`](https://github.com/OpenSaasAU/stack/commit/65813a1a14e3a97b7896f1ceacf99058f63e6778) Thanks [@borisno2](https://github.com/borisno2)! - Create forms start from each field's scalar `defaultValue` (so a checkbox default and a defaulted number or select show what will be saved), and emptying a non-nullable number field reports "<Field> is required" instead of "The database refused this operation".

- [#2612](https://github.com/OpenSaasAU/stack/pull/2612) [`9cf3359`](https://github.com/OpenSaasAU/stack/commit/9cf33598084e68dfeae447d822c562a22538c946) Thanks [@borisno2](https://github.com/borisno2)! - Keep table semantics for the admin list view's phone cards: explicit table roles, an accessible (clipped, not hidden) header row, and a presentational `data-label` pseudo-element.

- [#2587](https://github.com/OpenSaasAU/stack/pull/2587) [`1335a35`](https://github.com/OpenSaasAU/stack/commit/1335a35e029be56522c9db1a01f4936dcb042d7c) Thanks [@borisno2](https://github.com/borisno2)! - List cells for image, file and custom-fieldType JSON columns no longer show "Unsupported value".

- [#2640](https://github.com/OpenSaasAU/stack/pull/2640) [`18b7a2d`](https://github.com/OpenSaasAU/stack/commit/18b7a2dd51a66b552f4f6c81ce21ba668e979b52) Thanks [@borisno2](https://github.com/borisno2)! - Remove non-API source comments; behaviour is unchanged.

- [#2611](https://github.com/OpenSaasAU/stack/pull/2611) [`9d1917b`](https://github.com/OpenSaasAU/stack/commit/9d1917b05fff6601bad1e9d78d6255d0a84bc534) Thanks [@borisno2](https://github.com/borisno2)! - A list row-menu Delete refused by a `ValidationError` now shows that message in the status line. Access denials and missing rows still report "not deleted" with no reason.

- [#2597](https://github.com/OpenSaasAU/stack/pull/2597) [`8b32839`](https://github.com/OpenSaasAU/stack/commit/8b32839fc4c3dcbc659da52684f9e3bd72e6b5f4) Thanks [@borisno2](https://github.com/borisno2)! - `ImageField` and `FileField` now check the field's `maxFileSize`, `acceptedMimeTypes` and `acceptedExtensions` when a file is picked and show a field error, so an oversized file no longer uploads before failing.

## 0.44.0-alpha.7

### Minor Changes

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

- [#2549](https://github.com/OpenSaasAU/stack/pull/2549) [`d7d8b10`](https://github.com/OpenSaasAU/stack/commit/d7d8b1039447305165ffbd1e302f6a320fa93b1a) Thanks [@borisno2](https://github.com/borisno2)! - Save on an admin edit page now stays on the item

  **Save** writes the changed fields and stays on the item, showing "Saved." in the admin's notice. A new **Save and close** button keeps the old behaviour of returning to the list with "Changes saved". Pressing Enter in a field saves and stays. Creating a new item and saving a singleton are unchanged.

  `ItemFormClient` also takes `itemLabel`, which names the item in its delete confirmation:

  ```tsx
  <ItemFormClient listKey="Post" urlKey="post" mode="edit" itemLabel="Hello world" {...props} />
  ```

- [#2549](https://github.com/OpenSaasAU/stack/pull/2549) [`d7d8b10`](https://github.com/OpenSaasAU/stack/commit/d7d8b1039447305165ffbd1e302f6a320fa93b1a) Thanks [@borisno2](https://github.com/borisno2)! - A Preset view's plain dates on timestamp fields now mean the viewer's local day

  The admin records the browser's time zone in an `opensaas-tz` cookie, and `ListView` reads a preset's plain `YYYY-MM-DD` days on timestamp fields as that day in the zone, so "Published today" is today wherever the admin is:

  ```ts
  presets: [{ key: 'launch-day', label: 'Launch day', search: 'publishedAt:2026-08-04' }]
  ```

  Opened in Sydney, this covers 4 August from 00:00 to 23:59 Sydney time instead of the UTC day. A plain date typed into a URL stays the UTC day. A host that knows the zone another way can pass it:

  ```tsx
  <ListView
    context={context}
    config={config}
    listKey="Post"
    preset="launch-day"
    timeZone="Australia/Sydney"
  />
  ```

- [#2420](https://github.com/OpenSaasAU/stack/pull/2420) [`4374e65`](https://github.com/OpenSaasAU/stack/commit/4374e651496547cafd7094fbd8330620b088a2ff) Thanks [@borisno2](https://github.com/borisno2)! - The singleton view and every Create and Delete affordance now read the Session vocabulary

  `SingletonView` shows its editor only when the session's vocabulary for the singleton allows `query`, and offers its create-on-first-save form only where `create` is not denied. An operation rule returning `null` or `undefined` now hides the editor, as the engine already denied the read ([#2382](https://github.com/OpenSaasAU/stack/issues/2382)), and a sudo context on a singleton with no operation rules sees the editor. A query-denied singleton renders the same unavailable state the list view does (`data-slot="singleton-view-unavailable"`), and `get()` is not called for it. If reading the vocabulary throws, the singleton view logs the error and shows a load-failure state for that view (`data-slot="singleton-view-error"`) instead of failing the whole admin page. Framework control flow such as `redirect()` still propagates.

  Create and Delete are offered only where the vocabulary does not deny `create` or `delete`, on top of `ui.hideCreate` and `ui.hideDelete`. This covers the list view's Create link and table Delete, the dashboard's Quick Actions Create links, and the item page's Delete. The `/create` route renders an unavailable state (`data-slot="item-create-unavailable"`) instead of a form where `create` is denied.

  The admin package's own access classification (`isOperationPotentiallyAllowed`, `isFieldPotentiallyWritable`, `markWriteDeniedFields`) is deleted. Nothing in the admin calls an access rule, reads one off a config or calls the field-access evaluator: every affordance reads the vocabulary core resolves, so a write rule that optional-chains `item` is answered as row-dependent rather than as a static deny ([#2383](https://github.com/OpenSaasAU/stack/issues/2383)).

- [#2416](https://github.com/OpenSaasAU/stack/pull/2416) [`495ad87`](https://github.com/OpenSaasAU/stack/commit/495ad87b024a41a1eae4320256ce5106b2d102a1) Thanks [@borisno2](https://github.com/borisno2)! - Relationship tables and item-form relationship lookups read the Session vocabulary

  What a Relationship table tells the browser about its related list now comes from that list's own Session vocabulary rather than from the admin evaluating access rules itself:

  - A related column the session can never read is left out of the columns, field configs, rows, sums and editable columns the client receives.
  - Inline cell edit is offered wherever the related list's vocabulary does not deny the write. A field update rule written as `item?.ownerId === session?.userId` is row-dependent, so owners can edit their own rows inline; the secured commit still decides each row.
  - Remove, disconnect, create and link controls appear only where the related list's (or junction list's) operation is not denied. An operation rule returning `null` or `undefined` now hides them, as the engine denies it.
  - Disconnect and the foreign-key link also need the back-reference field's own `update`; "+ Add" needs its `create`; a junction link needs `create` on both of the junction's foreign keys.
  - A related list the session may not query renders as unavailable, with no columns, rows, count or write controls. A related list the context cannot resolve does the same instead of failing the page.
  - A relationship column's labels, and an item form's relationship options, are looked up only when the session may query the related list.

  ```ts
  // Task.status is inline-editable for the row's assignee
  status: text({
    access: { update: ({ session, item }) => item?.assignee === session?.userId },
  }),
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

- [#2424](https://github.com/OpenSaasAU/stack/pull/2424) [`565c4ca`](https://github.com/OpenSaasAU/stack/commit/565c4ca5de288b8c54cf2e3b5c811b44e913bf47) Thanks [@borisno2](https://github.com/borisno2)! - `serializeItemForForm` takes the record's id and reads the row itself

  `serializeItemForForm(context, listKey, id, purpose?)` on `@opensaas/stack-ui/server` now reads the row through the session's own secured surface, so Field Visibility applies every `read` rule, one that depends on the row included. It no longer takes a row, so a row from `context.unsafe`, a `sudo()` read or a hand-built object cannot reach a `'use client'` form: passing one is a compile error.

  The id is parsed against the list's `db.idField`, as an admin URL segment is, so a string route param works for an `int autoincrement` list. The result is `null` when the session may not read the row, when no row has that id, and when the id is not one the list's key type can hold. A to-one relationship comes back as its related id. A to-many relationship is not prefilled. On a singleton list the row is read through `get()` and never auto-created, so a singleton with no stored row answers `null`. The access that applies is that of the context you pass: `context.sudo()` reads as sudo.

  Migration:

  ```tsx
  // Before
  const post = await context.db.Post.where({ id: { equals: params.id } }).first()
  if (post === null) notFound()
  const initialData = await serializeItemForForm(context, 'Post', {
    id: post.id,
    title: post.title,
    status: post.status,
  })

  // After
  const initialData = await serializeItemForForm(context, 'Post', params.id)
  if (initialData === null) notFound()
  ```

- [#2549](https://github.com/OpenSaasAU/stack/pull/2549) [`d7d8b10`](https://github.com/OpenSaasAU/stack/commit/d7d8b1039447305165ffbd1e302f6a320fa93b1a) Thanks [@borisno2](https://github.com/borisno2)! - Standalone components report their outcome, and behave like the admin

  `ItemCreateForm` clears and says "Created." after a successful create.
  `ItemEditForm` says "Saved." after a save. Save with nothing changed now says
  "No changes to save." and calls `onUnchanged` only. It no longer falls back to
  `onCancel`, so pass `onUnchanged` to keep leaving the form:

  ```tsx
  <ItemEditForm
    fields={fields}
    initialData={initialData}
    onSubmit={save}
    onCancel={close}
    onUnchanged={close}
  />
  ```

  When a handler throws, the forms and `DeleteButton` now say the outcome is
  unknown instead of showing the browser's raw error. `DeleteButton`'s error is
  now announced to screen readers.

  `ListTable` sorts numbers by value and dates by time, with empty values last.
  Rows with `onRowClick` can be opened with the keyboard.

  `SearchBar`'s ✕ clears the search as well as the box. Its own navigation keeps
  the page's other parameters and starts at page 1.

- [#2415](https://github.com/OpenSaasAU/stack/pull/2415) [`59e8d70`](https://github.com/OpenSaasAU/stack/commit/59e8d70029aa90c01373aa8600a665bc538523ce) Thanks [@borisno2](https://github.com/borisno2)! - `serializeFieldConfigs` now takes the context and the list key, and applies the session's Session vocabulary

  Field configs can no longer reach a client without the session applied. The serialiser on `@opensaas/stack-ui/server` reads the vocabulary itself: a field the session can never read is withheld, and a field it can never write for the form's operation is marked read-only. A rule that reads the row keeps its field editable when there is no row to answer it for, so a create rule written as `item?.ownerId === session.userId` no longer locks the field on a create form ([#2383](https://github.com/OpenSaasAU/stack/issues/2383)).

  ```tsx
  // app/posts/new/page.tsx (server)
  import { serializeFieldConfigs } from '@opensaas/stack-ui/server'
  import { getContext } from '@/.opensaas/context'

  const context = await getContext(session)
  const fields = await serializeFieldConfigs(context, 'Post', 'create') // or 'update', or 'display' (default)
  ```

  An edit form's values come from `serializeItemForForm`, also on `@opensaas/stack-ui/server`. It applies each field's `ui.valueForClientSerialization` (a `password()` field becomes `{ isSet }`) and leaves out every field the serialiser withholds:

  ```tsx
  const editFields = await serializeFieldConfigs(context, 'Post', 'update', post) // answers row-dependent rules for `post`
  const initialData = await serializeItemForForm(context, 'Post', post.id)
  if (initialData === null) notFound()
  ```

  ```tsx
  // a 'use client' component
  <ItemCreateForm fields={fields} onSubmit={createPost} />
  <ItemEditForm fields={editFields} initialData={initialData} onSubmit={updatePost} />
  ```

  `ItemCreateForm` and `ItemEditForm` take the serialised result and no longer serialise on the client: their `fields` prop is `Record<string, SerializableFieldConfig>`, and the `listKey` and `config` props are gone (the serialiser marks the non-owning end of a one-to-one itself). `serializeFieldConfig` (singular) is no longer exported. `ItemEditForm` no longer applies a field's `ui.valueForClientSerialization` to `initialData`; pass it `serializeItemForForm`'s result. Its `TData` type parameter now extends `Record<string, unknown>`.

  The admin's item forms read the same vocabulary, so a field whose write rule throws is now read-only rather than editable, a field on a list whose `update` operation the session is denied is read-only on the edit form, and per-row edit gating is preserved: on the edit form, a field whose update rule reads the row is answered through core against the row being edited as stored, as the update decides it, and is read-only on a row the rule denies ([#1402](https://github.com/OpenSaasAU/stack/issues/1402)). A rule that reaches for a relation off `item` is read-only, because the update itself rejects it: the stored row carries no relation. A field whose `read` rule depends on the row stays on the edit form, and its value is whatever the form's own secured read returned, Field Visibility applied. On a list the session may create but not query, an editable relationship field keeps its options on the create form.

- [#2418](https://github.com/OpenSaasAU/stack/pull/2418) [`4c5d2d2`](https://github.com/OpenSaasAU/stack/commit/4c5d2d275e667287b1ae5443dfb8b41902c84b48) Thanks [@borisno2](https://github.com/borisno2)! - The admin list view reads the Session vocabulary for everything it offers

  The column picker, default columns, Preset views and the Filter builder offer only fields the session can read, sorting follows each field's `sortable` answer, and a field with `isFilterable: false` is absent from every place a filter can be built. A row-dependent readable field stays shown but is neither filterable nor sortable (ADR-0031). Count links and filter-chip labels read the related list's vocabulary, so a related list whose `query` rule returns `false`, `null` or `undefined` gets no link and no label lookup.

  A session denied the list's `query` now sees an explicit "can't be shown here" state instead of an empty table, and keeps the Create button when it may still create (a write-only inbox). A Preset view's search drops every token naming a field the session cannot filter by (a never-readable or row-dependent field, or `isFilterable: false`), and a context that resolves no Session vocabulary shows the list's "could not be loaded" state instead of failing the page.

  `collectFilterSpecs`, `buildListFilterWhere`, `collectFilterSuggestions` and `isFieldFilterableById` now answer from the context's Session vocabulary, which builds each Filter spec once per request: a `read` rule or a spec builder that throws denies that one field and is logged instead of failing the list. They answer for the context's own session and config, so `FilterAccessArgs` no longer takes a `session`, and `listConfig` and `config` must be the context's own. A context core did not build gets no specs and no throw:

  ```ts
  const specs = await collectFilterSpecs(listConfig, 'Post', config, { context })
  ```

  A throw carrying a string `digest` (Next.js's `redirect()`, `notFound()` and dynamic-usage bailouts) now propagates out of the Session vocabulary and the MCP vocabulary instead of being treated as a deny, so a rule that redirects still redirects.

  The internal `_orderableKeys` context member and `collectUnreadableFields` are removed; read `context._sessionVocabulary(listKey)` instead (`fields.get(key)?.sortable`, `fields.get(key)?.read`).

- [#2545](https://github.com/OpenSaasAU/stack/pull/2545) [`231e963`](https://github.com/OpenSaasAU/stack/commit/231e96344d7312e74d79d09045caa88be9d94919) Thanks [@borisno2](https://github.com/borisno2)! - The admin item form now warns before unsaved edits are dropped by reload, Back, in-app links or Cancel, and shows a "Created."/"Saved." notice after a save. The auth examples redirect to `/sign-in` on an expired session instead of showing "Access Denied".

### Patch Changes

- [#2549](https://github.com/OpenSaasAU/stack/pull/2549) [`d7d8b10`](https://github.com/OpenSaasAU/stack/commit/d7d8b1039447305165ffbd1e302f6a320fa93b1a) Thanks [@borisno2](https://github.com/borisno2)! - Fix admin UI behaviour agreed in the expectations review: unknown list URLs and trailing segments 404, a failed Dashboard count says "Count unavailable", a list page past the end moves to the last page, a filter chip notes "no field called …", the Filter builder reads "at least"/"greater than" when typed, the item page is titled with its label, delete names the item and confirms "Item deleted" on the list, an unreachable server says the save may or may not have happened, creating shows "Creating…", an image field shows the file its value holds and drops a stale preview, and a date-time picker opens on its current value.

- [#2544](https://github.com/OpenSaasAU/stack/pull/2544) [`2f84ffd`](https://github.com/OpenSaasAU/stack/commit/2f84ffdf70d1a21df1cb9c5e1e3851da7963d33d) Thanks [@borisno2](https://github.com/borisno2)! - Fix hydration failures on date columns when the browser's locale or timezone differs from the server's; list, picker and read mode now share one `dd/MM/yyyy` format.

- [#2490](https://github.com/OpenSaasAU/stack/pull/2490) [`05e83be`](https://github.com/OpenSaasAU/stack/commit/05e83bed1ce8abc38675036b5eea7da32e97dcbb) Thanks [@borisno2](https://github.com/borisno2)! - The Filter builder reads numeric dates in the viewer's locale order, and a date-only `lte`/range end on a timestamp covers its whole UTC day.

- [#2528](https://github.com/OpenSaasAU/stack/pull/2528) [`0fe5094`](https://github.com/OpenSaasAU/stack/commit/0fe5094a919b42fb256722ec111b6d5d3d30c885) Thanks [@borisno2](https://github.com/borisno2)! - Fix admin list filters that made the read throw: integer and bigInt values outside the column range and NUL bytes now match nothing, a search too long for the where limit raises `FilterTooLongError`, and the list error panel offers "Clear filters" when the request carried a search.

- [#2532](https://github.com/OpenSaasAU/stack/pull/2532) [`df68ff5`](https://github.com/OpenSaasAU/stack/commit/df68ff583f515ceae08b8216e9661b85c6d904c7) Thanks [@borisno2](https://github.com/borisno2)! - Relationship columns inside to-many item-view tables now show the related record's label (fixing junction tables), and a junction row's delete dialog says it only removes the link.

- [#2529](https://github.com/OpenSaasAU/stack/pull/2529) [`2867a27`](https://github.com/OpenSaasAU/stack/commit/2867a279c54d2bea13b3cccdddea7630dc403426) Thanks [@borisno2](https://github.com/borisno2)! - The admin hides nav entries and dashboard cards for lists the session cannot query, and an item page renders read-only with no Save or Delete when a filter-returning `update`/`delete` rule does not match the row. The session vocabulary now answers `'row-dependent'` for a filter-returning `update` or `delete` rule.

- [#2425](https://github.com/OpenSaasAU/stack/pull/2425) [`bc97369`](https://github.com/OpenSaasAU/stack/commit/bc973693857be40587c0c6903557cf32fe118ce5) Thanks [@borisno2](https://github.com/borisno2)! - Resolve Session vocabulary answers lazily, one question at a time

  A list's Session vocabulary no longer resolves every rule of the list on the first ask. Each answer (an operation, a field's `read`/`create`/`update`, `filterable`, `sortable`) is asked only when a consumer needs it, and is memoised on its own for the context's life, so asking a related list's `query` and one field's `filterable` asks only those two rules. The whole vocabulary is assembled from the same answers, so no rule is asked twice per context.

  The admin's list view filter labels, Relationship table column labels and link controls, item form relationship options and operation gates ask a related list only the questions they need.

  `resolveNavCounts` behaviour changes:

  - A list whose vocabulary read fails is now omitted and logged instead of rejecting the whole call.
  - A framework's control flow (`redirect()`, `notFound()`) raised by a list's count call (`aggregate`) was previously caught, logged and the badge dropped; it now propagates out of `resolveNavCounts`, as control flow from the vocabulary read already did.

- [#2452](https://github.com/OpenSaasAU/stack/pull/2452) [`dc6ae19`](https://github.com/OpenSaasAU/stack/commit/dc6ae1999ef9b4e02573f308dc8f69f03dabbd8b) Thanks [@borisno2](https://github.com/borisno2)! - Rendering an item view over a config `opensaas generate` refuses treats each to-many as no junction edge, leaving it read-only instead of failing the render.

- [#2519](https://github.com/OpenSaasAU/stack/pull/2519) [`7f63691`](https://github.com/OpenSaasAU/stack/commit/7f636912128c1b9fafed76e1ae8ccd3a66acabb4) Thanks [@borisno2](https://github.com/borisno2)! - Admin list view now always appends an id tiebreaker to its order, so editing a row no longer moves it and paging stays stable.

- [#2496](https://github.com/OpenSaasAU/stack/pull/2496) [`7a5b337`](https://github.com/OpenSaasAU/stack/commit/7a5b3370c24a71bcad47f9f23259b9cacdb8e95d) Thanks [@borisno2](https://github.com/borisno2)! - The list status line is shown once, on the render after the action, and is no longer replayed after a reload, navigation, or a sort, filter or page change.

- [#2495](https://github.com/OpenSaasAU/stack/pull/2495) [`cad71da`](https://github.com/OpenSaasAU/stack/commit/cad71da5878100e8f27d07bef54efeac19a1a6fb) Thanks [@borisno2](https://github.com/borisno2)! - Pasted links no longer carry `title`, `class`, `rel` or `target` into a rich text document, so Wikipedia-style paste saves. Item forms hand the server action plain objects.

- [`82f2ba7`](https://github.com/OpenSaasAU/stack/commit/82f2ba718f80f868a653c09bc9b5e7c0c4a089c5) Thanks [@borisno2](https://github.com/borisno2)! - `calendarDay` filters accept the viewer-locale date format, date-only timestamp chips say "(UTC)", `2026-8-4` and `8/4` are rejected as timestamp values, and saving an item confirms on the list.

- [#2527](https://github.com/OpenSaasAU/stack/pull/2527) [`c9853fb`](https://github.com/OpenSaasAU/stack/commit/c9853fbc5fc90d9ea8fed4fbf0815970abd8ccb1) Thanks [@borisno2](https://github.com/borisno2)! - Relationship tables on the item page show a "View all" link to the filtered list when rows are bounded, and label footer sums as "(visible rows)".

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

- [#2232](https://github.com/OpenSaasAU/stack/pull/2232) [`fa03c43`](https://github.com/OpenSaasAU/stack/commit/fa03c4313851a5f2caf016190843bb8a21f15f41) Thanks [@borisno2](https://github.com/borisno2)! - An unknown relationship count no longer reads as zero: the list view renders no number for a relation a rule withholds, and the item page says the section can't be shown rather than "No related rows yet".

  `RelationshipTableClient` takes an `unavailable` prop for that state.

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

- [#2212](https://github.com/OpenSaasAU/stack/pull/2212) [`bea32ad`](https://github.com/OpenSaasAU/stack/commit/bea32adade0c2aa73ab4a923692656929165d020) Thanks [@borisno2](https://github.com/borisno2)! - Item forms refuse to submit while a field holds input it can't commit, and focus the first invalid field

  JSON, decimal and bigInt fields holding text that doesn't parse, and a password that isn't confirmed, now stop the submit with nothing written. A third-party field can do the same with the new `useFieldValidity` hook, and shows its own error:

  ```tsx
  import { useRef, useState } from 'react'
  import { FieldError, useFieldValidity } from '@opensaas/stack-ui/fields'

  export function HexColorField({ name, value, onChange, mode = 'edit' }) {
    const inputRef = useRef<HTMLInputElement>(null)
    const [text, setText] = useState(value ?? '')
    const isInvalid = text !== '' && !/^#[0-9a-f]{6}$/i.test(text)

    useFieldValidity(name, mode === 'edit' && isInvalid, inputRef)

    // render the input with ref={inputRef}, and <FieldError> while isInvalid
  }
  ```

  The hook is optional, so existing fields need no change.

- [#2222](https://github.com/OpenSaasAU/stack/pull/2222) [`97a9e88`](https://github.com/OpenSaasAU/stack/commit/97a9e882a52733d3a8217fdf15b045a6a73220f8) Thanks [@borisno2](https://github.com/borisno2)! - The admin now works by keyboard: relationship pickers are ARIA comboboxes, sort headers are buttons, every control is named, and a failed submit focuses the first error.

  `FieldRenderer` passes each field an `id` that is unique to the form, so a create drawer and the form under it can share a field name. A built-in field's control no longer has `id` equal to `name`, so a host's `#title` selector or `<label htmlFor="title">` stops matching it. `name` is unchanged, so select with `[name="title"]`.

  A custom field should use `id` for its control, and tie its error and help text with the new helpers from `@opensaas/stack-ui/fields`. After a failed submit the form focuses the control marked `aria-invalid`:

  ```tsx
  import {
    FieldError,
    FieldHelp,
    FieldLabel,
    FieldRoot,
    describeField,
    fieldErrorId,
    fieldHelpId,
  } from '@opensaas/stack-ui/fields'

  export function ColorField({ name, id = name, label, value, onChange, error, helpText }) {
    return (
      <FieldRoot>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <input
          id={id}
          name={name}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          {...describeField(id, { error, helpText })}
        />
        {helpText && <FieldHelp id={fieldHelpId(id)}>{helpText}</FieldHelp>}
        {error && <FieldError id={fieldErrorId(id)}>{error}</FieldError>}
      </FieldRoot>
    )
  }
  ```

  Also new: `fieldLabelId` and `fieldValueId` for a button control named by its label and shown value, `TableSortButton` from `@opensaas/stack-ui/primitives`, and `disabled` and `auxiliary` on `ComboboxItem`. `ComboboxEmpty` is now a status line to keep mounted beside `ComboboxList`, passing `null` when there is nothing to say.

  File and image fields holding a file now show a Replace control, which carries the field's label and error. The Radix dialog, popover and select packages are pinned exactly so they share one focus and dismiss stack, which is what lets a picker or date popover work inside a drawer.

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

- [#2269](https://github.com/OpenSaasAU/stack/pull/2269) [`3b25a56`](https://github.com/OpenSaasAU/stack/commit/3b25a567086b032cad28c50bd6eb1713d445c63d) Thanks [@borisno2](https://github.com/borisno2)! - Filter from the table: header and value funnels, auto-shown filtered columns, and a zero-results empty state that names the filter to remove

  - A filterable column header has a funnel ("Filter by Status") that opens the Filter builder with that field staged.
  - A select value or a to-one relationship value has a funnel beside its Cell ("Filter to Status is Draft") that adds `status:draft` or `author:#<id>` to the current query. On an open Preset view it expands the preset first. The Cell registry and custom Cells are unchanged.
  - A field the query filters on is shown as a column for that render even when `?columns=` hides it. It is never written to `?columns=`.
  - When a query returns no rows, the list view counts the first five terms, each with one secured `context.db` count, and offers the removal that returns the most rows: "Remove “Status is Draft” to see 12 rows". **Clear filters** (previously **Clear search**) is always offered.

  `FilterBuilder` takes a `ref` exposing `startFilter(field)`, `currentQuery()`, `addTokens(tokens)` and `applyQuery(query)`. The table's funnels and the removal button go through it, so a chip committed while its navigation is still pending is kept:

  ```tsx
  import { FilterBuilder, type FilterBuilderHandle } from '@opensaas/stack-ui/standalone'

  const builder = React.useRef<FilterBuilderHandle>(null)

  <FilterBuilder ref={builder} suggestions={suggestions} onApply={apply} />
  <button onClick={() => builder.current?.startFilter('status')}>Filter by status</button>
  ```

  `ListViewClient` gains the `autoColumns` and `filterRemoval` props. `autoColumns` are shown after `columns` and never become the row's title column. New slots: `list-view-header-filter`, `list-view-value-filter`, `list-view-value-filter-button` and `list-view-empty-remove`.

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

- [#2259](https://github.com/OpenSaasAU/stack/pull/2259) [`f2af7cb`](https://github.com/OpenSaasAU/stack/commit/f2af7cb048f4c0000c44bbae209d4cc987037834) Thanks [@borisno2](https://github.com/borisno2)! - Refresh the admin list table: a column picker, density, page sizes, a toolbar sort control and cards on phones

  - `?columns=title,status,views` sets the visible columns, in order. The toolbar's Columns menu writes it. `ListView` resolves it on the server (new `visibleColumns` prop, which `AdminUI` fills from the URL), so a to-many count in an added column is read and correct. Unknown names are ignored, a column `initialColumns` names is accepted even outside the list's fields, and Field Visibility still applies. A pick that lands back on the default set drops `?columns=`.
  - Density is comfortable or compact, remembered in this browser under `opensaas-list-density` (`DENSITY_STORAGE_KEY`) like the theme choice, and rendered comfortable on the server. When this browser refuses to store a choice (private mode, quota, blocked site data), the density and theme choices still apply for the page.
  - Rows per page offers 25, 50 and 100 once there are more than 25 rows, and shows a `?pageSize=` outside those as its own pressed option. The default stays 50 and the `?pageSize=` cap stays 200.
  - A toolbar Sort menu sits beside header sorting. Sort stays single-column; relationship columns stay unsortable.
  - Below `md`, rows render as labelled cards with no sideways scrolling. This replaces the sticky Actions column in the list view.
  - New `DropdownMenu` primitive on `@radix-ui/react-dropdown-menu`, exported from `@opensaas/stack-ui/primitives`.

  ```tsx
  import {
    DropdownMenu,
    DropdownMenuTrigger,
    DropdownMenuContent,
    DropdownMenuCheckboxItem,
  } from '@opensaas/stack-ui/primitives'

  ;<DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button variant="outline">View</Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent>
      <DropdownMenuCheckboxItem checked={showDrafts} onCheckedChange={setShowDrafts}>
        Show drafts
      </DropdownMenuCheckboxItem>
    </DropdownMenuContent>
  </DropdownMenu>
  ```

  `ListView` gains `urlControls`, which `AdminUI` sets: it says the page reads `?columns=` and `?pageSize=` back, and without it `ListView` offers neither control. `ListViewClient` gains `availableColumns`, `defaultColumns`, `columnsChosen` and `pageSizeControl`; the Columns menu renders only when `availableColumns` is supplied, and the rows-per-page control only when `pageSizeControl` is set. New slots: `list-view-toolbar`, `list-view-sort`, `list-view-columns`, `list-view-density`, `list-view-table` (with `data-density`), `list-view-pagination`, `list-view-page-size`, and `dropdown-menu-*` on the primitive's rendered parts.

- [#2281](https://github.com/OpenSaasAU/stack/pull/2281) [`c80b2d7`](https://github.com/OpenSaasAU/stack/commit/c80b2d7a0e7ac62146e2c495ac2fddd3637c2b4e) Thanks [@borisno2](https://github.com/borisno2)! - Typing a relationship field and text together in the Filter builder goes straight to the matching records

  In the admin list's Filter builder, typing `author pri` into the empty bar now searches the Author field's records for "pri" and offers the matches first. Picking one writes `author:#<id>`, exactly as picking a record after choosing the field does. "Author contains pri" stays as the fallback, followed by the free-text search. The leading words name the field when they match a field's name or label, and the longest match wins. Nothing is looked up while the text could still be the start of a longer field's name (`author em` beside Author Email), and a wholly quoted search (`author "pri"`) searches the words inside the quotes. A field without a record lookup, a plain phrase such as `author is pri`, and a `field:value` token behave as before.

  A to-one relationship field whose records can be picked now reads "is" and "is not" in its conditions instead of "contains" and "does not contain", matching the chip shown once a record is picked. Other relationship fields keep "contains" and "does not contain". Typed text that is not picked is still a contains match and its chip still reads "Author contains pri". The grammar and the URL are unchanged.

  ```text
  author pri          → Priya Nair, Priya Nair-Reed, Author contains pri, Search all text…
  /admin/post?search=author:#0190a3c2-7b1e-7000-8000-000000000001
  ```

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

- [#2218](https://github.com/OpenSaasAU/stack/pull/2218) [`357f9bb`](https://github.com/OpenSaasAU/stack/commit/357f9bbf16499fd1d7da1a02e5c9370d60ae661a) Thanks [@borisno2](https://github.com/borisno2)! - Fix optional JSON, select and text admin fields not clearing to `null`; `json()` now refuses a `null` for a NOT NULL column with an error on the field.
  A hook on an optional text field now receives `null`, not `''`, when it's emptied in the admin, so an `=== ''` check no longer fires. Guard with `typeof value === 'string'`, not `?.`, which turns `null` into `undefined` and silently drops the write.

- [#2238](https://github.com/OpenSaasAU/stack/pull/2238) [`2ae9247`](https://github.com/OpenSaasAU/stack/commit/2ae9247fb0537b6105e851a3f706f7729707b677) Thanks [@borisno2](https://github.com/borisno2)! - Fix the singleton editor showing a set to-one relationship as empty, and stop logging an error for a singleton with a required field and no row yet.

- [#2355](https://github.com/OpenSaasAU/stack/pull/2355) [`3b331cb`](https://github.com/OpenSaasAU/stack/commit/3b331cbeff433eb181a2448325c520558a2ccd31) Thanks [@borisno2](https://github.com/borisno2)! - Stop Markdown in `packages/ui` from adding classes to the prebuilt stylesheet, and guard against it losing classes that examples and packages use.

- [#2205](https://github.com/OpenSaasAU/stack/pull/2205) [`dec240b`](https://github.com/OpenSaasAU/stack/commit/dec240b2e1596cb7edfa4da21cb7c2e146d05ab4) Thanks [@borisno2](https://github.com/borisno2)! - Render the admin's Sign Out control only with an `onSignOut` handler, instead of a button that only redirected, warn the user if the handler rejects, and reload an admin page restored from the back-forward cache.
  The feature generator now emits `signOutAction` and tells you to pass it as `onSignOut`.

- [#2291](https://github.com/OpenSaasAU/stack/pull/2291) [`9776d3f`](https://github.com/OpenSaasAU/stack/commit/9776d3f45abc83db10ecacf0712657b8b0ad7c44) Thanks [@borisno2](https://github.com/borisno2)! - The admin list view no longer sends a field whose `read` rule denies the session for every row to the browser: its name, type, UI config, relationship ref, foreign key and label column are withheld.

- [#2334](https://github.com/OpenSaasAU/stack/pull/2334) [`d09eb15`](https://github.com/OpenSaasAU/stack/commit/d09eb15127b3ea5c3919275f93f409dc1b7e43dc) Thanks [@borisno2](https://github.com/borisno2)! - The admin list status line is now shown once, on the render after its action, and is cleared by sign-out.

- [#2219](https://github.com/OpenSaasAU/stack/pull/2219) [`9a87cfa`](https://github.com/OpenSaasAU/stack/commit/9a87cfa75c464b1940908d20c0fe16c2a30ebf60) Thanks [@borisno2](https://github.com/borisno2)! - Make the admin usable at phone width: below `md` the sidebar moves to a drawer behind a menu button and `main` takes the full width.
  `loading.tsx` should now render the new `AdminLoading`, which shares that frame.

- [#2289](https://github.com/OpenSaasAU/stack/pull/2289) [`cb7e21d`](https://github.com/OpenSaasAU/stack/commit/cb7e21d153d26ee5edb9c4566c9f393891e3e62b) Thanks [@borisno2](https://github.com/borisno2)! - The admin list's column picker, `?columns=` and default columns omit a field whose `read` rule denies the session for every row, matching the MCP vocabulary.

- [#2348](https://github.com/OpenSaasAU/stack/pull/2348) [`78e8fba`](https://github.com/OpenSaasAU/stack/commit/78e8fba88c2d40b3a5fa9ad5de4e05988e7ab496) Thanks [@borisno2](https://github.com/borisno2)! - Add `signOutAndConfirm(auth, headers)` to `@opensaas/stack-auth/server`. It throws when better-auth swallowed a failed session delete, and returns the identity provider's logout URL for the action to redirect to. The example and generated `signOutAction` use it: `redirect((await signOutAndConfirm(auth, await headers())) ?? '/sign-in')`.

- [#2230](https://github.com/OpenSaasAU/stack/pull/2230) [`ad45bd0`](https://github.com/OpenSaasAU/stack/commit/ad45bd0bf8dcaf63f023344f9de7d376205be697) Thanks [@borisno2](https://github.com/borisno2)! - Item forms set `noValidate` and read the browser's constraint check themselves, so a failed submit focuses the first error, with its message on the field.

- [#2211](https://github.com/OpenSaasAU/stack/pull/2211) [`af04b65`](https://github.com/OpenSaasAU/stack/commit/af04b65745d55e0e174c2b95b04f0577651f0861) Thanks [@borisno2](https://github.com/borisno2)! - Fix admin lists emptying on a sort the column cannot take: sorting now follows the ORM's own `order` answer per column, and `orderBy` refuses a virtual or multi-column field as a `ValidationError`.
  A failed list read now shows an error state rather than the first-run empty state.

- [#2231](https://github.com/OpenSaasAU/stack/pull/2231) [`5177197`](https://github.com/OpenSaasAU/stack/commit/517719783862d3e6034611c9c5889f47e3575546) Thanks [@borisno2](https://github.com/borisno2)! - Fix date pickers showing every date one column right of its weekday: the calendar's weeks now start on Monday and its header is derived from the grid.

- [#2335](https://github.com/OpenSaasAU/stack/pull/2335) [`1ac5cfc`](https://github.com/OpenSaasAU/stack/commit/1ac5cfc3cabd17e3ebd0214e0d927521bdcfd0e6) Thanks [@borisno2](https://github.com/borisno2)! - A timestamp `is <date>` filter now matches the whole day: core treats a date-only `eq` value as that UTC day, and the Filter builder turns any date-only input (e.g. `8/4/2026`) into the same local-day range as `YYYY-MM-DD` (fixes [#2310](https://github.com/OpenSaasAU/stack/issues/2310)).

- [#2354](https://github.com/OpenSaasAU/stack/pull/2354) [`95c27ec`](https://github.com/OpenSaasAU/stack/commit/95c27ec5be17996e7c34912c86b0ff1b394f4626) Thanks [@borisno2](https://github.com/borisno2)! - Inline cell edit no longer commits partial or invalid input (e.g. `9.` on a decimal) and now commits a select pick made with Enter.

- [#2237](https://github.com/OpenSaasAU/stack/pull/2237) [`75c6df4`](https://github.com/OpenSaasAU/stack/commit/75c6df42570fb6e1ebf091d8a3b9b2526bee69de) Thanks [@borisno2](https://github.com/borisno2)! - A successful save through a redirecting server action no longer shows "NEXT_REDIRECT" as an error (fixes [#2227](https://github.com/OpenSaasAU/stack/issues/2227)).

- [#2363](https://github.com/OpenSaasAU/stack/pull/2363) [`9024abb`](https://github.com/OpenSaasAU/stack/commit/9024abb407260db26703fe5ad011bba54252be14) Thanks [@borisno2](https://github.com/borisno2)! - Item forms, the singleton editor, relationship tables and preset searches no longer send never-readable fields the session also cannot write to the client, and preset searches drop tokens naming never-readable fields ([#2292](https://github.com/OpenSaasAU/stack/issues/2292)). A never-readable but writable field stays as a write-only control, per the triage decision.

## 0.44.0-alpha.5

No changes in this release.

## 0.44.0-alpha.4

No changes in this release.

## 0.44.0-alpha.3

No changes in this release.

## 0.44.0-alpha.2

No changes in this release.

## 0.44.0-alpha.1

No changes in this release.

## 0.44.0-alpha.0

### Minor Changes

- The Admin UI runs on 0.44's secured surface. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

  - List and item views read through `context.db`'s composed reads, and the list total is an `aggregate`.
  - The item form writes edges with `connect`, adds a to-many edge as a junction row under that list's create access, and parses ids through the contract.
  - Field components receive `id` and `nullable`, and `useFieldValidity` lets a component block submit while its input is invalid.
  - `serializeFieldConfigs` is exported from `@opensaas/stack-ui/server`, and client modules import from the client-safe subpaths.

## 0.43.0

### Minor Changes

- [#1427](https://github.com/OpenSaasAU/stack/pull/1427) [`d5d6f6e`](https://github.com/OpenSaasAU/stack/commit/d5d6f6ec6a3d0ff95ed1e4d501b4e4d55a744325) Thanks [@borisno2](https://github.com/borisno2)! - Render `calendarDay()` fields in the admin UI

  `calendarDay()` had no registered UI component, so a field declared with it
  logged `No component registered for field type: calendarDay` and rendered
  nothing in the item form. It now has both a form component and a list-table
  cell, registered under `calendarDay` in the usual registries — no wiring
  needed:

  ```typescript
  // opensaas.config.ts
  fields: {
    publishDate: calendarDay({ validation: { isRequired: false } }),
  }
  ```

  A calendar day names a day, not an instant, so the value read from and written
  back to `context.db` is the same `YYYY-MM-DD` string core documents, resolved
  through local-time components in both directions — the day shown is the day
  stored, in any timezone.

  Both components are exported for custom UIs, alongside the date-only
  `DatePicker` primitive they are built on:

  ```typescript
  import { CalendarDayField } from '@opensaas/stack-ui/fields'
  import { DatePicker } from '@opensaas/stack-ui/primitives'
  import { CalendarDayCell } from '@opensaas/stack-ui'
  ```

## 0.42.3

## 0.42.2

## 0.42.1

## 0.42.0

## 0.41.0

## 0.40.0

### Minor Changes

- [#1020](https://github.com/OpenSaasAU/stack/pull/1020) [`8e6707a`](https://github.com/OpenSaasAU/stack/commit/8e6707adcca9d7e062bc1747ec79a29082c09ef9) Thanks [@borisno2](https://github.com/borisno2)! - Replace the admin UI's hardcoded `password`/`createdAt`/`updatedAt` default-column exclusion with curation driven by each field's declared `ui.listView.defaultColumn` (issue [#1018](https://github.com/OpenSaasAU/stack/issues/1018)). The list view, related-list tables, and the `ListTable` standalone component now share one implementation (`computeDefaultColumns`) instead of three independent name/type-matching copies, and a list's structural `createdAt`/`updatedAt` timestamp columns are identified from its own timestamp configuration rather than by name.

  **Behavior change:** an application field literally named (or typed) `password`, `createdAt`, or `updatedAt` that does NOT declare `ui.listView.defaultColumn: false` — and isn't your list's actual auto-timestamp column — is no longer hidden from default admin columns purely by name/type match. Real password fields (built with `password()`) and real system timestamps are unaffected; they're excluded via the declared flag instead.

  `ListTable` gains an optional `fields?: Record<string, SerializableFieldConfig>` prop to supply this curation metadata; without it (as before), every `fieldTypes` column shows absent an explicit `columns` list.

- [#1016](https://github.com/OpenSaasAU/stack/pull/1016) [`98465a5`](https://github.com/OpenSaasAU/stack/commit/98465a553178d8ff8b6dbb0c7fe413965646debf) Thanks [@borisno2](https://github.com/borisno2)! - Password columns are now identified by field type, not field name, across the list view, standalone `ListTable`, and item-view Relationship tables. A field declared `secret: password()` is now excluded from default columns even though it isn't named `password`; a field merely named `password` (e.g. `password: text()`) is no longer excluded unless it is actually a `password()` field.

  A `password` Cell is now registered in the cell registry, so a password-typed column shown via an explicit `columns` prop renders a fixed `••••••••` mask instead of the raw value.

  BREAKING (shipped as minor — pre-1.0 packages ship breaking changes as minor): the unused `getFieldDisplayValue` export has been removed from `@opensaas/stack-ui`. It had no callers in the rendering path — Cells render each field type directly — so nothing in this package depended on it; a consumer importing it directly should port to a project-local formatter.

### Patch Changes

- [#971](https://github.com/OpenSaasAU/stack/pull/971) [`dfdca11`](https://github.com/OpenSaasAU/stack/commit/dfdca11490a29490a6dc4961a07f8e75675c75a7) Thanks [@borisno2](https://github.com/borisno2)! - Remove comments that restated the line below them or duplicated rationale already stated elsewhere in `packages/ui/src`. No behavior changes.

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

## 0.39.2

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

### Patch Changes

- [#929](https://github.com/OpenSaasAU/stack/pull/929) [`94802ee`](https://github.com/OpenSaasAU/stack/commit/94802eee3b2fdc64fab4b576945820a6df9311c5) Thanks [@borisno2](https://github.com/borisno2)! - Fix: a relation filter in `where` (`some`/`every`/`none`/`is`/`isNot`) no longer bypasses the related list's `query` access — it is now scoped exactly like `include` already is, recursing through every hop of a chain, on both `findMany` and `count`. A filter through a related list that denies query access now throws `RelationFilterAccessDeniedError` instead of silently running unscoped; field-level `read` access on the related list also now applies to keys named inside the filter. `@opensaas/stack-ui`'s admin list view no longer needs its own relationship label-filter access fold, since the engine now covers it.

## 0.38.0

## 0.37.0

## 0.36.0

## 0.35.0

## 0.34.0

## 0.33.0

### Minor Changes

- [#829](https://github.com/OpenSaasAU/stack/pull/829) [`7158905`](https://github.com/OpenSaasAU/stack/commit/71589058b6079f896e8c9cebca62727161493da5) Thanks [@borisno2](https://github.com/borisno2)! - Add an admin chrome slot for host-supplied navigation (ADR-0021, issue [#823](https://github.com/OpenSaasAU/stack/issues/823)).

  `AdminUI` now accepts a `navigation` prop that replaces the built-in sidebar wholesale (skipping nav-count resolution), and a `navItems` prop that adds one or more links to the built-in sidebar's new children region:

  ```tsx
  // Add a link to the built-in sidebar
  <AdminUI {...props} navItems={[{ label: 'Back to App', href: '/' }]} />

  // Or replace the sidebar entirely
  <AdminUI {...props} navigation={<MyOwnSidebar />} />
  ```

  `NavLink` is now exported from `@opensaas/stack-ui` (with `active` and `icon` optional) so host-supplied entries render identically to built-in ones, and `deriveCurrentPath` is exported to derive the same `currentPath` `AdminUI` computes internally, for host-owned chrome that needs it.

### Patch Changes

- [#828](https://github.com/OpenSaasAU/stack/pull/828) [`ec5dc88`](https://github.com/OpenSaasAU/stack/commit/ec5dc8892bc6c6805545339ae6aefd273190a77d) Thanks [@borisno2](https://github.com/borisno2)! - Fix virtual fields rendering "Unsupported field type: virtual" in the Admin UI item view — they now display their resolved value read-only, and are never offered as an editable control or included in create/update payloads.

- [#827](https://github.com/OpenSaasAU/stack/pull/827) [`c79c556`](https://github.com/OpenSaasAU/stack/commit/c79c556198821e1a7288008e68c47cfe514fe0f2) Thanks [@borisno2](https://github.com/borisno2)! - Fix the admin item form fetching relationship options serially (N sequential round-trips before first paint). Fetches now run concurrently via `Promise.all`.

## 0.32.0

## 0.31.1

### Patch Changes

- [#798](https://github.com/OpenSaasAU/stack/pull/798) [`35bdbf3`](https://github.com/OpenSaasAU/stack/commit/35bdbf31c6ce2e303c9cd9ee2920dc473b718513) Thanks [@borisno2](https://github.com/borisno2)! - Fix Save failing on the edit page for any list with a `many: true` relationship table: strip the synthetic `_count` payload before it reaches the details form data, and harden `transformItemFormData` to drop any submitted key with no matching field.

## 0.31.0

### Minor Changes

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

- [#750](https://github.com/OpenSaasAU/stack/pull/750) [`047487a`](https://github.com/OpenSaasAU/stack/commit/047487adf502f10f7f6774ff52c38c70d465f533) Thanks [@borisno2](https://github.com/borisno2)! - Add row selection and a built-in Bulk action Delete to the admin list view

  The list table now renders a selection checkbox column when the list's delete
  access is not statically false. The header checkbox toggles the visible page,
  per-row checkboxes accumulate an explicit id set across pages, and the selection
  clears when the filter changes. A selection bar shows the count, a Clear action,
  a named `data-slot="selection-actions"` seam for future custom bulk actions, and
  — only when delete access allows — a Delete that confirms first, deletes each
  selected row through the secured context honouring Silent failure, and reports
  "N of M deleted" (partial access denials are visible without revealing which or
  why).

  The admin list view also honours an optional `?pageSize=` URL param, preserved
  across sorting, searching and paging.

  New exports: `RowSelectionBar` (with `RowSelectionBarProps` /
  `RowSelectionBarClassNames`) and the `useRowSelection` hook plus the pure
  `isPageFullySelected` / `getPageCheckboxState` helpers.

  ```tsx
  import { RowSelectionBar, useRowSelection } from '@opensaas/stack-ui'

  const selection = useRowSelection('Post', filterKey)
  <RowSelectionBar
    count={selection.selectedCount}
    onClear={selection.clear}
    onDelete={async () => {
      /* delete the selected ids through the secured context */
    }}
  />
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

- [#788](https://github.com/OpenSaasAU/stack/pull/788) [`613902c`](https://github.com/OpenSaasAU/stack/commit/613902c13e092f29939618f87c6d3dfeac74a60d) Thanks [@borisno2](https://github.com/borisno2)! - Standalone `ListTable` now routes every cell through the shared cell registry (`CellRenderer`), matching `ListView`. The bespoke relationship renderer and `fieldTypes[column] === 'relationship'` branch are gone in favour of `RelationshipCell`, which already handles link navigation and `stopPropagation`.

  A new optional `fieldOptions` prop lets `select` columns resolve label mapping and `ui.variant` badge colour, exactly like `ListView`:

  ```tsx
  <ListTable
    items={posts}
    fieldTypes={{ title: 'text', status: 'select' }}
    fieldOptions={{
      status: [
        { label: 'Published', value: 'published', ui: { variant: 'success' } },
        { label: 'Draft', value: 'draft' },
      ],
    }}
    columns={['title', 'status']}
  />
  ```

  Existing `ListTable` call sites keep working unchanged.

### Patch Changes

- [#780](https://github.com/OpenSaasAU/stack/pull/780) [`55d55e0`](https://github.com/OpenSaasAU/stack/commit/55d55e0a1ed9521b6e31283524d9194a9420059a) Thanks [@borisno2](https://github.com/borisno2)! - Fix a to-one relationship filter token (e.g. `author:Ada`) leaking related-list data by ANDing the related list's `query` access filter into the nested condition instead of running it unscoped.

- [#775](https://github.com/OpenSaasAU/stack/pull/775) [`2fcb582`](https://github.com/OpenSaasAU/stack/commit/2fcb5820bc00d9d432265d1ba01404097e296e8e) Thanks [@borisno2](https://github.com/borisno2)! - Exclude json columns from relationship-table inline editing so an unchanged json cell no longer wastes a secured update round-trip

## 0.30.0

## 0.29.0

### Minor Changes

- [#723](https://github.com/OpenSaasAU/stack/pull/723) [`a7babf9`](https://github.com/OpenSaasAU/stack/commit/a7babf9c6f579c333462adf58018a594d09790c6) Thanks [@borisno2](https://github.com/borisno2)! - Admin chrome polish pass: consistent page headers, designed empty states, skeleton coverage, nav active states, and table density (issue [#710](https://github.com/OpenSaasAU/stack/issues/710)).

  The prebuilt admin now shares a restrained, token-driven chrome across every screen. Two new composable components are exported and used throughout:

  - `PageHeader` — the consistent title/description/back-link/actions pattern used by the dashboard, list, item, and singleton screens. Exposes `data-slot` parts (`page-header`, `page-header-title`, `page-header-description`, `page-header-actions`, `page-header-back`, `page-header-icon`) and a structured `classNames` contract. An opt-in `gradient` prop frames the dashboard — the design system's single signature gradient moment.
  - `EmptyState` — a designed empty surface (icon + title + description + actions) now shown on every list and relationship surface. Also exposes `data-slot` parts and a `classNames` contract.

  ```tsx
  import { PageHeader, EmptyState } from '@opensaas/stack-ui'

  <PageHeader title="Posts" description="12 items" actions={<CreateButton />} />

  <EmptyState
    icon={<Inbox />}
    title="No items yet"
    description="Create your first record to see it listed here."
    actions={<CreateButton />}
  />
  ```

  Also included:

  - Full-screen skeleton fallbacks (`DashboardSkeleton`, `ListViewSkeleton`, `ItemFormSkeleton`, `PageHeaderSkeleton`) wired through a `Suspense` boundary in `AdminUI`, so every data-loading screen streams behind a placeholder of the same shape.
  - Navigation active states now use `aria-current="page"` and a flat solid brand fill (no gradient/pulse); nav and dashboard icons use `lucide-react` instead of emoji.
  - Tables right-align numeric columns and use tabular numerals; a new `isNumericField(fieldType)` helper is exported.
  - Gradient usage is limited to the dashboard header accent and avatar fallbacks per the spec; the brand wordmark and active nav are now solid tokens.

  No new capabilities and no information-architecture changes — this is a visual/chrome polish pass consuming existing tokens.

- [#718](https://github.com/OpenSaasAU/stack/pull/718) [`713409b`](https://github.com/OpenSaasAU/stack/commit/713409b88abdb5d23ebad5e86759eea4dbdd0717) Thanks [@borisno2](https://github.com/borisno2)! - Re-curate the theme presets (`modern` / `classic` / `neon`) in the token vocabulary

  Each preset now defines every color token in both light and dark — including the
  `success`/`warning` intent colors and the gradient pair — so switching `preset`
  fully reskins the admin with no token falling through to another preset. Presets
  also carry their own shape and elevation, and the theme compiler merges them
  under any config overrides:

  - `modern` (default): the restrained, low-chroma direction with one saturated
    brand color and the gradient pair as garnish. Inherits the stylesheet's radius
    and soft shadows (kept in sync with `globals.css`).
  - `classic`: flat and enterprise-safe — blue primary, no gradient, squared-off
    radius, and elevation removed (`--shadow-*: none`).
  - `neon`: the high-chroma cyan/purple/pink personality — pink primary, purple
    accent, a cyan→pink signature gradient, and a rounder radius.

  Preset-only configs upgrade unchanged (the names are preserved):

  ```ts
  ui: {
    theme: {
      preset: 'neon'
    }
  }
  ```

- [#716](https://github.com/OpenSaasAU/stack/pull/716) [`316f976`](https://github.com/OpenSaasAU/stack/commit/316f9765336b3fc2aa2a743dcd6d33e53e01488b) Thanks [@borisno2](https://github.com/borisno2)! - Add user-controllable dark mode: `ThemeToggle` and `ThemeScript`

  The admin chrome now ships a light/dark/system color-scheme control built on the
  `light-dark()` token contract. A `data-theme` attribute on the document root pins
  `color-scheme` (overriding the OS preference); its absence follows the system.

  - `ThemeToggle` — a client component that cycles light → dark → system, writes
    `data-theme` on `<html>`, persists the choice to `localStorage`
    (`opensaas-theme`), and restores it on mount. It appears in the default Admin
    chrome's user menu and is opt-out via composition (custom chrome omits it).
  - `ThemeScript` — a server-safe inline `<script>` for the document `<head>` that
    applies the saved choice before first paint, preventing a flash of the wrong
    scheme.

  ```tsx
  import { ThemeScript } from '@opensaas/stack-ui'

  export default function RootLayout({ children }) {
    return (
      <html lang="en" suppressHydrationWarning>
        <head>
          <ThemeScript />
        </head>
        <body>{children}</body>
      </html>
    )
  }
  ```

  To pin the admin to a single scheme, omit both and set the attribute statically,
  e.g. `<html data-theme="dark">`. The `ThemeChoice` type and the
  `applyThemeChoice` / `readStoredChoice` / `themeInitScript` / `THEME_STORAGE_KEY`
  helpers are also exported for building custom controls.

- [#720](https://github.com/OpenSaasAU/stack/pull/720) [`c44b678`](https://github.com/OpenSaasAU/stack/commit/c44b678d9a3108c6e5a4d446e3966fded63687b6) Thanks [@borisno2](https://github.com/borisno2)! - Design system pass for field components and standalone composites: token-only styling, structured `classNames` slots, status tokens, and shared form rhythm.

  **Field components** now share one label / help / error rhythm via a small shell (`FieldRoot`, `FieldLabel`, `FieldHelp`, `FieldError`, `FieldWarning`, `FieldReadValue`). Every field consumes theme tokens only — the previously hardcoded status colours (a green upload check, an amber JSON warning) now use the `success` / `warning` tokens. All fields accept a consistent `helpText` prop.

  **Composites accept structured, strongly-typed `classNames` slots** merged per part via tailwind-merge, and every part carries a stable `data-slot`:

  - `ListTable` — `classNames={{ root, frame, table, header, headerRow, headerCell, body, row, cell, actionsHeader, actionsCell, empty }}`; root `data-slot="list-table"`.
  - `SearchBar` — `classNames={{ root, form, inputWrapper, input, clearButton, submit }}`; root `data-slot="search-bar"`.
  - `DeleteButton` — `classNames={{ button, error }}`; error `data-slot="delete-button-error"`.
  - `ItemCreateForm` / `ItemEditForm` — `classNames={{ root, error, fields, actions, submit, cancel }}`; roots `data-slot="item-create-form"` / `"item-edit-form"`.
  - `RelationshipManager` — `classNames={{ root, label, frame, row, cell, emptyState, actions, connectButton, error }}`; root `data-slot="relationship-manager"`.

  **New `Badge` primitive** for status rendering, with `success` / `warning` / `destructive` / `default` / `secondary` / `outline` variants driven entirely by tokens:

  ```tsx
  import { Badge } from '@opensaas/stack-ui/primitives'

  ;<Badge variant={post.status === 'published' ? 'success' : 'warning'}>{post.status}</Badge>
  ```

  Example: restyle just the rows of a table without forking it:

  ```tsx
  <ListTable
    items={posts}
    fieldTypes={{ title: 'text', status: 'select' }}
    classNames={{ frame: 'shadow-sm', headerCell: 'uppercase text-xs', row: 'hover:bg-accent/40' }}
  />
  ```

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

- [#719](https://github.com/OpenSaasAU/stack/pull/719) [`c04590e`](https://github.com/OpenSaasAU/stack/commit/c04590e9b79399c29295f2001717241058f224d1) Thanks [@borisno2](https://github.com/borisno2)! - Restyle every primitive onto the design system tokens, with a stable `data-slot` contract and a tailwind-merge'd `className` on every part

  Following Button ([#705](https://github.com/OpenSaasAU/stack/issues/705)), all remaining primitives — Input, Textarea, Label,
  Checkbox, Card, Table, Dialog, Select, Popover, Calendar, TimePicker,
  DateTimePicker, and Combobox — now consume only theme tokens (no hardcoded
  colours or shadows remain; e.g. the Dialog no longer uses `bg-white` /
  `border-gray-200` / `shadow-2xl` / `bg-black/80`).

  Every primitive and composite part now carries a documented, stable `data-slot`
  attribute, and merges a caller `className` via tailwind-merge so instance
  overrides win:

  ```tsx
  // Instance override (tailwind-merge — caller wins over the default radius)
  <Card className="rounded-none" />

  // Deep restyle from plain CSS, no Tailwind pipeline required (ADR-0016)
  [data-slot='table-row']:nth-child(even) { background: rgba(0, 0, 0, 0.04); }
  ```

  The `data-slot` name set is a public compatibility promise. Full contract:
  `input`, `textarea`, `label`, `checkbox`, `checkbox-indicator`, `card`,
  `card-header`, `card-title`, `card-description`, `card-content`, `card-footer`,
  `table-container`, `table`, `table-header`, `table-body`, `table-footer`,
  `table-row`, `table-head`, `table-cell`, `table-caption`, `dialog-overlay`,
  `dialog-content`, `dialog-header`, `dialog-footer`, `dialog-title`,
  `dialog-description`, `dialog-close`, `select-trigger`, `select-content`,
  `select-viewport`, `select-label`, `select-item`, `select-separator`,
  `select-scroll-up-button`, `select-scroll-down-button`, `popover-content`,
  `calendar`, `time-picker`, `datetime-picker`, `combobox-trigger`,
  `combobox-content`, `combobox-search`, `combobox-list`, `combobox-empty`,
  `combobox-item`, `combobox-separator` (plus `button` from [#705](https://github.com/OpenSaasAU/stack/issues/705)).

- [#724](https://github.com/OpenSaasAU/stack/pull/724) [`e180821`](https://github.com/OpenSaasAU/stack/commit/e180821e7f9537eceb0d889eda098dd8304a3e53) Thanks [@borisno2](https://github.com/borisno2)! - Add optional `nonce` prop to `ThemeScript` for strict-CSP compatibility

  `ThemeScript` renders the flash-prevention code as an inline `<script>`, which a
  strict nonce-based `script-src` Content-Security-Policy blocks unless the tag
  carries a matching `nonce`. You can now forward the per-request nonce:

  ```tsx
  import { headers } from 'next/headers'
  import { ThemeScript } from '@opensaas/stack-ui'

  export default async function RootLayout({ children }) {
    const nonce = (await headers()).get('x-nonce') ?? undefined
    return (
      <html lang="en" suppressHydrationWarning>
        <head>
          <ThemeScript nonce={nonce} />
        </head>
        <body>{children}</body>
      </html>
    )
  }
  ```

  The prop is optional — omitting it is byte-identical to before (no `nonce`
  attribute emitted). When provided, the value is forwarded only to the
  `<script>`'s `nonce` attribute; it is never interpolated into the script body.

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

### Patch Changes

- [#726](https://github.com/OpenSaasAU/stack/pull/726) [`ababdc3`](https://github.com/OpenSaasAU/stack/commit/ababdc302c1c52d8085cf827a4d015b599af9d48) Thanks [@borisno2](https://github.com/borisno2)! - Derive the stylesheet's `modern` color defaults from `presetThemes.modern` via a `generate:css` codegen step (wired into build), so the preset and `globals.css` can no longer drift. No visual or behavioral change — the emitted CSS is byte-identical to the previous values.

## 0.28.0

## 0.27.1

## 0.27.0

### Minor Changes

- [#638](https://github.com/OpenSaasAU/stack/pull/638) [`95560e4`](https://github.com/OpenSaasAU/stack/commit/95560e4db69ae390131f02c357c7c0e0b82d4304) Thanks [@borisno2](https://github.com/borisno2)! - Wire the edit page onto the relationship-options primitive so relationship dropdowns are fast and live-searchable. The item-form preparation now fetches a bounded, take-limited window via `getRelationshipOptions` instead of an unbounded `findMany({})` per relationship field, always unioning the current value's id(s) so its label renders even outside the window.

  `ComboboxField` (single) and `RelationshipManager` (many) gain debounced live search: typing narrows results against the label field via the `relationshipOptions` serverAction op, without any wiring changes required in host apps — `ItemForm`/`SingletonView` already pass `serverAction` and `listKey` through.

  ```typescript
  // No config changes needed — AdminUI's edit page picks this up automatically.
  // A field's relationship dropdown now:
  // 1. Renders a bounded initial window (default 50) with the current value's label always visible
  // 2. Debounces typed input and searches server-side via context.serverAction({ action: 'relationshipOptions', ... })
  ```

  Components without a wired `serverAction` (e.g. custom usages of `ComboboxField`/`RelationshipManager`) fall back to client-side filtering over the initial window, unchanged from previous behavior.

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

- [#639](https://github.com/OpenSaasAU/stack/pull/639) [`3b2beb7`](https://github.com/OpenSaasAU/stack/commit/3b2beb7fbe64ce34510a5f59e0403a9b2fdab52d) Thanks [@borisno2](https://github.com/borisno2)! - List-page relationship cells now render their label via the shared label seam (`getItemLabel`), honouring a related list's `ui.labelField` instead of an inline `name → title → label → id` guess that had drifted from the item form.

- [#664](https://github.com/OpenSaasAU/stack/pull/664) [`37838ef`](https://github.com/OpenSaasAU/stack/commit/37838efbf726b27baa5e1da448d44223c6953e3f) Thanks [@borisno2](https://github.com/borisno2)! - Upgrade TypeScript to v7. `typescript` now resolves to the `@typescript/typescript6` compatibility shim (keeping the classic compiler API available for `typescript-eslint` and Next.js's build-time type-checking, neither of which support TS 7's restructured package yet), while `@typescript-eslint/eslint-plugin` is bumped to 8.63.0 to match. The CLI's Node-build compiler step (ADR-0011) now shells out to `tsc` instead of the removed synchronous `Program` API, using its own pinned native TS 7 binary via a new `@typescript/native` dependency.

## 0.26.0

## 0.25.0

### Patch Changes

- [#607](https://github.com/OpenSaasAU/stack/pull/607) [`61547be`](https://github.com/OpenSaasAU/stack/commit/61547beb5ec7d4aff30753849e36a738c49c91e4) Thanks [@borisno2](https://github.com/borisno2)! - Fix `ui.listView.initialSort` applying sort client-side instead of as a DB-level `orderBy`

  Previously, `initialSort` was applied to the already-fetched page in memory, meaning a 500-row list with `initialSort: { field: 'sentAt', direction: 'desc' }` would only show the 50 most recent rows of the _current page_ rather than the 50 most recent rows overall. The sort is now passed as `orderBy` to `findMany` so pagination and sorting compose correctly.

  Column-header clicks also now navigate with a `?sort=field:direction` URL param (instead of mutating local state), so subsequent sorts are also DB-level and work correctly across pages.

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

### Minor Changes

- [#543](https://github.com/OpenSaasAU/stack/pull/543) [`4de6a3b`](https://github.com/OpenSaasAU/stack/commit/4de6a3b35ff2337fbd32f285e6c0cc63a0b2d2cf) Thanks [@borisno2](https://github.com/borisno2)! - Handle `autoCreate: false` singletons and access-denied reads in the AdminUI singleton editor.

  When a singleton's `get()` returns no record, `SingletonView` now disambiguates the two reasons a singleton can be empty and renders the safe affordance:
  - **`autoCreate: false` with no row yet** (query + create allowed): renders a create-on-first-save form (reuses `ItemFormClient` in `mode="create"`). Core assigns the singleton `id` and enforces the single-record constraint on save, so the form sends only the user-entered field data.
  - **`query` access denied**: renders a friendly "no access" message — never an editable or create form.
  - **create denied (autoCreate: false, no row)**: renders a friendly "no record yet" message instead of an unusable form.

  An update-denied singleton still renders the edit form, but the save fails gracefully via the server action's denied envelope. The happy path (a record exists → edit form) and non-singleton lists are unchanged.

- [#542](https://github.com/OpenSaasAU/stack/pull/542) [`ef6ce9a`](https://github.com/OpenSaasAU/stack/commit/ef6ce9a3d9c8c129626d98640004c2c0bf84b656) Thanks [@borisno2](https://github.com/borisno2)! - Render a single-record editor for `isSingleton` lists in `AdminUI`

  A list configured with `isSingleton: true` now renders a single-record editor at
  its bare `[list]` route instead of a list table. The new `SingletonView`
  component resolves the record via the singleton `get()` operation (which
  auto-creates the row with field defaults when absent) and reuses the existing
  `ItemFormClient` in edit mode, so field rendering, validation, and the existing
  `serverAction` save path all apply unchanged. Non-singleton lists are
  unaffected and still render the table.

  ```typescript
  // opensaas.config.ts
  lists: {
    SiteSettings: list({
      isSingleton: true,
      fields: {
        siteName: text(),
        supportEmail: text(),
      },
    }),
  }
  ```

  Visiting `/admin/site-settings` now shows an "Edit Site Settings" form for the
  single record rather than a one-row list.

- [#544](https://github.com/OpenSaasAU/stack/pull/544) [`581ef89`](https://github.com/OpenSaasAU/stack/commit/581ef89975e41a359b0a92c4808fbcdee7fe1607) Thanks [@borisno2](https://github.com/borisno2)! - Add first-class singleton presentation to the admin Navigation and Dashboard

  Singleton lists (`isSingleton`) are now visually distinguished from ordinary lists:
  - **Navigation:** singletons render under a dedicated "Settings" group with a gear
    icon, separate from the standard "Lists" group. Each still links to its
    single-record editor (`/<basePath>/<url>`). The "Settings" group is omitted when
    there are no singletons (and the "Lists" group is omitted when there are only
    singletons).
  - **Dashboard:** singletons appear in their own "Settings" section with a
    "Configure" affordance instead of the misleading "N items" count (a singleton's
    count is always 0 or 1). The Dashboard no longer calls `count()` for singletons.

  Non-singleton lists are unchanged.

- [#545](https://github.com/OpenSaasAU/stack/pull/545) [`f2cc754`](https://github.com/OpenSaasAU/stack/commit/f2cc754e34b07a427168ddb11cfc33d74457af82) Thanks [@borisno2](https://github.com/borisno2)! - Suppress create/delete affordances and redirect sub-routes for singleton lists in the admin UI.

  Singleton lists (`isSingleton: true`) have a single record edited at their bare `[list]` route, so the create and delete affordances no longer apply:
  - The Dashboard "Quick Actions" no longer renders a "Create {list}" link for singletons (only standard lists). The Quick Actions card is hidden entirely in a singleton-only admin.
  - The singleton editor (`SingletonView`) no longer renders a Delete control. A new optional `canDelete` prop (default `true`) on `ItemFormClient` controls this; non-singleton edit forms keep their Delete button.
  - The singleton sub-routes `/admin/<list>/create` and `/admin/<list>/<id>` now server-side `redirect()` to the bare editor `/admin/<list>`, so old links keep working.

  Non-singleton create/delete affordances and routing are unchanged.

## 0.22.0

## 0.21.0

### Minor Changes

- [#417](https://github.com/OpenSaasAU/stack/pull/417) [`ed1c9f5`](https://github.com/OpenSaasAU/stack/commit/ed1c9f532b77ef59d7a845731e6a6116904a859e) Thanks [@borisno2](https://github.com/borisno2)! - Unify the item-form logic behind a shared `useItemForm` engine

  The AdminUI form (`ItemFormClient`) and the standalone `ItemCreateForm`/
  `ItemEditForm` each carried their own near-identical copy of the form state,
  the relationship-to-`connect` submit transform, the clear-error-on-change
  behaviour, and the error/pending handling. That logic now lives once in a
  `useItemForm` hook (with pure, exported `transformItemFormData`,
  `transformInitialData`, and `getEditableFields` helpers); each form supplies
  only an `onSubmit` adapter and renders the returned state.

  Behaviour is unified to the superset: every form now applies the relationship
  transform, the password `{ isSet }` skip for unchanged passwords, and
  system-field filtering. The transform logic is covered by unit tests for the
  first time.

  No public API change — `ItemCreateForm`, `ItemEditForm`, and the AdminUI form
  keep their existing props.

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

- [#412](https://github.com/OpenSaasAU/stack/pull/412) [`9696f98`](https://github.com/OpenSaasAU/stack/commit/9696f9800284f94e21e14c31a716de4b48d736e5) Thanks [@borisno2](https://github.com/borisno2)! - Refactor `FieldRenderer` to use data-presence checks instead of `fieldConfig.type` comparisons

  `FieldRenderer` no longer checks `fieldConfig.type` to decide which props to pass to field
  components. Field-specific UI props (select options, relationship items/key/many) are now derived
  from the serialised field config using data-presence checks (`fieldConfig.options`, `fieldConfig.ref`)
  — the same self-contained pattern used for Prisma and TypeScript generation.

  **For users:** no changes required. Field rendering behaviour is unchanged.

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

## 0.1.7

### Patch Changes

- Updated dependencies [372d467]
  - @opensaas/stack-core@0.1.7

## 0.1.6

### Patch Changes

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

- Updated dependencies [d013859]
  - @opensaas/stack-core@0.1.4

## 0.1.3

### Patch Changes

- efe2357: fix getting started package imports
  - @opensaas/stack-core@0.1.3

## 0.1.2

### Patch Changes

- @opensaas/stack-core@0.1.2

## 0.1.1

### Patch Changes

- 9a3fda5: Add JSON field
- 045c071: Add field and image upload
- Updated dependencies [9a3fda5]
- Updated dependencies [f8ebc0e]
- Updated dependencies [045c071]
  - @opensaas/stack-core@0.1.1
