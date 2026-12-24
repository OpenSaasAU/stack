---
'@opensaas/stack-ui': minor
---

The Admin UI runs on 0.44's secured surface, and shows a session only what its access rules allow. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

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
