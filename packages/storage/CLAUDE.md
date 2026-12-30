# @opensaas/stack-storage

`file()` and `image()` fields with pluggable storage. `packages/storage-s3` and `packages/storage-vercel` are the optional providers.

## Where to look

| Task touches                                           | Read                                                  |
| ------------------------------------------------------ | ----------------------------------------------------- |
| Fields, providers, runtime helpers, custom providers   | `docs/content/reference/storage.md`                   |
| What is checked on upload, and what the app must do    | `docs/content/reference/storage.md`, section Security |
| Setting up local, S3 or Vercel Blob storage            | `docs/content/how-to/storage.md`                      |
| Why a type, path or metadata check is written that way | `docs/topics/files-search-and-field-formats.md`       |

## Map of `src/`

- `fields/`: the two builders and their upload hook. `providers/`: the local provider.
- `runtime/`: upload, delete and the provider registry. `utils/`: type checks and image work.

## Rules

### Security

- **Judge an upload by its effective type**, never by the client's claim or filename. The extension and content type follow it.
- **One parser reads a declared type.** Every check goes through `resolveEffectiveMimeType`, so two checks cannot disagree.
- **Active content is refused unless the field names the exact type.** A new type a browser can run goes in `ACTIVE_MIME_TYPES`.
- **`image()` trusts the bytes, `file()` does not read them.** Check `maxFileSize` before decoding.
- **A write may carry only the metadata its own row already stores**, except under `sudo()`. Otherwise a session could aim cleanup at another row's file.
- **Cleanup uses the field's configured provider**, never the one a stored value names.
- **A provider refuses a name that is not one plain segment** in `download`, `delete` and every URL method, before joining a prefix.
- `delete()` succeeds when the file is already gone.

### Structure

- **The upload happens in the field's `resolveInput`**, so list access gates it. Do not add an upload endpoint.
- The upload is not atomic with the write. A refused write deletes its upload in `afterTransaction`, so a file can stay behind only when that delete fails or the process stops.
- **This package never imports `-s3` or `-vercel`.** The host registers the provider it uses with `registerStorageProvider`; the `storage-no-provider-packages` pattern checks it.
- Reading a row never builds a provider: only an upload, a delete or a URL does.
- A field stores one JSON column. `db: { columns: 'keystone' }` spreads it over the existing ones, for a migration from Keystone.
