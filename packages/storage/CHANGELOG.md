# @opensaas/stack-storage

## 0.52.0

### Patch Changes

- Updated dependencies []:
  - @opensaas/stack-core@0.52.0

## 0.51.1

No changes in this release.

## 0.51.0

### Patch Changes

- [#3056](https://github.com/OpenSaasAU/stack/pull/3056) [`2e245b5`](https://github.com/OpenSaasAU/stack/commit/2e245b5ed05fb4b6f93f5d71c01db55cc456c637) Thanks [@borisno2](https://github.com/borisno2)! - The packages' own tests no longer run a second time from the compiled copy in `dist`. Nothing changes for apps.
- Updated dependencies [[`771501a`](https://github.com/OpenSaasAU/stack/commit/771501a7196e87d5f9c71bf8b42a5963f8d513ee), [`1de6cb2`](https://github.com/OpenSaasAU/stack/commit/1de6cb2ee79cdb2f7ad85fc69811812349cbfc38), [`2df6b31`](https://github.com/OpenSaasAU/stack/commit/2df6b31ce933c134763d7ebebdefc1527f902681)]:
  - @opensaas/stack-core@0.51.0

## 0.50.0

### Patch Changes

- [#3054](https://github.com/OpenSaasAU/stack/pull/3054) [`586cc6f`](https://github.com/OpenSaasAU/stack/commit/586cc6f684cc8caa50f6fbbad29a6dbcf26fc592) Thanks [@borisno2](https://github.com/borisno2)! - Report a `UsageError` thrown in a procedure to `onUnexpectedError`, and keep it a `UsageError` when an upload throws it
- Updated dependencies [[`586cc6f`](https://github.com/OpenSaasAU/stack/commit/586cc6f684cc8caa50f6fbbad29a6dbcf26fc592), [`9bb03f7`](https://github.com/OpenSaasAU/stack/commit/9bb03f785b219711ba631cfdd92bc2d18ea06040), [`c3207b6`](https://github.com/OpenSaasAU/stack/commit/c3207b693861b7041ee93111d4a0206d69484dd3), [`632e2c5`](https://github.com/OpenSaasAU/stack/commit/632e2c5036977e1830e40054801813d086ee78db), [`d44be55`](https://github.com/OpenSaasAU/stack/commit/d44be55625547af7a1c874e8af6039770f4a7cca), [`3c3985e`](https://github.com/OpenSaasAU/stack/commit/3c3985e5d6ce40e90397b3f202b33f4770acec69)]:
  - @opensaas/stack-core@0.50.0

## 0.49.0

### Patch Changes

- Updated dependencies [[`fc7243c`](https://github.com/OpenSaasAU/stack/commit/fc7243c9ec91d1753bade0b8675118826fadfe55), [`90e52d5`](https://github.com/OpenSaasAU/stack/commit/90e52d5062d9cd580e73714e40d974fc89518b7e), [`0e394fe`](https://github.com/OpenSaasAU/stack/commit/0e394feb98db5f72bb4ccf62344ab6bcdbb1cfdd), [`1fd0612`](https://github.com/OpenSaasAU/stack/commit/1fd0612abf3a9651ef5730650bdd23ef5a3b1568)]:
  - @opensaas/stack-core@0.49.0

## 0.48.0

### Patch Changes

- Updated dependencies [[`a390dba`](https://github.com/OpenSaasAU/stack/commit/a390dba41bbc6a5e0ad9e5a9840bec8d52e09c8d), [`ef6fb1d`](https://github.com/OpenSaasAU/stack/commit/ef6fb1d17d43725cbad95fcc30914db8d0f227fd), [`8e74439`](https://github.com/OpenSaasAU/stack/commit/8e744393840fb829fea19ea4614b47218a94931b), [`59dc97f`](https://github.com/OpenSaasAU/stack/commit/59dc97f961dcb21a9c999c46ba830d4c47cbbf3a), [`9ee71c0`](https://github.com/OpenSaasAU/stack/commit/9ee71c076d27333d8fb5b686060dde3ebd6fd22d)]:
  - @opensaas/stack-core@0.48.0

## 0.47.0

### Patch Changes

- Updated dependencies [[`c1dc93f`](https://github.com/OpenSaasAU/stack/commit/c1dc93f2652fea9535305730f64e92ce8d6dec17)]:
  - @opensaas/stack-core@0.47.0

## 0.46.0

### Patch Changes

- Updated dependencies [[`6c33784`](https://github.com/OpenSaasAU/stack/commit/6c33784814d8d180bd56b6a790d1d57cd508bb77)]:
  - @opensaas/stack-core@0.46.0

## 0.45.0

### Patch Changes

- Updated dependencies [[`dc8511c`](https://github.com/OpenSaasAU/stack/commit/dc8511cd757c941df2ff1e5022146fa878dff446), [`70878c5`](https://github.com/OpenSaasAU/stack/commit/70878c545fa461eb9e0ea29428c655b66914c074)]:
  - @opensaas/stack-core@0.45.0

## 0.44.2

No changes in this release.

## 0.44.1

No changes in this release.

## 0.44.0

### Minor Changes

- [#2841](https://github.com/OpenSaasAU/stack/pull/2841) [`28ff927`](https://github.com/OpenSaasAU/stack/commit/28ff9277f97110193d389d62eeb29111a272838c) Thanks [@borisno2](https://github.com/borisno2)! - `file()` and `image()` describe their columns through 0.44's contract-shaped field builder. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

  **Breaking**

  - Uploads are checked against the bytes actually read, and caller-supplied metadata is not trusted. Active content such as HTML and `+xml` is refused by default.
  - `acceptedExtensions` is checked against the type the file is stored as, not its filename.
  - With no accepted types set, `file()` stores server-executable uploads such as `.php` and `.exe` as inert `.bin` files.
  - A custom `StorageProvider` should encode the filename in `getUrl`.

  **New**

  - `cleanupOnReplace` and `cleanupOnDelete` run only after the write commits, keep a file another row still uses, and a rolled-back write removes its new uploads.
  - With `generateUniqueFilenames: false`, a rejected write no longer overwrites the stored file. A provider can add `move(from, to)` to support it.
  - `db: { indexFilename: true }` indexes the filename, which speeds up that check on a large list.
  - A refused upload shows its reason on the field.

## 0.44.0-rc.29

No changes in this release.

## 0.44.0-rc.28

No changes in this release.

## 0.44.0-alpha.27

No changes in this release.

## 0.44.0-alpha.26

No changes in this release.

## 0.44.0-alpha.25

### Minor Changes

- [#2953](https://github.com/OpenSaasAU/stack/pull/2953) [`e2dad4e`](https://github.com/OpenSaasAU/stack/commit/e2dad4e4c1420a680cfae097b47f8bb46db25539) Thanks [@borisno2](https://github.com/borisno2)! - Let a file or image field index its filename

  Before removing a file, a field checks that no other row still uses it, which scans the table. On a large list, give the check an index:

  ```ts
  attachment: file({ storage: 'documents', db: { indexFilename: true } })
  ```

  It works for the JSON column and the Keystone columns, and adds a migration. A custom field can also ask for a GIN index on its own column with `index: 'gin'` in `getContractField`.

### Patch Changes

- [#2953](https://github.com/OpenSaasAU/stack/pull/2953) [`e2dad4e`](https://github.com/OpenSaasAU/stack/commit/e2dad4e4c1420a680cfae097b47f8bb46db25539) Thanks [@borisno2](https://github.com/borisno2)! - Encode stored filenames in URLs, so stable names with spaces, `#`, `?` or `%` upload and load. A custom `StorageProvider` should encode the name in `getUrl` too

- [#2959](https://github.com/OpenSaasAU/stack/pull/2959) [`6c82858`](https://github.com/OpenSaasAU/stack/commit/6c8285811c0accdbc3102c23dc53cfbe902ce480) Thanks [@borisno2](https://github.com/borisno2)! - `db.indexFilename` is refused at generate on a column that is not `jsonb`, and `opensaas dev` prints config warnings when it holds a change back at start.
  A duplicate value names its fields in the log when the database gives no constraint name, and a blocked delete no longer derives the contract each time.

## 0.44.0-alpha.24

### Patch Changes

- [#2917](https://github.com/OpenSaasAU/stack/pull/2917) [`d644aab`](https://github.com/OpenSaasAU/stack/commit/d644aab9343074b4249a61511a23866561184c1c) Thanks [@borisno2](https://github.com/borisno2)! - Deleting or replacing a file, or uploading under a stable name, no longer loads every row of the list to check whether another row still uses it.

## 0.44.0-alpha.23

### Patch Changes

- [#2842](https://github.com/OpenSaasAU/stack/pull/2842) [`d5ae6a5`](https://github.com/OpenSaasAU/stack/commit/d5ae6a54d254163f2c2a3ee2b325a2a12b251ce7) Thanks [@borisno2](https://github.com/borisno2)! - The admin, storage's reference check and the type generator read foreign-key names, part columns and singleton status from the List member resolver, and a list with no `fields` no longer throws while its members are walked.

- [#1522](https://github.com/OpenSaasAU/stack/pull/1522) [`c322241`](https://github.com/OpenSaasAU/stack/commit/c322241a7a8a293ce6824df13dcb9765cd9479a2) Thanks [@borisno2](https://github.com/borisno2)! - Published tarballs drop source maps and test fixtures and include `CHANGELOG.md`, and the storage packages declare their MIT license.

- [#2837](https://github.com/OpenSaasAU/stack/pull/2837) [`e79f276`](https://github.com/OpenSaasAU/stack/commit/e79f276d2a5ea8a49e70c018a84cd8af5fd5c231) Thanks [@borisno2](https://github.com/borisno2)! - A refused upload (type, size, dimensions, or not an image) now shows its reason on the field in the admin instead of a generic internal error. Provider and credential failures stay redacted.

## 0.44.0-alpha.22

No changes in this release.

## 0.44.0-alpha.21

No changes in this release.

## 0.44.0-alpha.20

No changes in this release.

## 0.44.0-alpha.19

No changes in this release.

## 0.44.0-alpha.18

No changes in this release.

## 0.44.0-alpha.17

No changes in this release.

## 0.44.0-alpha.16

No changes in this release.

## 0.44.0-alpha.15

No changes in this release.

## 0.44.0-alpha.14

No changes in this release.

## 0.44.0-alpha.13

No changes in this release.

## 0.44.0-alpha.12

No changes in this release.

## 0.44.0-alpha.11

No changes in this release.

## 0.44.0-alpha.10

No changes in this release.

## 0.44.0-alpha.9

### Patch Changes

- [#2649](https://github.com/OpenSaasAU/stack/pull/2649) [`b6fe24e`](https://github.com/OpenSaasAU/stack/commit/b6fe24ed3069b90b510dbb41157a6d8687e28400) Thanks [@borisno2](https://github.com/borisno2)! - Remove the type cast in the storage provider registry and the double cast in the local provider test.

## 0.44.0-alpha.8

### Patch Changes

- [#2632](https://github.com/OpenSaasAU/stack/pull/2632) [`1156e6e`](https://github.com/OpenSaasAU/stack/commit/1156e6ea933573dcf0265281273e46e16b6c779c) Thanks [@borisno2](https://github.com/borisno2)! - Remove non-API source comments; behaviour is unchanged. Scaffolded starter templates no longer carry explanatory comments.

- [#2597](https://github.com/OpenSaasAU/stack/pull/2597) [`8b32839`](https://github.com/OpenSaasAU/stack/commit/8b32839fc4c3dcbc659da52684f9e3bd72e6b5f4) Thanks [@borisno2](https://github.com/borisno2)! - The README now states that uploads over 1 MB need `experimental.serverActions.bodySizeLimit` set in `next.config.js`.

- [#2588](https://github.com/OpenSaasAU/stack/pull/2588) [`8938ac9`](https://github.com/OpenSaasAU/stack/commit/8938ac9663a2b7dcc9834a39cd77bf7c2b880cf5) Thanks [@borisno2](https://github.com/borisno2)! - `file()` with no `acceptedMimeTypes` or `acceptedExtensions` now stores server-executable uploads (`.php`, `.sh`, `.pl`, `.jar`, `.exe` and similar, by declared type or filename) as inert `application/octet-stream` `.bin`. Naming the exact type in `acceptedMimeTypes` or the extension in `acceptedExtensions` opts in.

## 0.44.0-alpha.7

No changes in this release.

## 0.44.0-alpha.6

### Patch Changes

- [#2141](https://github.com/OpenSaasAU/stack/pull/2141) [`2f287d5`](https://github.com/OpenSaasAU/stack/commit/2f287d5624fdcf107dddf68d52843d3d43c49f6e) Thanks [@borisno2](https://github.com/borisno2)! - Refuse whitespace and control characters in stored file/image urls, closing `"/\t/host"` resolving to another host.

- [#2198](https://github.com/OpenSaasAU/stack/pull/2198) [`1a6333f`](https://github.com/OpenSaasAU/stack/commit/1a6333f188b51d240048c7255fd28321d8a429f9) Thanks [@borisno2](https://github.com/borisno2)! - Fix stored XSS where a malformed declared type such as `text/html x` passed the active-content check; one strict parser now serves the check and the stored extension, and a malformed or browser-sniffed type (`unknown/unknown`, `application/unknown`, `*/*`) is stored as `application/octet-stream`.
  `text/xsl` and the remaining WHATWG JavaScript essences are now refused by default, and `isActiveMimeType` returns `true` for a non-empty type that is not a usable essence.

## 0.44.0-alpha.5

### Patch Changes

- [#2136](https://github.com/OpenSaasAU/stack/pull/2136) [`d4ae4d3`](https://github.com/OpenSaasAU/stack/commit/d4ae4d39411da1ffc7e4463a1d3246f73bef5dc2) Thanks [@borisno2](https://github.com/borisno2)! - Raise the `zod` floor to `^4.6.6`, the release that fixes GHSA-mrhx-c7xc-m3w5.

## 0.44.0-alpha.4

### Patch Changes

- [#2135](https://github.com/OpenSaasAU/stack/pull/2135) [`4c417c0`](https://github.com/OpenSaasAU/stack/commit/4c417c0d60c87997bb3d5ccab72420d93a929aaa) Thanks [@borisno2](https://github.com/borisno2)! - With `generateUniqueFilenames: false`, a rejected write no longer overwrites the stored file: uploads are staged and moved onto the stable key only once the write commits. Storage providers gain an optional `move(from, to)`.

## 0.44.0-alpha.3

No changes in this release.

## 0.44.0-alpha.2

### Patch Changes

- [#2123](https://github.com/OpenSaasAU/stack/pull/2123) [`e4aef82`](https://github.com/OpenSaasAU/stack/commit/e4aef824332f679a62d626d36f67290f2da30c10) Thanks [@borisno2](https://github.com/borisno2)! - `acceptedExtensions` is now checked against the extensions of the effective MIME type (what the file is stored under), not the client filename, so `[".pdf"]` no longer admits an executable declared as `cv.pdf`. Behaviour change: a file whose filename extension disagrees with its declared type is now judged by the type.

## 0.44.0-alpha.1

### Patch Changes

- [#2110](https://github.com/OpenSaasAU/stack/pull/2110) [`73c2474`](https://github.com/OpenSaasAU/stack/commit/73c24742119e111ea82863c8dc4ce5ea22ce3782) Thanks [@borisno2](https://github.com/borisno2)! - With `generateUniqueFilenames: false`, `image()` now claims every transformation variant key with the original and refuses a name another row's original or variant already owns; cleanup keeps variants another row still references.

## 0.44.0-alpha.0

### Minor Changes

- `file()` and `image()` describe their columns through 0.44's contract-shaped field builder. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

  - Uploads are checked against the bytes actually read, active content such as HTML and `+xml` is refused by default, and caller-supplied metadata is not trusted.
  - `cleanupOnReplace` and `cleanupOnDelete` run only after the write commits, and a rolled-back write removes its new uploads.

## 0.43.0

## 0.42.3

## 0.42.2

## 0.42.1

## 0.42.0

## 0.41.0

## 0.40.0

### Patch Changes

- [#973](https://github.com/OpenSaasAU/stack/pull/973) [`8f76533`](https://github.com/OpenSaasAU/stack/commit/8f765333e3067c741c69f535927cc82115c60ed1) Thanks [@borisno2](https://github.com/borisno2)! - Comment cleanup only, no behavior change: removed restating/narration comments, kept TSDoc on public config options and field builders, and kept external API/behavior constraint notes (Prisma, S3, Vercel Blob, Keystone parity, Next.js SSR, Zod).

## 0.39.2

## 0.39.1

## 0.39.0

## 0.38.0

## 0.37.0

## 0.36.0

## 0.35.0

## 0.34.0

## 0.33.0

### Minor Changes

- [#816](https://github.com/OpenSaasAU/stack/pull/816) [`9113836`](https://github.com/OpenSaasAU/stack/commit/91138368c814a4898bea3aa22a4e4d9bc04c3d25) Thanks [@borisno2](https://github.com/borisno2)! - Add `pathname` and `contentType` as optional extra columns for `file()`'s `db.columns: 'keystone'` multi-column mode, matching the parts `image()`'s multi-column mode already supports.

  By default, multi-column `file()` fields still emit exactly the same three columns as before (`filename`/`filesize`/`url`) — no changes for existing configs. To opt into the extras (e.g. for a legacy Keystone `file` field that content-sniffs a MIME type or stores a storage-provider pathname), pass `parts`:

  ```typescript
  import { file } from '@opensaas/stack-storage/fields'
  import { FILE_COLUMN_PARTS } from '@opensaas/stack-storage'

  resume: file({
    storage: 'documents',
    db: {
      columns: {
        mode: 'keystone',
        parts: FILE_COLUMN_PARTS, // all five: filename, filesize, url, pathname, contentType
      },
    },
  })
  ```

  The two extras round-trip through `FileMetadata.metadata.pathname` / `FileMetadata.metadata.contentType`, the same way `image()`'s `contentDisposition` round-trips through `ImageMetadata.metadata`.

## 0.32.0

## 0.31.1

## 0.31.0

### Patch Changes

- [#795](https://github.com/OpenSaasAU/stack/pull/795) [`0e603b9`](https://github.com/OpenSaasAU/stack/commit/0e603b92fd93611c3e7e614c4bc213d1eae1f926) Thanks [@borisno2](https://github.com/borisno2)! - Add integration-style tests proving image()/file() reject unrecognised write value shapes end-to-end in both `db.columns: 'keystone'` (multi-column) and default single-column (JSON) modes, pinning the [#789](https://github.com/OpenSaasAU/stack/issues/789) fix as a regression guard.

- [#776](https://github.com/OpenSaasAU/stack/pull/776) [`030d540`](https://github.com/OpenSaasAU/stack/commit/030d540cfb1fc4495da5177cda0bc1915c0cb354) Thanks [@borisno2](https://github.com/borisno2)! - `StorageProvider.delete()` is now documented as idempotent; the local provider swallows `ENOENT` on delete instead of throwing.

## 0.30.0

## 0.29.0

## 0.28.0

## 0.27.1

## 0.27.0

### Patch Changes

- [#664](https://github.com/OpenSaasAU/stack/pull/664) [`37838ef`](https://github.com/OpenSaasAU/stack/commit/37838efbf726b27baa5e1da448d44223c6953e3f) Thanks [@borisno2](https://github.com/borisno2)! - Upgrade TypeScript to v7. `typescript` now resolves to the `@typescript/typescript6` compatibility shim (keeping the classic compiler API available for `typescript-eslint` and Next.js's build-time type-checking, neither of which support TS 7's restructured package yet), while `@typescript-eslint/eslint-plugin` is bumped to 8.63.0 to match. The CLI's Node-build compiler step (ADR-0011) now shells out to `tsc` instead of the removed synchronous `Program` API, using its own pinned native TS 7 binary via a new `@typescript/native` dependency.

## 0.26.0

### Patch Changes

- [#619](https://github.com/OpenSaasAU/stack/pull/619) [`29ca3a9`](https://github.com/OpenSaasAU/stack/commit/29ca3a9fdd90af4e34b9ff770ae9a5ae94df2337) Thanks [@borisno2](https://github.com/borisno2)! - Fix file()/image() fields being required on create/update: their Zod schema now uses key-optionality (.nullish()) so an omitted field validates and stores null (Zod 4).

## 0.25.0

## 0.24.0

### Minor Changes

- [#551](https://github.com/OpenSaasAU/stack/pull/551) [`fb979b8`](https://github.com/OpenSaasAU/stack/commit/fb979b8978f9bdefd2b4f81e87c1c198582200ae) Thanks [@borisno2](https://github.com/borisno2)! - Add a storage provider registration API so non-`local` and custom providers are constructable.

  `createStorageProvider` now resolves a provider `type` through a registry instead of a hardcoded `switch`, which previously only built `'local'` and threw for everything else. `'local'` is registered as a built-in default, so existing behaviour is unchanged. The host opts into the optional provider packages (`@opensaas/stack-storage-s3`, `@opensaas/stack-storage-vercel`) or a custom provider by registering it — `@opensaas/stack-storage` does not depend on the provider packages, keeping the AWS/Vercel SDKs off every storage user. Reads are unaffected: assembling existing asset metadata only stamps the provider name and never constructs a provider.

  ```typescript
  // lib/register-storage.ts (server-only, imported at app startup)
  import { registerStorageProvider } from '@opensaas/stack-storage/runtime'
  import { S3StorageProvider, type S3StorageConfig } from '@opensaas/stack-storage-s3'

  registerStorageProvider<S3StorageConfig>('s3', (config) => new S3StorageProvider(config))
  ```

  ```typescript
  // opensaas.config.ts — reference the registered provider by type
  import { s3Storage } from '@opensaas/stack-storage-s3'

  export default config({
    storage: {
      avatars: s3Storage({ bucket: 'user-avatars', region: 'us-east-1' }),
    },
    // ...
  })
  ```

  Custom providers register the same way: implement `StorageProvider`, give it a `type`, then call `registerStorageProvider(type, (config) => new MyProvider(config))`. An unregistered type throws a clear error pointing at `registerStorageProvider`.

## 0.23.0

## 0.22.0

### Minor Changes

- [#511](https://github.com/OpenSaasAU/stack/pull/511) [`696f5c0`](https://github.com/OpenSaasAU/stack/commit/696f5c08c37d4a18107e48cb6b360c9492c7425c) Thanks [@borisno2](https://github.com/borisno2)! - Add non-destructive multi-column mode to `image()` / `file()` for adopting an existing Keystone database without dropping columns (ADR-0006).

  Keystone stores an image across seven per-part columns (`_url`, `_width`, `_height`, `_filesize`, `_contentType`, `_contentDisposition`, `_pathname`) and a file across three (`_filename`, `_filesize`, `_url`). By default `image()`/`file()` still back a single `Json?` column (greenfield unchanged). Set `db.columns: 'keystone'` to map the field onto the existing per-part columns in place — assembled into an `ImageMetadata`/`FileMetadata` on read and split back on write — so a migrating project reaches a clean schema diff with no data migration and no re-upload of existing assets.

  ```typescript
  import { image, file } from '@opensaas/stack-storage/fields'

  fields: {
    // Maps onto image_url, image_width, … image_pathname in place.
    avatar: image({ storage: 'images', db: { columns: 'keystone' } }),

    // Per-part @map names are configurable for non-default column names.
    cover: image({
      storage: 'images',
      db: { columns: { mode: 'keystone', map: { url: 'cover_link' } } },
    }),

    resume: file({ storage: 'documents', db: { columns: 'keystone' } }),
  }
  ```

  No-re-upload guarantee (both modes): an already-shaped metadata value — or, in multi-column mode, populated columns — is authoritative and never triggers a storage upload; only a `File`-like input uploads.

  Adds a multi-column field-emission contract (`getPrismaColumns`) plus `getColumnNames`/`assembleColumns`/`splitColumns` to the field-authoring surface so any field can map onto several physical columns. The generator emits one `@map`-ped Prisma line per column; reads assemble the logical value from the raw columns and strip them from the result; writes split the logical value back across the columns.

### Patch Changes

- [#520](https://github.com/OpenSaasAU/stack/pull/520) [`6610687`](https://github.com/OpenSaasAU/stack/commit/66106876643f0e9903eb6a677b7713890d0630e4) Thanks [@borisno2](https://github.com/borisno2)! - Add `file()` field-builder-level tests for multi-column (Keystone-parity) mode (issue [#478](https://github.com/OpenSaasAU/stack/issues/478)): assemble/split of `FileMetadata` across the three Keystone columns through the `file()` builder, including only-`file_url` partial rows, empty-row → null, custom `@map` round-trip, and nullable/`Int`-typed column emission. Test-only; no behaviour change.

## 0.21.0

### Minor Changes

- [#415](https://github.com/OpenSaasAU/stack/pull/415) [`8980ff3`](https://github.com/OpenSaasAU/stack/commit/8980ff36ffb0879d8f4409740493dd940572cc9d) Thanks [@borisno2](https://github.com/borisno2)! - Curate the `@opensaas/stack-core` public surface into clearly-scoped entry points

  The root entry point now exposes only the everyday consumer surface — `config`,
  `list`, `getContext`, the naming helpers (`getDbKey`, `getUrlKey`,
  `getListKeyFromUrl`), `ValidationError`, and the config/access types you annotate
  with. Plugin and field authoring contracts move to a new `/extend` path, and the
  plumbing shared with sibling packages and generated code moves to `/internal`.

  ```typescript
  // Everyday usage (unchanged)
  import { config, list, getContext } from '@opensaas/stack-core'

  // Authoring a plugin or a third-party field package
  import type { Plugin, BaseFieldConfig, TypeInfo } from '@opensaas/stack-core/extend'
  ```

  `@opensaas/stack-core/internal` carries no semver guarantees; application code
  should never import from it. `Session` stays on the root entry point because it is
  the module-augmentation target.

  Removed from the public surface (zero callers): the nine `*HookArgs` types and the
  callerless typed-query runtime types. The other `@opensaas/*` packages and the CLI
  generator are updated to import from the new paths.

## 0.20.1

## 0.20.0

## 0.19.1

## 0.19.0

## 0.18.2

## 0.18.1

## 0.18.0

## 0.17.0

## 0.16.0

### Patch Changes

- [#313](https://github.com/OpenSaasAU/stack/pull/313) [`41349a4`](https://github.com/OpenSaasAU/stack/commit/41349a498faaf52fc5ed2c69b84bd84adfe06628) Thanks [@borisno2](https://github.com/borisno2)! - Fix image and file field typing in context.db operations

## 0.15.0

### Patch Changes

- [#308](https://github.com/OpenSaasAU/stack/pull/308) [`43dfa2e`](https://github.com/OpenSaasAU/stack/commit/43dfa2e15aa59d70e898ba52a014ed8d67ada7c6) Thanks [@borisno2](https://github.com/borisno2)! - Fix TypeScript type errors in image and file fields. Add missing index signature to VercelBlobStorageConfig and getTypeScriptImports() method to properly import ImageMetadata and FileMetadata types.

## 0.14.0

## 0.13.0

## 0.12.1

## 0.12.0

## 0.11.0

## 0.10.0

## 0.9.0

## 0.8.0

## 0.7.0

## 0.6.2

## 0.6.1

## 0.6.0

## 0.5.0

## 0.4.0

### Patch Changes

- [#172](https://github.com/OpenSaasAU/stack/pull/172) [`929a2a9`](https://github.com/OpenSaasAU/stack/commit/929a2a9a2dfa80b1d973d259dd87828d644ea58d) Thanks [@list<Lists.User.TypeInfo>({](https://github.com/list<Lists.User.TypeInfo>({), [@list<Lists.User.TypeInfo>({](https://github.com/list<Lists.User.TypeInfo>({)! - Improve TypeScript type inference for field configs and list-level hooks by automatically passing TypeInfo from list level down

  This change eliminates the need to manually specify type parameters on field builders when using features like virtual fields, and fixes a critical bug where list-level hooks weren't receiving properly typed parameters.

  ## Field Type Inference Improvements

  Previously, users had to write `virtual<Lists.User.TypeInfo>({...})` to get proper type inference. Now TypeScript automatically infers the correct types from the list-level type parameter.

  **Example:**

  ```typescript
  // Before

    fields: {
      displayName: virtual<Lists.User.TypeInfo>({
        type: 'string',
        hooks: {
          resolveOutput: ({ item }) => `${item.name} (${item.email})`,
        },
      }),
    },
  })

  // After

    fields: {
      displayName: virtual({
        type: 'string',
        hooks: {
          resolveOutput: ({ item }) => `${item.name} (${item.email})`,
        },
      }),
    },
  })
  ```

  ## List-Level Hooks Type Inference Fix

  Fixed a critical type parameter mismatch where `Hooks<TTypeInfo>` was passing the entire TypeInfo object as the first parameter instead of properly destructuring it into three required parameters:
  1. `TOutput` - The item type (what's stored in DB)
  2. `TCreateInput` - Prisma create input type
  3. `TUpdateInput` - Prisma update input type

  **Impact:**
  - `resolveInput` now receives proper Prisma input types (e.g., `PostCreateInput`, `PostUpdateInput`)
  - `validateInput` has access to properly typed input data
  - `beforeOperation` and `afterOperation` have correct item types
  - All list-level hook callbacks now get full IntelliSense and type checking

  **Example:**

  ```typescript
  Post: list<Lists.Post.TypeInfo>({
    fields: { title: text(), content: text() },
    hooks: {
      resolveInput: async ({ operation, resolvedData }) => {
        // ✅ resolvedData is now properly typed as PostCreateInput or PostUpdateInput
        // ✅ Full autocomplete for title, content, etc.
        if (operation === 'create') {
          console.log(resolvedData.title) // TypeScript knows this is string | undefined
        }
        return resolvedData
      },
      beforeOperation: async ({ operation, item }) => {
        // ✅ item is now properly typed as Post with all fields
        if (operation === 'update' && item) {
          console.log(item.title) // TypeScript knows this is string
          console.log(item.createdAt) // TypeScript knows this is Date
        }
      },
    },
  })
  ```

  ## Breaking Changes
  - Field types now accept full `TTypeInfo extends TypeInfo` instead of just `TItem`
  - `FieldsWithItemType` utility replaced with `FieldsWithTypeInfo`
  - All field builders updated to use new type signature
  - List-level hooks now receive properly typed parameters (may reveal existing type errors)

  ## Benefits
  - ✨ Cleaner code without manual type parameter repetition
  - 🎯 Better type inference in both field-level and list-level hooks
  - 🔄 Consistent type flow from list configuration down to individual fields
  - 🛡️ Maintained full type safety with improved DX
  - 💡 Full IntelliSense support in all hook callbacks

## 0.3.0

## 0.2.0

## 0.1.7

### Patch Changes

- Updated dependencies [372d467]
  - @opensaas/stack-core@0.1.7

## 0.1.6

### Patch Changes

- Updated dependencies [39996ca]
- Updated dependencies [39996ca]
  - @opensaas/stack-core@0.1.6

## 0.1.5

### Patch Changes

- 17eaafb: Update package urls
- Updated dependencies [17eaafb]
  - @opensaas/stack-core@0.1.5

## 0.1.4

### Patch Changes

- Updated dependencies [d013859]
  - @opensaas/stack-core@0.1.4

## 0.1.3

### Patch Changes

- efe2357: fix getting started package imports
  - @opensaas/stack-core@0.1.3

## 0.1.2

### Patch Changes

- @opensaas/stack-core@0.1.2

## 0.1.1

### Patch Changes

- 045c071: Add field and image upload
- Updated dependencies [9a3fda5]
- Updated dependencies [f8ebc0e]
- Updated dependencies [045c071]
  - @opensaas/stack-core@0.1.1
