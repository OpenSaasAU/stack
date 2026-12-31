# Files, search and field formats

Read this before you change `packages/storage*`, `packages/rag`, `packages/tiptap` or core's `password()`, `calendarDay()` or `json()` field, or add a field whose value JSON can't carry. How an app uses them is in the [storage](../content/reference/storage.md), [RAG](../content/reference/rag.md) and [Tiptap](../content/reference/tiptap.md) references. The rules and what checks each one are in [rule-coverage.md](../adr/rule-coverage.md), under this page's path.

## Judging an upload

- `image()` judges an upload by its bytes, and `file()` by its declared type. `file()` never reads the bytes, so an app that accepts only some types checks them itself.
- Read a declared type only through the parser in `utils/upload.ts`. `mime-types` accepts looser shapes than a browser does, so a second reader could pass what the browser then runs.
- Keep the type's pattern anchored at `^`. Without it, a long run of spaces in an upload's header takes quadratic time.
- `unknown/unknown`, `application/unknown` and `*/*` are stored as `application/octet-stream`, and no field can opt in to them. They make a browser guess from the bytes.
- A type a web server can run, such as PHP, is stored as `application/octet-stream` with a `.bin` name unless the field names that exact type or extension. A wildcard does not count.
- Check `maxFileSize` before sharp opens the image, so an oversized file never costs a decode.

## Names and paths

- A provider is what keeps a file inside its folder or prefix. With `generateUniqueFilenames: false` it reduces a path-shaped name to its last segment, on both `/` and `\`.
- `filename` is stored raw and `url` percent-encoded. A provider never decodes, because Next.js has already decoded a route's `params` once.
- Clean up by the recorded `filename`. Fall back to `url` only for older rows that have none.

## Stored metadata

- A write may carry only the metadata its own row already stores, except under `sudo()`. Otherwise a session could aim cleanup at another row's file.
- Cleanup uses the field's own provider, never the one the metadata names. A stored value must not choose which storage a delete reaches.
- Metadata is never uploaded again. Only a `File` is.
- `StorageUtils.deleteImage` throws when it is not given full metadata. If it did nothing, a test would pass where production leaves the file behind.
- Count the rows that share a file, and don't stop at the first. Under `LIMIT 1` Postgres skips the index that `db.indexFilename` builds.

## The storage fields' columns

- One JSON column is the default. `db.columns: 'keystone'` maps onto the existing Keystone columns, so a migration drops no column. Moving that data into JSON is destructive, and only ever offered as a choice.
- One nullability decides the column, the TypeScript type and the Zod schema. Decided apart, they once let a `null` through to a `NOT NULL` column.
- Every Keystone column is nullable, so `db.isNullable: false` is refused there. The storage package throws from `getContractField`, because core can't see the parts.
- Make a key optional with `.nullish()` or `.optional()`. In Zod 4 a union with `z.undefined()` still demands the key.

## Vercel Blob

- Never require a token in the constructor. The SDK finds credentials on each call, and a check would break Vercel's own sign-in (OIDC).
- Download with the SDK's `get()`, not `fetch(url)`. A private blob needs a token.

## Search

- An undeclared provider is refused, never swapped for the default one. The provider sets the column's width.
- After a write, read the row again past access control to see whether its text changed. The hook's `item` hides fields the session can't read, so every write would call the provider.
- An embedding arrives after the write commits. A test or seed polls for it and does not sleep.
- Recognise core's refusals by `Error.name`, never `instanceof`. A second copy of core would turn a lasting fault into one that looks worth retrying.
- The search tool checks its own arguments, and names the wrong one. MCP enforces only Zod schemas, and this tool has a JSON Schema.
- `createEmbeddingProvider` keeps its intersected config type. Without it, `{ type: 'ollama' }` compiles with no `dimensions`.
- `openai` is an optional peer, so load it with `import()`. An app without it must still build.
- Seed a create-denied list through `sudo()`. Hooks still run, so its rows get embeddings.
- CI registers a fake provider under the name `ollama`, so the real hook runs with no server.

## Rich text

- Pass `emitUpdate: false` to `setContent` and `setEditable`. Tiptap's default reports the change as an edit, and writes an empty document into an untouched field.
- Compare the serialised value before `setContent`. A parent may store a copy, and setting the same document again moves the cursor while someone types.
- The last-emitted value starts as `undefined`, because a form reset writes `null`.
- Clone the document before `onChange`. Tiptap's `attrs` have no prototype, and a server action corrupts them.
- Re-export `JSONContent`. Generated types use it inside the app, which may not be able to resolve `@tiptap/react`.

## A value JSON can't carry

- Keep the correct TypeScript type, and convert only at the transport that needs it. `bigInt()` is a `bigint` in code and a decimal string over MCP.
- Say so in the field's docs, and test it at that transport. Try each transport, because React's and JSON's rules differ.
- Stop at two forms, the typed value and one serialised form. A third means the type is wrong.

## Core's own fields

- `HashedPassword` keeps the hash in a `#private` field, and `toJSON` and Node's inspect print only `{ isSet }`. A TypeScript `private` field is an ordinary property, so logging or spreading a row would show it. `toString` still returns the hash, for core's own use.
- `comparePassword` answers `false` on any error, so an error can never sign someone in.
- A `calendarDay` is a string all the way through. `pg` writes a `Date` in local time, which can move it a day.
- A required `json()` field refuses `undefined` and `null` itself. `z.unknown()` accepts both, even when the key is missing.

## Replaces

The full text of each record is in Git history:

- [ADR-0006](https://github.com/OpenSaasAU/stack/blob/fc7243c9ec91d1753bade0b8675118826fadfe55/docs/adr/0006-image-file-migration-prefers-multi-column-parity.md): Keystone's image and file columns
- [ADR-0029](https://github.com/OpenSaasAU/stack/blob/fc7243c9ec91d1753bade0b8675118826fadfe55/docs/adr/0029-a-field-may-serialise-differently-from-its-typescript-type.md): a field's type and its wire form
- [ADR-0089](https://github.com/OpenSaasAU/stack/blob/fc7243c9ec91d1753bade0b8675118826fadfe55/docs/adr/0089-storage-trusts-bytes-and-stored-metadata-not-declarations.md): what storage trusts
- [ADR-0090](https://github.com/OpenSaasAU/stack/blob/fc7243c9ec91d1753bade0b8675118826fadfe55/docs/adr/0090-rag-and-tiptap-runtime-constraints.md): RAG and Tiptap
- [ADR-0098](https://github.com/OpenSaasAU/stack/blob/a437825691e8c29ebab0431b87f4d901574c43c8/docs/adr/0098-core-invariants-that-look-like-accidents.md): passwords, calendar days and JSON
