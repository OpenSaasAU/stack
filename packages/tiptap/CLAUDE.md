# @opensaas/stack-tiptap

The `richText()` field. It is also the worked example of a third-party field package: it changes nothing in core.

## Where to look

| Task touches                                          | Read                                            |
| ----------------------------------------------------- | ----------------------------------------------- |
| Options, features, custom extensions, troubleshooting | `docs/content/reference/tiptap.md`              |
| Writing a field package like this one                 | `docs/content/how-to/custom-fields.md`          |
| What a stored document may contain                    | `docs/content/reference/tiptap.md`              |
| Runtime constraints                                   | `docs/topics/files-search-and-field-formats.md` |

## Map of `src/`

- `fields/richText.ts`: the builder. `features/`: which marks and nodes are allowed.
- `components/`: `TiptapField` for the form, `TiptapCell` for the table, `register.ts` for both.

## Rules

- **One mapping from features to extensions.** `richTextExtensions()` serves the editor and the server check, so they cannot disagree about what is allowed.
- **The server refuses and never cleans up.** `createFeatureCheck()` runs after the size and depth caps, and its message never repeats what the caller sent.
- **A link goes through `isAllowedHref`.**
- **Set `immediatelyRender: false`** on every `useEditor`, or the page fails to hydrate.
- **`components/register` runs in the browser.** Import it from a client component the page renders.
- **The table shows a plain-text excerpt**, never the raw JSON.
- **Required means it has content.** A document with no text and no other node is refused.
- The value is JSON in one column. Type it as `JSONContent`, never `any`.
- Only the root, `/fields` and `/components/register` are exported. A config imports `/fields`, which reaches no component.
