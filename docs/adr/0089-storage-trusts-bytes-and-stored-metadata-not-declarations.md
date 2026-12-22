# Storage trusts bytes and stored metadata, not declarations

Status: accepted

These decisions were recorded as comments in `packages/storage*` until ADR-0088. The [storage reference](../content/reference/storage.md#security) states the security rules for users of the package; this record keeps the reasons for maintainers.

**`image()` judges an upload by its bytes. `file()` judges the declared type, through one strict parser, and never reads the bytes. A write may only point at a file the row already owns.** An app that accepts only some file types checks the bytes itself before the write.

## Types

- Every reader of a declared MIME type (active-content check, accept list, stored extension, provider `contentType`) goes through one strict essence parser in `utils/upload.ts`, because `mime.extension` and friends accept looser shapes than a browser does.
- The essence regex stays anchored at `^`. Unanchored, its whitespace run is quadratic on attacker-controlled part headers (PR #2198).
- Placeholder types normalise to `application/octet-stream`: `unknown/unknown`, `application/unknown` and `*/*` make a browser sniff the bytes.
- Default refusal of active content, and `image()` ignoring the declared type: #1625.
- `uploadImage` checks `maxFileSize` before sharp decodes the buffer, so an oversized file never pays for decoding.

## Paths

- With `generateUniqueFilenames: false`, a traversal-shaped name is reduced rather than refused. The generated extension comes from the sanitised basename, never the raw input, so `path.extname` cannot carry a separator into it.
- The stored `filename` is the raw name and `url` is its percent-encoded form. A provider encodes each path segment in `getUrl` and never decodes: Next.js has already decoded a route's `params` once.
- The shared-file check counts matches rather than taking the first. Under `LIMIT 1` Postgres expects an early match and passes over the index `db.indexFilename` builds.
- Cleanup deletes by the recorded `filename`, falling back to parsing `url` for older rows. The provider, not that fallback, is the containment boundary.
- A metadata-shaped write must equal the row's stored value outside `sudo()`: otherwise a session could point cleanup at another row's file.

## Types of the field

- One nullability drives the column, the TypeScript face and the Zod schema: splitting it let `{ field: null }` type-check and validate into a `NOT NULL` column.
- The storage package, not core, refuses multi-column `db.isNullable: false` because core cannot see the field's column parts. Throwing from `getContractField` makes `generate` report it.
- Field schemas use `.nullish()` or `.optional()`, never a union with `z.undefined()`, because in Zod 4 only the former makes the object key optional.

## Errors

- The `StorageUtils` upload wrappers are `async`, so an options-narrowing throw is a rejected promise like any other upload failure.
- `deleteImage` throws rather than resolving so a Test context is never quieter than production.

## Vercel Blob

- The Vercel Blob provider takes no constructor token: the SDK resolves credentials per call, and a static check would break Vercel OIDC.
- `get()`, not `fetch(url)`: private blobs need a bearer token, and `get()` resolves `null` for a missing blob.

## Checked by

8 of this ADR's rules are checked by a test or pattern. The rules and their checks are listed under ADR-0089 in [rule-coverage.md](rule-coverage.md).
