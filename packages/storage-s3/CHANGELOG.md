# @opensaas/stack-storage-s3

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

- [#1499](https://github.com/OpenSaasAU/stack/pull/1499) [`bcea6de`](https://github.com/OpenSaasAU/stack/commit/bcea6dea0766f510da59188cb70fb41b2fd2573b) Thanks [@borisno2](https://github.com/borisno2)! - Add the missing `[key: string]: unknown` index member to `S3StorageConfig` so it matches `LocalStorageConfig` and `VercelBlobStorageConfig` and is assignable to core's `BaseStorageConfig`:

  ```typescript
  import type { BaseStorageConfig } from '@opensaas/stack-storage'
  import { s3Storage } from '@opensaas/stack-storage-s3'

  // Previously a type error: S3StorageConfig was not assignable to BaseStorageConfig.
  const slot: BaseStorageConfig = s3Storage({ bucket: 'my-bucket', region: 'us-east-1' })
  ```

  `@opensaas/stack-storage` and `@opensaas/stack-storage-vercel` each gain a test pinning their own provider config's assignability to `BaseStorageConfig`, alongside the new S3 one, so a future provider can't regress this.

### Patch Changes

- [#1729](https://github.com/OpenSaasAU/stack/pull/1729) [`8d8a338`](https://github.com/OpenSaasAU/stack/commit/8d8a338ea4606b03ef859c4128b93b40a5fc9a21) Thanks [@borisno2](https://github.com/borisno2)! - Publish only `dist`, and docs; tarballs no longer include src, tests, compiled test files or build logs.

- [#1739](https://github.com/OpenSaasAU/stack/pull/1739) [`97e428b`](https://github.com/OpenSaasAU/stack/commit/97e428b17ad99998c86a354e5a8be4c35a1d6c59) Thanks [@borisno2](https://github.com/borisno2)! - S3 and Vercel Blob providers refuse a filename that is not a single plain segment (`/`, `\`, NUL, `.`, `..`), matching `LocalStorageProvider`.

- [#1522](https://github.com/OpenSaasAU/stack/pull/1522) [`c322241`](https://github.com/OpenSaasAU/stack/commit/c322241a7a8a293ce6824df13dcb9765cd9479a2) Thanks [@borisno2](https://github.com/borisno2)! - Add a `typecheck` script to every package, covering `tests/**/*` alongside `src/**/*` (not just what `build` compiles), and fix the type errors it surfaced in existing test files.

- [#1420](https://github.com/OpenSaasAU/stack/pull/1420) [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03) Thanks [@borisno2](https://github.com/borisno2)! - Declare the Node >=22.18.0 floor in `engines`.

- [#1723](https://github.com/OpenSaasAU/stack/pull/1723) [`a69fabb`](https://github.com/OpenSaasAU/stack/commit/a69fabbffafc60da248543dcba5697775f915528) Thanks [@borisno2](https://github.com/borisno2)! - Derive the uploaded object's file extension with `path.extname` so extension-less or dotted-directory names can no longer put the client filename or a `/` into the S3 key.

- [#1532](https://github.com/OpenSaasAU/stack/pull/1532) [`f9b4e2c`](https://github.com/OpenSaasAU/stack/commit/f9b4e2cd5ee2e6db5ad23ca3e13e07635291747d) Thanks [@borisno2](https://github.com/borisno2)! - Fail a package's vitest run with a named, actionable error when its `dist/` was not built from its current `src/`, instead of silently testing stale built output through a cross-package import or a spawned CLI binary.

- [#1848](https://github.com/OpenSaasAU/stack/pull/1848) [`1c8f2a0`](https://github.com/OpenSaasAU/stack/commit/1c8f2a0b35ca2dd167151c9c68096f9b810981c3) Thanks [@borisno2](https://github.com/borisno2)! - Peer ranges on `@opensaas/stack-core`, `@opensaas/stack-storage` and `@opensaas/stack-ui` now track the release version instead of `^0`, so a mismatched minor is flagged.
- Updated dependencies [[`f1ed144`](https://github.com/OpenSaasAU/stack/commit/f1ed144dd42fa69023960838b5cc28f046f48aae), [`04f4249`](https://github.com/OpenSaasAU/stack/commit/04f4249576e12894420d0ed469575ffd3bdfb46a), [`59d425f`](https://github.com/OpenSaasAU/stack/commit/59d425ffc0e474a28b540de5511e37e0ad8413a1), [`d94a2e3`](https://github.com/OpenSaasAU/stack/commit/d94a2e3dcd77cb289620818fa862bd3163e5ab59), [`e39a4b5`](https://github.com/OpenSaasAU/stack/commit/e39a4b5f9983fae97738bcba0afe6e59ba1358b4), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`8d8a338`](https://github.com/OpenSaasAU/stack/commit/8d8a338ea4606b03ef859c4128b93b40a5fc9a21), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`89c9bfe`](https://github.com/OpenSaasAU/stack/commit/89c9bfe4c28569c9f20028ee8c446e061e7d311c), [`5af6f66`](https://github.com/OpenSaasAU/stack/commit/5af6f661b6a17100c9b82952d7f86ab5d1bcde76), [`7a98565`](https://github.com/OpenSaasAU/stack/commit/7a98565c7c64106b3fa7a2a86e4571de1e2c0eaa), [`00c2208`](https://github.com/OpenSaasAU/stack/commit/00c22086b1f33a126b7010f83e8087f937860119), [`8cca21a`](https://github.com/OpenSaasAU/stack/commit/8cca21a2e681a4afed908b93802ed260290ea319), [`c322241`](https://github.com/OpenSaasAU/stack/commit/c322241a7a8a293ce6824df13dcb9765cd9479a2), [`6a843c3`](https://github.com/OpenSaasAU/stack/commit/6a843c353d59a7e228a0e9a39237310fd81d7b89), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`d118145`](https://github.com/OpenSaasAU/stack/commit/d118145ab7a98afef504d77c15ef0e0fc874b0c1), [`501decb`](https://github.com/OpenSaasAU/stack/commit/501decb746a6b6507ac22dc61dbeb9338b6ef77f), [`fd31be5`](https://github.com/OpenSaasAU/stack/commit/fd31be5389b14c6be82bade01c97d0b9df7b06a9), [`e42307c`](https://github.com/OpenSaasAU/stack/commit/e42307c02372991e8105d537ed1b3ae7c28a59cc), [`7fd56ac`](https://github.com/OpenSaasAU/stack/commit/7fd56ac747df69ecdb65e728006e55cfdc122075), [`28938cd`](https://github.com/OpenSaasAU/stack/commit/28938cde0a12bf9586d8ea0236cc4bcfbcfee093), [`c267d3c`](https://github.com/OpenSaasAU/stack/commit/c267d3c1aa2423374ae1f0b9e24e9b4f8bdf4b7c), [`6323ede`](https://github.com/OpenSaasAU/stack/commit/6323ede4e1bbcd9c6ddb4ad7dd95b0f08c289cf5), [`bb37e04`](https://github.com/OpenSaasAU/stack/commit/bb37e04003946eea4396efc90d42d067de6276e3), [`f9b4e2c`](https://github.com/OpenSaasAU/stack/commit/f9b4e2cd5ee2e6db5ad23ca3e13e07635291747d), [`6cfe96c`](https://github.com/OpenSaasAU/stack/commit/6cfe96c248889a268b9505178db1da9b177dafe6), [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03), [`bcea6de`](https://github.com/OpenSaasAU/stack/commit/bcea6dea0766f510da59188cb70fb41b2fd2573b), [`1c8f2a0`](https://github.com/OpenSaasAU/stack/commit/1c8f2a0b35ca2dd167151c9c68096f9b810981c3), [`2513063`](https://github.com/OpenSaasAU/stack/commit/2513063606b7ef3f8135c323b24c653415c56740)]:
  - @opensaas/stack-storage@0.44.0-alpha.0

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
