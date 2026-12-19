# Storage trusts bytes and stored metadata, not declarations

Status: accepted

These decisions were recorded as comments in `packages/storage*` until ADR-0088. `packages/storage/CLAUDE.md` states the security rules for users of the package; this record keeps the reasons for maintainers.

**An upload is judged by what it is, and a write may only point at a file the row already owns.**

## Types

- Every reader of a declared MIME type (active-content check, accept list, stored extension, provider `contentType`) goes through one strict essence parser in `utils/upload.ts`, because `mime.extension` and friends accept looser shapes than a browser does.
- The essence regex stays anchored at `^`. Unanchored, its whitespace run is quadratic on attacker-controlled part headers (PR #2198).
- Placeholder types: `unknown/unknown`, `application/unknown` and `*/*` make a browser sniff the bytes.
- Default refusal of active content, and `image()` ignoring the declared type: #1625.
- `uploadImage` checks `maxFileSize` before sharp decodes the buffer, so an oversized file never pays for decoding.

## Paths

- A traversal-shaped name is reduced rather than refused. The generated extension comes from the sanitised basename, never the raw input, so `path.extname` cannot carry a separator into it.
- Cleanup deletes by the recorded `filename`, falling back to parsing `url` for older rows. The provider, not that fallback, is the containment boundary.
- Metadata-shaped writes: otherwise a session could point cleanup at another row's file.

## Types of the field

- One nullability: splitting it let `{ field: null }` type-check and validate into a `NOT NULL` column.
- The storage package, not core, refuses multi-column `db.isNullable: false` because core cannot see the field's column parts. Throwing from `getContractField` makes `generate` report it.
- Field schemas use `.nullish()` or `.optional()`, never a union with `z.undefined()`, because in Zod 4 only the former makes the object key optional.

## Errors

- The `StorageUtils` upload wrappers are `async`, so an options-narrowing throw is a rejected promise like any other upload failure.
- `deleteImage` throws rather than resolving so a Test context is never quieter than production.

## Vercel Blob

- No constructor token: the SDK resolves credentials per call, and a static check would break Vercel OIDC.
- `get()`, not `fetch(url)`: private blobs need a bearer token, and `get()` resolves `null` for a missing blob.

## Checked by

From [rule-coverage.md](rule-coverage.md).

- `unknown/unknown`, `application/unknown` and `*/*` normalise to `application/octet-stream`, and `acceptedMimeTypes` cannot opt in to them: `packages/storage/tests/mime-essence.test.ts`
- `uploadFile` refuses active content types by default, and `image()` uses the format sharp decodes as its effective type: `packages/storage/tests/upload-utils.test.ts`, `packages/storage/tests/mime-essence.test.ts`
- With `generateUniqueFilenames: false` a traversal-shaped name is reduced to its basename on both separators: `packages/storage/tests/local-provider.test.ts`, `packages/storage-s3/tests/key-containment.test.ts`, `packages/storage-vercel/tests/pathname-containment.test.ts`
- A metadata-shaped write is accepted only when it equals the row's stored value, or under `sudo()`: `packages/storage/tests/metadata-trust.test.ts`
- One resolved nullability drives a storage field's column, TypeScript face and Zod schema: `packages/storage/tests/field-zod-schema.test.ts`
- The storage package refuses `db.isNullable: false` in multi-column mode by throwing from `getContractField`: `packages/storage/tests/field-zod-schema.test.ts`
- `StorageUtils.deleteImage` throws on a value that is not full `ImageMetadata`: `packages/storage/tests/storage-utils.test.ts`
- The Vercel Blob provider requires no token in its constructor and downloads through the SDK's `get()`: `packages/storage-vercel/tests/vercel-blob-provider.test.ts`
