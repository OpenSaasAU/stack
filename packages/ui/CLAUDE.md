# @opensaas/stack-ui

The admin interface and the parts it is made of, on shadcn/ui primitives.

## Where to look

| Task touches                                                     | Read                                    |
| ---------------------------------------------------------------- | --------------------------------------- |
| What a component does, its props, item and list pages            | `docs/content/reference/ui.md`          |
| Composing, replacing or embedding parts of the admin             | `docs/content/how-to/composability.md`  |
| A field or cell component, and registering it                    | `docs/content/how-to/custom-fields.md`  |
| Colours, dark mode, pinning one scheme                           | `docs/content/how-to/theming.md`        |
| Server actions the admin sends                                   | `docs/content/reference/context-api.md` |
| Edges, partial saves, stale forms, Radix and browser workarounds | ADR-0102                                |

## Entry points

| Import                             | Holds                                                                      | Client module may import it |
| ---------------------------------- | -------------------------------------------------------------------------- | --------------------------- |
| `@opensaas/stack-ui`               | `AdminUI` and everything it reaches                                        | No                          |
| `/server`                          | `serializeFieldConfigs`, `serializeItemForForm`, `ServerActionInput`       | No                          |
| `/standalone`                      | `ItemCreateForm`, `ItemEditForm`, `ListTable`, `SearchBar`, `DeleteButton` | Yes                         |
| `/fields`, `/cells`, `/primitives` | Inputs, table cells, shadcn/ui parts and their registries                  | Yes                         |

## Rules

### What the browser receives

- **Serialise for the session.** `serializeFieldConfigs` drops a field the session can never read and marks one it cannot write. There is no version without a session.
- **`serializeItemForForm` reads the row itself**, so a row from `sudo()` or `unsafe` cannot reach a form.
- **A hidden value is `{ hiddenFromSession: true }`.** Show it as hidden and never submit it.
- **Apply `ui.valueForClientSerialization` before a value crosses.** Functions never cross.
- **Client checks are for comfort.** The server decides access and validation again, so never rely on a disabled control.

### Components

- **No switch on field type.** `FieldRenderer` picks `ui.component`, then `ui.fieldType` in the registry, then `type`.
- **`FieldRenderer` passes every other `ui` option to the component as a prop**, so a new option needs no change here.
- **Registration runs in the browser.** Import the registering module from a client component the page renders. In a server `page.tsx` it does nothing.
- **A control handles read-only and hidden values, a clear to `null`, and a label.** Look at a neighbour in `src/components/fields/` first.
- **The host builds `context`** and passes it, `config` and `serverAction` to `AdminUI`. Sign Out appears only with `onSignOut`.
- Colours are defined once with `light-dark()` in the token sheet. Use tokens, never a `.dark` block or a raw colour.

### Forms

- `useItemForm` is the one submit path, for the admin and the standalone forms.
- Save writes changed fields only. To-many edges are written first, each against the list that owns the foreign key.
- A standalone form's `onSubmit` returns `{ success: false, error }` when a write returns `null`.

## Tests

- `pnpm test` runs in happy-dom. Layout, focus and real keyboard behaviour go in `tests/browser`, run with `pnpm test:browser`.
- Query by role and label, as a person finds a control.
