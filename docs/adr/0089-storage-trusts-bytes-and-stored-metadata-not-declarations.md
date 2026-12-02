# Storage trusts bytes and stored metadata, not declarations

Status: accepted

These decisions were recorded as comments in `packages/storage*` until ADR-0088. `packages/storage/CLAUDE.md` states the security rules for users of the package; this record keeps the reasons for maintainers.

**An upload is judged by what it is, and a write may only point at a file the row already owns.**

## Types

- Every reader of a declared MIME type (active-content check, accept list, stored extension, provider `contentType`) goes through one strict essence parser in `utils/upload.ts`, because `mime.extension` and friends accept looser shapes than a browser does.
- The essence regex stays anchored at `^`. Unanchored, its whitespace run is quadratic on attacker-controlled part headers (PR #2198).
- `unknown/unknown`, `application/unknown` and `*/*` make a browser sniff the bytes, so they normalise to `application/octet-stream`, and `acceptedMimeTypes` cannot opt in to them.
- `uploadFile` validates the effective type even with no validation config, so active content types are refused by default. `image()` uses the format sharp decodes as its effective type and ignores the declared one (#1625).
- `uploadImage` checks `maxFileSize` before sharp decodes the buffer, so an oversized file never pays for decoding.

## Paths

- With `generateUniqueFilenames: false`, a traversal-shaped name is reduced to its basename on both separators rather than refused. The generated extension comes from the sanitised basename, never the raw input, so `path.extname` cannot carry a separator into it.
- Cleanup deletes by the recorded `filename`, falling back to parsing `url` for older rows. The provider, not that fallback, is the containment boundary.
- A metadata-shaped write is accepted only when it equals the row's stored value, or under `sudo()`. Otherwise a session could point cleanup at another row's file.

## Types of the field

- One resolved nullability drives the column, the TypeScript face and the Zod schema. Splitting them let `{ field: null }` type-check and validate into a `NOT NULL` column.
- The storage package, not core, refuses `db.isNullable: false` in multi-column mode, by throwing from `getContractField` so `generate` reports it. Core cannot see the field's column parts.
- Field schemas use `.nullish()` or `.optional()`, never a union with `z.undefined()`, because in Zod 4 only the former makes the object key optional.

## Errors

- The `StorageUtils` upload wrappers are `async`, so an options-narrowing throw is a rejected promise like any other upload failure.
- `StorageUtils.deleteImage` throws on a value that is not full `ImageMetadata` rather than resolving, so a Test context is never quieter than production.

## Vercel Blob

- The provider does not require a token in its constructor. The SDK resolves credentials per call, and a static check would break Vercel OIDC.
- `download()` uses the SDK's `get()`, not `fetch(url)`, because private blobs need a bearer token, and `get()` resolves `null` for a missing blob.
