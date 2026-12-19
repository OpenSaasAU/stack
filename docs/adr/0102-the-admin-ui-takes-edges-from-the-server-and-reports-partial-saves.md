# The admin UI takes edges from the server and reports partial saves

Status: accepted

These were comments in `packages/ui/src` and `packages/ui/tests` until ADR-0088. ADR-0050 (edges are written against the list that owns the foreign key) is the background.

## Edges

- Create-and-link sets the back-reference on the server from `field` and `parentId`. The client payload is never trusted for it, and the related list's create access and hooks govern the write.
- Unlinks carry the believed parent so a concurrent re-point is refused rather than silently reverted (#1358).
- Link clicks: `pending` state does not settle before the next click handler runs. A double click would otherwise create the edge twice on a junction without a unique pair index.
- A to-many is counted only where a column shows the count. Naming a relation in the read suppresses the engine's declared-dependency widening for it, and masks the reduced relation to `[]` for the rules and computed fields that read it.
- `ListTable` receives raw relationship values, not `ListView`'s access-scoped counts, so its synthesised field config omits `many` and `RelationshipCell` renders values rather than a count (#748).
- The details card form holds only scalar, to-one and picker fields, so Save stays one update with one hook pass. Relationship tables are never part of the form payload (#734).
- For a to-many with its own edge control, only the read-only reason this branch set is replaced (`ui.readOnly` keeps its own), and only for a field rendered as a table, since a picker-demoted field has no table to point to.
- A ref naming an undeclared list would make `shouldHaveForeignKey` throw. Generate refuses that config, so at render time the field is left alone rather than failing the page.

## Saving an item

- Edge writes first: `onSubmit` navigates away on success, and a revert has to happen while the form is still shown. Edge writes go to another list and are not rolled back, which is why a later failure is partial.
- The advancing edge-diff baseline means a retry after a partial denial resends only the outstanding edges.
- A to-many selection that reaches the transform (a standalone form serialising its own configs) throws `UnwritableRelationshipError` instead of being dropped from a payload that would then report success.
- Numeric ids a custom control hands back for an `int autoincrement` list are stringified at the id boundary. Dropping them would diff as a deselect and clear a foreign key.
- `handleFieldChange` ignores read-only and virtual fields, so a third-party control that ignores `mode='read'` cannot show a value the submit then discards.
- A portalled form stops its submit event, because React bubbles submit through portals and the enclosing form would submit too.
- Focus on a failed submit goes to value controls only, since a field's first button can be its Remove, which Enter would then press. It waits on `isPending`, because controls stay disabled, and unfocusable, until the transition settles.
- A number input holding unparseable text reports `valueMissing` in Chrome too, so emptiness is `valueMissing` without `badInput`.
- `useFieldValidity` marks the field in a layout effect, so the mark exists before the next event can submit the form.

## Values

- `decimal()` values arrive as numeric strings from Prisma 8's `pg/numeric@1` codec, never as a `decimal.js` `Decimal`, so cells render them unchanged (see the amendment to ADR-0029).
- `TextCell`, the fallback for unregistered field types, shows a placeholder for plain objects and arrays instead of `[object Object]`, but renders class instances with their own `toString` (`Decimal`, `Date`) as they are.
- `calendarDay` conversions: `new Date('YYYY-MM-DD')` is UTC midnight and shows the previous day west of Greenwich.
- Required text on clear: `text()` validation answers `''` with "is required" while `null` only gets "must be text".
- `isRelatedRowShape` takes `object`, so deleting the caller's `value === null` check becomes a type error that a cast would hide.
- Control ids combine `useId` with the field name, because a create drawer can sit over a form holding a field of the same name.
- A pending upload is recognised by duck typing, not `instanceof File`, so the check works during SSR.

## Radix, Next.js and browser behaviour

- Radix Select reads `undefined` as uncontrolled and keeps showing the last picked value after a clear, so `null` is passed as `''`.
- The Select clear control is a separate button, not a list item, because Radix typeahead on the closed trigger could reach it and clear the value with one keypress.
- The create drawer's form is its own component, so Radix unmounting the portalled content on close resets `useItemForm` state with no manual reset.
- `ConfirmDialog` records its opener and restores focus itself, because callers open it from state and Radix has no trigger to return focus to.
- The mobile drawer focuses the first nav link itself, because Radix skips links when choosing the first tabbable and lands on the theme toggle.
- The drawer also closes on `popstate`, because going back to the same pathname with a different query does not change `pathname`. Its 48rem media query must match Tailwind's `md` breakpoint, since CSS switches the layout and the query only closes an open drawer.
- Blur into a portalled overlay the cell editor opened (a Select listbox, a date picker) does not commit the edit.
- The cell edit trigger has no `aria-label`, so its accessible name stays the cell value and row and cell names match the read-only table.
- `<main>` carries a scroll margin, so a focused control the browser scrolls into view is not left under the sticky top bar.
- After a bulk delete, `router.refresh()` runs before page 1 is pushed, so Next's client Router Cache does not serve a stale page 1.
- Sign-out reloads with `window.location.reload()`. `router.push` would let Next's client cache show the signed-in admin on Back, and a hard-coded path would skip `basePath`.
- The user menu reloads on a persisted `pageshow`, because a page frozen in the back-forward cache still shows the user after they sign out.
- Bulk selection is keyed on the active search filter (#733).
- On an avatar-enabled list only a per-field `ui.cell` replaces the avatar label cell. A `ui.fieldType` hint does not, matching how `ui.cell` outranks `ui.fieldType` in the cell chain.
- `useRowSelection` notifies same-document subscribers through an in-module listener map, because the `storage` event does not fire for writes from the same document.
- `useBulkStatus` defers its unmount cleanup a tick, so a remount in the same commit can take the stored entry before it is removed.
- `useRelationshipSearch` counts pending requests rather than holding a boolean, because the debounced search and the `loadOnOpen` fetch can overlap and a boolean would flash "no results". `awaitingResults` includes the debounce wait, so Enter cannot pick a row from the previous query's results.
- The combobox keeps DOM focus on the input and names the active option with `aria-activedescendant`. Enter clicks the active option, so its own `onClick` runs.
- With text in the combobox, Home and End move the caret, per the ARIA combobox pattern. Enter ignores key repeat, since the press that opened the picker can still be held. Tab is prevented and closes the picker, because the popover loops focus and the input is its only tab stop.

## Tests

- The client-graph scan reads each included module's own imports, not the bundle's, because `next dev` keeps a module whole where esbuild tree-shakes an unused builtin import. It starts from code-contributing modules, because core's root barrel re-exports server modules that only `sideEffects: false` keeps out.
- Composites that render `next/link` (such as `ListTable`) cannot run in Vitest browser mode and are covered by the happy-dom suite (#709). Portalled and open-state Radix parts, and the plain-CSS override proof, live in the browser-mode suite (#708).
- Routing tests assert which component type `AdminUI` chose rather than rendering it, because the router selects nested server components without awaiting them.
- The test renderer cannot render the async relationship-table server components, so `ItemFormCountStrip` tests thread the same pipeline functions `ItemViewLayoutView` calls.
- `React.Children.toArray` clones elements to assign keys, which breaks `toBe` identity, so the navigation slot test walks the raw children arrays.
- `prepareItemForm` tests mock `getRelationshipOptions` at its function boundary, since core pins it against its `QueryRunnerContext` seam, rather than hand-faking `AccessContext` (#1373).
- `COLOR_TOKENS` is a hand-written list, not derived from a preset, so a preset dropping a token or the stylesheet gaining one fails a test instead of falling through to another preset.

## Checked by

From [rule-coverage.md](rule-coverage.md).

- An unlink carries the parent the form believes, and the server refuses it when a concurrent write re-pointed the row: `packages/ui/tests/components/ItemFormEdgeWrites.test.tsx`
- A link click is guarded by a ref, not `pending` state: `packages/ui/tests/components/RelationshipLinkControl.test.tsx`
- Edge writes go first and a denial stops the submit; a later failure reports the save as partial: `packages/ui/tests/lib/useItemForm.test.ts`
- The edge-diff baseline advances to what the writes persisted: `packages/ui/tests/lib/useItemForm.test.ts`
- `calendarDay` conversions in the admin use local date components, never an ISO parse: `packages/ui/tests/components/CalendarDayField.test.tsx`
- A required text field keeps `''` on clear: `packages/ui/tests/components/ClearToNull.test.tsx`
- Bulk selection clears on a filter change and survives paging and sorting: `packages/ui/tests/components/RowSelection.test.tsx`, `packages/ui/tests/components/ListViewTableControls.test.tsx`
