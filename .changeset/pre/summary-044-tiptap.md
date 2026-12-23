---
'@opensaas/stack-tiptap': minor
---

`richText()` describes its column through 0.44's contract-shaped field builder. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

- `richText({ features })` sets a feature set that the server enforces on writes and the editor is built from.
- A document must be a Tiptap `doc` of at most 1,000,000 characters of JSON and 100 levels deep.
- `RichTextContent` from `@opensaas/stack-tiptap/render` renders a document on the server, read-only, without `dangerouslySetInnerHTML`.
- Enter in the link box applies the link instead of submitting the form.
