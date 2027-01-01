# Admin screens

Read this before you change `packages/ui`, or the filter grammar in `packages/core/src/filter`. How an app uses these parts is in `docs/content/reference/ui.md`. The rules and what checks each one are in [rule-coverage.md](../adr/rule-coverage.md), under this page's path.

## Customising

- An app restyles the admin with theme tokens, `className` and Slots, or composes its own page. Nothing swaps a primitive inside `AdminUI`: a swapped `Button` changes behaviour everywhere, so every bug report becomes suspect.
- Slot names (`data-slot`) and `NavLink`'s props are public. Renaming one breaks an app's CSS with no error.
- The Chrome slot replaces the whole sidebar. Host links are passed where `AdminUI` is mounted, never in `UIConfig`, because core has no React and could only carry icon names.

## Filters

- A query is an AND of terms. A term is a Filter token or an OR group, and groups do not nest.
- Core owns the parser and the serialiser. The admin UI calls them, because a second grammar would read a saved URL differently.
- Text that does not map to a filter becomes free text. It is never dropped, which would widen the results, and never negated, which would let someone test a field they cannot read.
- "Is not" keeps rows with no value. SQL drops them, and nobody filtering for "not Product" means that.
- Skip a token with no value yet, such as `role:`. Matching on an empty string would match every row.
- Suggestions come from the config, never from the stored values, so there is no endpoint that lists values to secure.
- A plain day in a URL is the UTC day, so a shared link names the same rows for everyone. A plain day in a Preset view is the viewer's local day. The time zone comes from a cookie, so use it only to pick which rows a filter names, never for access.

## Relationship tables

- Removing a row unlinks it unless the config says `removeAction: 'delete'`, because the admin cannot know whether other records share that row.
- Across a junction list, removing a row deletes the junction row and never the far record. Adding one creates a junction row. Each needs the junction list's own access.
- The server sets the link to the parent from `field` and `parentId`. It ignores a link in the payload.
- An unlink names the parent the screen showed. The server refuses it if the row has moved since, so nobody undoes another person's change.

## Saving

- Edge writes go first and are not rolled back. If a later step fails, say the save was partial.
- After a partial save, only the edges still outstanding are sent again.
- Forms and cells send the values they opened with, and the server refuses a save over a value someone else changed. It locks the row before comparing, or two saves could both pass. `context.db` and MCP writes have no such check: the last write wins.
- Never drop a value the form cannot write. Throw, or the save reports success without it.

## Browser and Radix traps

- React sends a submit through portals, so a form in a drawer must stop its submit event or the form behind it saves too.
- `pending` state is not set before a second click arrives. Guard a link click with a ref, or a double click links twice.
- Radix Select treats `undefined` as uncontrolled and keeps the old label, so pass `''` for `null`.
- `new Date('2026-09-11')` is UTC midnight, which is the day before in New York. Build a calendar day from its parts.
- Chrome sets `valueMissing` as well as `badInput` on a number it cannot parse. Check `badInput` first, or the field says "required" when it holds text.
- Signing out reloads the page, and so does a page restored by the Back button. Otherwise the cached admin still shows the signed-in user.

## Tests

- A component that renders `next/link` cannot run in Vitest browser mode, so test it in the happy-dom suite. Open Radix popups and plain CSS overrides need the browser suite.
- The router never awaits nested server components. Assert which component type `AdminUI` chose instead of rendering it.

## Replaces

The full text of each record is in Git history:

- [ADR-0016](https://github.com/OpenSaasAU/stack/blob/b98b69c85c7308cefed564a71d3806274fabd873/docs/adr/0016-component-customization-restyle-or-compose-never-swap.md): restyle or compose, never swap
- [ADR-0017](https://github.com/OpenSaasAU/stack/blob/b98b69c85c7308cefed564a71d3806274fabd873/docs/adr/0017-filter-grammar-is-an-and-only-url-contract.md): the first filter grammar
- [ADR-0018](https://github.com/OpenSaasAU/stack/blob/b98b69c85c7308cefed564a71d3806274fabd873/docs/adr/0018-relationship-table-row-removal-disconnects-by-default.md): removing a relationship row
- [ADR-0021](https://github.com/OpenSaasAU/stack/blob/b98b69c85c7308cefed564a71d3806274fabd873/docs/adr/0021-admin-chrome-is-a-replaceable-slot.md): the Chrome slot
- [ADR-0083](https://github.com/OpenSaasAU/stack/blob/b98b69c85c7308cefed564a71d3806274fabd873/docs/adr/0083-the-filter-grammar-gains-or-groups-and-negation.md): OR groups and negation
- [ADR-0087](https://github.com/OpenSaasAU/stack/blob/b98b69c85c7308cefed564a71d3806274fabd873/docs/adr/0087-a-presets-plain-days-are-the-viewers-local-days.md): days in Preset views
- [ADR-0102](https://github.com/OpenSaasAU/stack/blob/b98b69c85c7308cefed564a71d3806274fabd873/docs/adr/0102-the-admin-ui-takes-edges-from-the-server-and-reports-partial-saves.md): edges, saving and browser workarounds
- [ADR-0098](https://github.com/OpenSaasAU/stack/blob/a437825691e8c29ebab0431b87f4d901574c43c8/docs/adr/0098-core-invariants-that-look-like-accidents.md): empty filter tokens
