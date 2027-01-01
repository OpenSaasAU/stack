# @opensaas/stack-storage-s3

## 0.52.0

### Patch Changes

- Updated dependencies []:
  - @opensaas/stack-storage@0.52.0

## 0.51.1

No changes in this release.

## 0.51.0

### Patch Changes

- [#3056](https://github.com/OpenSaasAU/stack/pull/3056) [`2e245b5`](https://github.com/OpenSaasAU/stack/commit/2e245b5ed05fb4b6f93f5d71c01db55cc456c637) Thanks [@borisno2](https://github.com/borisno2)! - The packages' own tests no longer run a second time from the compiled copy in `dist`. Nothing changes for apps.
- Updated dependencies [[`2e245b5`](https://github.com/OpenSaasAU/stack/commit/2e245b5ed05fb4b6f93f5d71c01db55cc456c637)]:
  - @opensaas/stack-storage@0.51.0

## 0.50.0

### Patch Changes

- Updated dependencies [[`586cc6f`](https://github.com/OpenSaasAU/stack/commit/586cc6f684cc8caa50f6fbbad29a6dbcf26fc592)]:
  - @opensaas/stack-storage@0.50.0

## 0.49.0

### Patch Changes

- Updated dependencies []:
  - @opensaas/stack-storage@0.49.0

## 0.48.0

### Patch Changes

- Updated dependencies []:
  - @opensaas/stack-storage@0.48.0

## 0.47.0

### Patch Changes

- Updated dependencies []:
  - @opensaas/stack-storage@0.47.0

## 0.46.0

### Patch Changes

- Updated dependencies []:
  - @opensaas/stack-storage@0.46.0

## 0.45.0

### Patch Changes

- Updated dependencies []:
  - @opensaas/stack-storage@0.45.0

## 0.44.2

No changes in this release.

## 0.44.1

No changes in this release.

## 0.44.0

### Minor Changes

- [#2841](https://github.com/OpenSaasAU/stack/pull/2841) [`28ff927`](https://github.com/OpenSaasAU/stack/commit/28ff9277f97110193d389d62eeb29111a272838c) Thanks [@borisno2](https://github.com/borisno2)! - Works with 0.44's storage package. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

  - Object keys come from `path.extname`, and a filename that is not one plain segment is refused.
  - Stored filenames are encoded in URLs, so names with spaces, `#`, `?` or `%` load.
  - With `generateUniqueFilenames: false`, an upload is staged and moved into place once the write commits.

## 0.44.0-rc.29

No changes in this release.

## 0.44.0-rc.28

No changes in this release.

## 0.44.0-alpha.27

No changes in this release.

## 0.44.0-alpha.26

No changes in this release.

## 0.44.0-alpha.25

### Patch Changes

- [#2953](https://github.com/OpenSaasAU/stack/pull/2953) [`e2dad4e`](https://github.com/OpenSaasAU/stack/commit/e2dad4e4c1420a680cfae097b47f8bb46db25539) Thanks [@borisno2](https://github.com/borisno2)! - Encode stored filenames in URLs, so stable names with spaces, `#`, `?` or `%` upload and load. A custom `StorageProvider` should encode the name in `getUrl` too

## 0.44.0-alpha.24

No changes in this release.

## 0.44.0-alpha.23

### Patch Changes

- [#1522](https://github.com/OpenSaasAU/stack/pull/1522) [`c322241`](https://github.com/OpenSaasAU/stack/commit/c322241a7a8a293ce6824df13dcb9765cd9479a2) Thanks [@borisno2](https://github.com/borisno2)! - Published tarballs drop source maps and test fixtures and include `CHANGELOG.md`, and the storage packages declare their MIT license.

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

No changes in this release.

## 0.44.0-alpha.8

### Patch Changes

- [#2632](https://github.com/OpenSaasAU/stack/pull/2632) [`1156e6e`](https://github.com/OpenSaasAU/stack/commit/1156e6ea933573dcf0265281273e46e16b6c779c) Thanks [@borisno2](https://github.com/borisno2)! - Remove non-API source comments; behaviour is unchanged. Scaffolded starter templates no longer carry explanatory comments.

## 0.44.0-alpha.7

No changes in this release.

## 0.44.0-alpha.6

No changes in this release.

## 0.44.0-alpha.5

No changes in this release.

## 0.44.0-alpha.4

### Patch Changes

- [#2135](https://github.com/OpenSaasAU/stack/pull/2135) [`4c417c0`](https://github.com/OpenSaasAU/stack/commit/4c417c0d60c87997bb3d5ccab72420d93a929aaa) Thanks [@borisno2](https://github.com/borisno2)! - With `generateUniqueFilenames: false`, a rejected write no longer overwrites the stored file: uploads are staged and moved onto the stable key only once the write commits. Storage providers gain an optional `move(from, to)`.

## 0.44.0-alpha.3

No changes in this release.

## 0.44.0-alpha.2

No changes in this release.

## 0.44.0-alpha.1

No changes in this release.

## 0.44.0-alpha.0

### Minor Changes

- Works with 0.44's storage package. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

  - Object keys come from `path.extname`, and a filename that is not one plain segment is refused.

## 0.43.0

## 0.42.3

## 0.42.2

## 0.42.1

## 0.42.0

## 0.41.0

### Patch Changes

- [#1028](https://github.com/OpenSaasAU/stack/pull/1028) [`5e03027`](https://github.com/OpenSaasAU/stack/commit/5e030278260f0879cea1768a4a4dfef04cee4d88) Thanks [@borisno2](https://github.com/borisno2)! - Upgrade `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner` to `^3.1121.0`, keeping both on the same release.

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

## 0.32.0

## 0.31.1

## 0.31.0

## 0.30.0

## 0.29.0

## 0.28.0

## 0.27.1

## 0.27.0

### Patch Changes

- [#664](https://github.com/OpenSaasAU/stack/pull/664) [`37838ef`](https://github.com/OpenSaasAU/stack/commit/37838efbf726b27baa5e1da448d44223c6953e3f) Thanks [@borisno2](https://github.com/borisno2)! - Upgrade TypeScript to v7. `typescript` now resolves to the `@typescript/typescript6` compatibility shim (keeping the classic compiler API available for `typescript-eslint` and Next.js's build-time type-checking, neither of which support TS 7's restructured package yet), while `@typescript-eslint/eslint-plugin` is bumped to 8.63.0 to match. The CLI's Node-build compiler step (ADR-0011) now shells out to `tsc` instead of the removed synchronous `Program` API, using its own pinned native TS 7 binary via a new `@typescript/native` dependency.

- [#646](https://github.com/OpenSaasAU/stack/pull/646) [`198824e`](https://github.com/OpenSaasAU/stack/commit/198824e53c1a9691685f21f8accb45f207bae434) Thanks [@borisno2](https://github.com/borisno2)! - Bump @aws-sdk/client-s3 and @aws-sdk/s3-request-presigner to ^3.1084.0 together to keep their shared @smithy/types versions aligned and fix the S3Client type error in getSignedUrl

## 0.26.0

## 0.25.0

## 0.24.0

## 0.23.0

## 0.22.0

## 0.21.0

## 0.20.1

## 0.20.0

## 0.19.1

## 0.19.0

## 0.18.2

## 0.18.1

## 0.18.0

## 0.17.0

## 0.16.0

## 0.15.0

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

### Patch Changes

- Updated dependencies []:
  - @opensaas/stack-storage@0.2.0

## 0.1.7

### Patch Changes

- @opensaas/stack-storage@0.1.7

## 0.1.6

### Patch Changes

- @opensaas/stack-storage@0.1.6

## 0.1.5

### Patch Changes

- 17eaafb: Update package urls
- Updated dependencies [17eaafb]
  - @opensaas/stack-storage@0.1.5

## 0.1.4

### Patch Changes

- @opensaas/stack-storage@0.1.4

## 0.1.3

### Patch Changes

- Updated dependencies [efe2357]
  - @opensaas/stack-storage@0.1.3

## 0.1.2

### Patch Changes

- @opensaas/stack-storage@0.1.2

## 0.1.1

### Patch Changes

- 045c071: Add field and image upload
- Updated dependencies [045c071]
  - @opensaas/stack-storage@0.1.1
