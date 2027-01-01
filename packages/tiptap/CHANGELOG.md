# @opensaas/stack-tiptap

## 0.52.0

### Patch Changes

- Updated dependencies []:
  - @opensaas/stack-core@0.52.0
  - @opensaas/stack-ui@0.52.0

## 0.51.1

No changes in this release.

## 0.51.0

### Patch Changes

- Updated dependencies [[`771501a`](https://github.com/OpenSaasAU/stack/commit/771501a7196e87d5f9c71bf8b42a5963f8d513ee), [`1de6cb2`](https://github.com/OpenSaasAU/stack/commit/1de6cb2ee79cdb2f7ad85fc69811812349cbfc38), [`2df6b31`](https://github.com/OpenSaasAU/stack/commit/2df6b31ce933c134763d7ebebdefc1527f902681)]:
  - @opensaas/stack-core@0.51.0
  - @opensaas/stack-ui@0.51.0

## 0.50.0

### Patch Changes

- Updated dependencies [[`586cc6f`](https://github.com/OpenSaasAU/stack/commit/586cc6f684cc8caa50f6fbbad29a6dbcf26fc592), [`9bb03f7`](https://github.com/OpenSaasAU/stack/commit/9bb03f785b219711ba631cfdd92bc2d18ea06040), [`c3207b6`](https://github.com/OpenSaasAU/stack/commit/c3207b693861b7041ee93111d4a0206d69484dd3), [`632e2c5`](https://github.com/OpenSaasAU/stack/commit/632e2c5036977e1830e40054801813d086ee78db), [`d44be55`](https://github.com/OpenSaasAU/stack/commit/d44be55625547af7a1c874e8af6039770f4a7cca), [`3c3985e`](https://github.com/OpenSaasAU/stack/commit/3c3985e5d6ce40e90397b3f202b33f4770acec69)]:
  - @opensaas/stack-core@0.50.0
  - @opensaas/stack-ui@0.50.0

## 0.49.0

### Patch Changes

- [#3038](https://github.com/OpenSaasAU/stack/pull/3038) [`e3972f8`](https://github.com/OpenSaasAU/stack/commit/e3972f8a342b443935f77e308a1386561a5ab10a) Thanks [@borisno2](https://github.com/borisno2)! - Raise every `@tiptap/*` dependency to 3.35.3, so an app installs one copy of the editor core
- Updated dependencies [[`fc7243c`](https://github.com/OpenSaasAU/stack/commit/fc7243c9ec91d1753bade0b8675118826fadfe55), [`90e52d5`](https://github.com/OpenSaasAU/stack/commit/90e52d5062d9cd580e73714e40d974fc89518b7e), [`eb6a3db`](https://github.com/OpenSaasAU/stack/commit/eb6a3db08d9e834575f5c4a4943e5838674abd96), [`0e394fe`](https://github.com/OpenSaasAU/stack/commit/0e394feb98db5f72bb4ccf62344ab6bcdbb1cfdd), [`1fd0612`](https://github.com/OpenSaasAU/stack/commit/1fd0612abf3a9651ef5730650bdd23ef5a3b1568)]:
  - @opensaas/stack-core@0.49.0
  - @opensaas/stack-ui@0.49.0

## 0.48.0

### Patch Changes

- Updated dependencies [[`a390dba`](https://github.com/OpenSaasAU/stack/commit/a390dba41bbc6a5e0ad9e5a9840bec8d52e09c8d), [`ef6fb1d`](https://github.com/OpenSaasAU/stack/commit/ef6fb1d17d43725cbad95fcc30914db8d0f227fd), [`8e74439`](https://github.com/OpenSaasAU/stack/commit/8e744393840fb829fea19ea4614b47218a94931b), [`59dc97f`](https://github.com/OpenSaasAU/stack/commit/59dc97f961dcb21a9c999c46ba830d4c47cbbf3a), [`9ee71c0`](https://github.com/OpenSaasAU/stack/commit/9ee71c076d27333d8fb5b686060dde3ebd6fd22d)]:
  - @opensaas/stack-core@0.48.0
  - @opensaas/stack-ui@0.48.0

## 0.47.0

### Patch Changes

- Updated dependencies [[`c1dc93f`](https://github.com/OpenSaasAU/stack/commit/c1dc93f2652fea9535305730f64e92ce8d6dec17)]:
  - @opensaas/stack-core@0.47.0
  - @opensaas/stack-ui@0.47.0

## 0.46.0

### Patch Changes

- Updated dependencies [[`6c33784`](https://github.com/OpenSaasAU/stack/commit/6c33784814d8d180bd56b6a790d1d57cd508bb77)]:
  - @opensaas/stack-core@0.46.0
  - @opensaas/stack-ui@0.46.0

## 0.45.0

### Patch Changes

- Updated dependencies [[`dc8511c`](https://github.com/OpenSaasAU/stack/commit/dc8511cd757c941df2ff1e5022146fa878dff446), [`70878c5`](https://github.com/OpenSaasAU/stack/commit/70878c545fa461eb9e0ea29428c655b66914c074)]:
  - @opensaas/stack-core@0.45.0
  - @opensaas/stack-ui@0.45.0

## 0.44.2

No changes in this release.

## 0.44.1

No changes in this release.

## 0.44.0

### Minor Changes

- [#2841](https://github.com/OpenSaasAU/stack/pull/2841) [`28ff927`](https://github.com/OpenSaasAU/stack/commit/28ff9277f97110193d389d62eeb29111a272838c) Thanks [@borisno2](https://github.com/borisno2)! - `richText()` describes its column through 0.44's contract-shaped field builder. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

  - `richText({ features })` sets a feature set that the server enforces on writes and the editor is built from.
  - A document must be a Tiptap `doc` of at most 1,000,000 characters of JSON and 100 levels deep.
  - `RichTextContent` from `@opensaas/stack-tiptap/render` renders a document on the server, read-only, without `dangerouslySetInnerHTML`.
  - Enter in the link box applies the link instead of submitting the form.

## 0.44.0-rc.29

No changes in this release.

## 0.44.0-rc.28

No changes in this release.

## 0.44.0-alpha.27

No changes in this release.

## 0.44.0-alpha.26

No changes in this release.

## 0.44.0-alpha.25

No changes in this release.

## 0.44.0-alpha.24

No changes in this release.

## 0.44.0-alpha.23

### Patch Changes

- [#1522](https://github.com/OpenSaasAU/stack/pull/1522) [`c322241`](https://github.com/OpenSaasAU/stack/commit/c322241a7a8a293ce6824df13dcb9765cd9479a2) Thanks [@borisno2](https://github.com/borisno2)! - Published tarballs drop source maps and test fixtures and include `CHANGELOG.md`, and the storage packages declare their MIT license.

- [#2841](https://github.com/OpenSaasAU/stack/pull/2841) [`28ff927`](https://github.com/OpenSaasAU/stack/commit/28ff9277f97110193d389d62eeb29111a272838c) Thanks [@borisno2](https://github.com/borisno2)! - The published `.d.ts` files no longer import the editor's CSS, so a type-only import no longer fails to resolve it.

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

### Patch Changes

- [#2635](https://github.com/OpenSaasAU/stack/pull/2635) [`2bce2a9`](https://github.com/OpenSaasAU/stack/commit/2bce2a95ef4af7ffe8a0157eb2e54d2aadb04b58) Thanks [@dependabot](https://github.com/apps/dependabot)! - Bump the `@tiptap/*` dependencies together to 3.35.2 so they share one `@tiptap/pm`.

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

### Patch Changes

- [#2671](https://github.com/OpenSaasAU/stack/pull/2671) [`e3bbd94`](https://github.com/OpenSaasAU/stack/commit/e3bbd9438f494797400e5712b0eec3d7675d818d) Thanks [@borisno2](https://github.com/borisno2)! - Upgrade `@testing-library/jest-dom` to 8.x and drop the local Vitest `Assertion` augmentations.

## 0.44.0-alpha.9

No changes in this release.

## 0.44.0-alpha.8

### Patch Changes

- [#2632](https://github.com/OpenSaasAU/stack/pull/2632) [`1156e6e`](https://github.com/OpenSaasAU/stack/commit/1156e6ea933573dcf0265281273e46e16b6c779c) Thanks [@borisno2](https://github.com/borisno2)! - Remove non-API source comments; behaviour is unchanged. Scaffolded starter templates no longer carry explanatory comments.

- [#2602](https://github.com/OpenSaasAU/stack/pull/2602) [`5c4f1a8`](https://github.com/OpenSaasAU/stack/commit/5c4f1a8b2f17728fa840a4b33aaf19c6ca68e91a) Thanks [@borisno2](https://github.com/borisno2)! - Enter in the Link URL input now applies the link and Escape cancels it, instead of submitting the surrounding form.

## 0.44.0-alpha.7

### Patch Changes

- [#2431](https://github.com/OpenSaasAU/stack/pull/2431) [`6422e97`](https://github.com/OpenSaasAU/stack/commit/6422e97c0a5e22a3ae19c5cb2fbe9a076feee34e) Thanks [@borisno2](https://github.com/borisno2)! - Add client-safe entry points so `next build --webpack` builds the admin

  A `'use client'` module that imported from `@opensaas/stack-core` or `@opensaas/stack-ui` pulled the
  server graph into the browser bundle, and webpack refused it (`UnhandledSchemeError: node:async_hooks`).
  Turbopack tolerated the same graph, so only `next build --webpack` failed. The admin's own client
  components now import from two new entries that reach nothing server-side:

  - `@opensaas/stack-core/client-safe` — `getUrlKey`, `getListKeyFromUrl`, `resolveListKeyFromUrl` and the
    filter-query helpers (`parseFilterQuery`, `serializeFilterQuery`, `recordIdFilterToken`, …). The root
    entry still exports the same bindings.
  - `@opensaas/stack-ui/cells` — the cell components and `registerCellComponent`.

  A field-registration module in your app should import from these, never from a package root:

  ```ts
  // lib/register-fields.ts
  'use client'

  // Before: pulled AdminUI and the server graph into the client bundle
  // import { registerFieldComponent } from '@opensaas/stack-ui'
  import { registerFieldComponent } from '@opensaas/stack-ui/fields'
  import { registerCellComponent } from '@opensaas/stack-ui/cells'
  import { getUrlKey } from '@opensaas/stack-core/client-safe'
  ```

  The rag and tiptap registration modules now do the same.

- [#2495](https://github.com/OpenSaasAU/stack/pull/2495) [`cad71da`](https://github.com/OpenSaasAU/stack/commit/cad71da5878100e8f27d07bef54efeac19a1a6fb) Thanks [@borisno2](https://github.com/borisno2)! - Pasted links no longer carry `title`, `class`, `rel` or `target` into a rich text document, so Wikipedia-style paste saves. Item forms hand the server action plain objects.

## 0.44.0-alpha.6

### Minor Changes

- [#2222](https://github.com/OpenSaasAU/stack/pull/2222) [`97a9e88`](https://github.com/OpenSaasAU/stack/commit/97a9e882a52733d3a8217fdf15b045a6a73220f8) Thanks [@borisno2](https://github.com/borisno2)! - The admin now works by keyboard: relationship pickers are ARIA comboboxes, sort headers are buttons, every control is named, and a failed submit focuses the first error.

  `FieldRenderer` passes each field an `id` that is unique to the form, so a create drawer and the form under it can share a field name. A built-in field's control no longer has `id` equal to `name`, so a host's `#title` selector or `<label htmlFor="title">` stops matching it. `name` is unchanged, so select with `[name="title"]`.

  A custom field should use `id` for its control, and tie its error and help text with the new helpers from `@opensaas/stack-ui/fields`. After a failed submit the form focuses the control marked `aria-invalid`:

  ```tsx
  import {
    FieldError,
    FieldHelp,
    FieldLabel,
    FieldRoot,
    describeField,
    fieldErrorId,
    fieldHelpId,
  } from '@opensaas/stack-ui/fields'

  export function ColorField({ name, id = name, label, value, onChange, error, helpText }) {
    return (
      <FieldRoot>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <input
          id={id}
          name={name}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          {...describeField(id, { error, helpText })}
        />
        {helpText && <FieldHelp id={fieldHelpId(id)}>{helpText}</FieldHelp>}
        {error && <FieldError id={fieldErrorId(id)}>{error}</FieldError>}
      </FieldRoot>
    )
  }
  ```

  Also new: `fieldLabelId` and `fieldValueId` for a button control named by its label and shown value, `TableSortButton` from `@opensaas/stack-ui/primitives`, and `disabled` and `auxiliary` on `ComboboxItem`. `ComboboxEmpty` is now a status line to keep mounted beside `ComboboxList`, passing `null` when there is nothing to say.

  File and image fields holding a file now show a Replace control, which carries the field's label and error. The Radix dialog, popover and select packages are pinned exactly so they share one focus and dismiss stack, which is what lets a picker or date popover work inside a drawer.

### Patch Changes

- [#2202](https://github.com/OpenSaasAU/stack/pull/2202) [`bd03766`](https://github.com/OpenSaasAU/stack/commit/bd03766d61aff8c72423bd9255f0b5b9d736ff50) Thanks [@dependabot](https://github.com/apps/dependabot)! - Move every `@tiptap/*` dependency to `^3.32.2` together, so the package resolves a single `@tiptap/core` and its editor commands type-check

- [#2347](https://github.com/OpenSaasAU/stack/pull/2347) [`ab332be`](https://github.com/OpenSaasAU/stack/commit/ab332bea656a327945d59af0829a01f5eadf49c4) Thanks [@borisno2](https://github.com/borisno2)! - Fix rich text with a heading, ordered list, link or code block being refused on save: the editor now emits plain objects, not null-prototype ones that server actions encode as `"$T"`.

## 0.44.0-alpha.5

### Patch Changes

- [#2136](https://github.com/OpenSaasAU/stack/pull/2136) [`d4ae4d3`](https://github.com/OpenSaasAU/stack/commit/d4ae4d39411da1ffc7e4463a1d3246f73bef5dc2) Thanks [@borisno2](https://github.com/borisno2)! - Raise the `zod` floor to `^4.6.6`, the release that fixes GHSA-mrhx-c7xc-m3w5.

## 0.44.0-alpha.4

No changes in this release.

## 0.44.0-alpha.3

No changes in this release.

## 0.44.0-alpha.2

No changes in this release.

## 0.44.0-alpha.1

### Minor Changes

- [#2055](https://github.com/OpenSaasAU/stack/pull/2055) [`7b9e2e6`](https://github.com/OpenSaasAU/stack/commit/7b9e2e6966051376596fb64bc354bc10715a4d9c) Thanks [@borisno2](https://github.com/borisno2)! - Add `RichTextContent`, a server-side read-only renderer for `richText()` documents, from `@opensaas/stack-tiptap/render`.

  ```tsx
  import { RichTextContent } from '@opensaas/stack-tiptap/render'

  ;<RichTextContent value={post.content} features={features} />
  ```

  It renders React elements (no `dangerouslySetInnerHTML`), drops nodes, marks and attributes outside the field's feature set instead of throwing, and re-applies the link protocol policy at render time.

## 0.44.0-alpha.0

### Minor Changes

- `richText()` describes its column through 0.44's contract-shaped field builder. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

  - `richText({ features })` sets a feature set that the server enforces on writes and the editor is built from.
  - A document must be a Tiptap `doc` of at most 1,000,000 characters of JSON and 100 levels deep.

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

## 0.32.0

## 0.31.1

## 0.31.0

### Patch Changes

- [#781](https://github.com/OpenSaasAU/stack/pull/781) [`db7079a`](https://github.com/OpenSaasAU/stack/commit/db7079a0f379cf395174a33422e1cacda1fc075c) Thanks [@borisno2](https://github.com/borisno2)! - Bump `@tiptap/pm` and `@tiptap/extension-placeholder` to `^3.28.0` to match `@tiptap/starter-kit`, fixing a TypeScript build failure caused by duplicate `@tiptap/pm` versions in the dependency tree.

## 0.30.0

## 0.29.0

## 0.28.0

## 0.27.1

## 0.27.0

### Patch Changes

- [#664](https://github.com/OpenSaasAU/stack/pull/664) [`37838ef`](https://github.com/OpenSaasAU/stack/commit/37838efbf726b27baa5e1da448d44223c6953e3f) Thanks [@borisno2](https://github.com/borisno2)! - Upgrade TypeScript to v7. `typescript` now resolves to the `@typescript/typescript6` compatibility shim (keeping the classic compiler API available for `typescript-eslint` and Next.js's build-time type-checking, neither of which support TS 7's restructured package yet), while `@typescript-eslint/eslint-plugin` is bumped to 8.63.0 to match. The CLI's Node-build compiler step (ADR-0011) now shells out to `tsc` instead of the removed synchronous `Program` API, using its own pinned native TS 7 binary via a new `@typescript/native` dependency.

## 0.26.0

## 0.25.0

## 0.24.0

## 0.23.0

## 0.22.0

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

## 0.1.7

### Patch Changes

- Updated dependencies [372d467]
  - @opensaas/stack-core@0.1.7
  - @opensaas/stack-ui@0.1.7

## 0.1.6

### Patch Changes

- Updated dependencies [39996ca]
- Updated dependencies [39996ca]
  - @opensaas/stack-core@0.1.6
  - @opensaas/stack-ui@0.1.6

## 0.1.5

### Patch Changes

- 17eaafb: Update package urls
- Updated dependencies [17eaafb]
  - @opensaas/stack-core@0.1.5
  - @opensaas/stack-ui@0.1.5

## 0.1.4

### Patch Changes

- Updated dependencies [d013859]
  - @opensaas/stack-core@0.1.4
  - @opensaas/stack-ui@0.1.4

## 0.1.3

### Patch Changes

- Updated dependencies [efe2357]
  - @opensaas/stack-ui@0.1.3
  - @opensaas/stack-core@0.1.3

## 0.1.2

### Patch Changes

- @opensaas/stack-core@0.1.2
- @opensaas/stack-ui@0.1.2

## 0.1.1

### Patch Changes

- Updated dependencies [9a3fda5]
- Updated dependencies [f8ebc0e]
- Updated dependencies [045c071]
  - @opensaas/stack-core@0.1.1
  - @opensaas/stack-ui@0.1.1
