# What generate writes

Read this before you change `packages/cli/src/generator`, `packages/cli/src/commands/generate.ts`, `packages/core/src/contract` or `validation/database-config.ts`. How an app uses the output is in `docs/content/concepts/generators.md`. The rules and what checks each one are in [rule-coverage.md](../adr/rule-coverage.md), under this page's path.

## Loading the config

- A load evicts the config and only the modules it added, on failure too. jiti's cache is Node's own, shared with everything else in the process.
- Evict modules under `node_modules` as well. A workspace link is still source, and an edit to it would otherwise be missed.
- Await the config's default export. jiti does not unwrap an async one.
- Run the Prisma CLI async. `spawnSync` blocks the event loop that serves the Dev database, and the two deadlock.

## The Contract module

- Core derives the contract and the CLI renders it. Both must emit the same contract JSON, so tests that skip the CLI still test what an app gets.
- The module is literal and imports nothing from the config. Prisma's builder allows no env, clock or side effects.
- `literal()` leaves out an `undefined` object member, and refuses one in an array or argument, where dropping it would move the values after it.
- Bindings are prefixed `model_` and `enum_`. A list may be named `field` or `models`, which the builder callback also uses.
- Relation targets go through a `models` thunk. The model may be declared later, or be the same model.
- Emit `contract.json` after the plugins' `afterGenerate`, which may rewrite the module. Then compare its relations with the config's, because access rules follow the config's.
- A pack may not take a name that a generated file imports. A new import there needs its name added to the reserved list.

## Database defaults

- Ids default to `uuid7`, which sorts by time, so inserts do not fragment the index. A singleton's id is always the integer 1.
- `createdAt` and `updatedAt` are off unless `db.timestamps` is set. A generator should not add columns nobody declared.
- `createdAt` defaults to `clock_timestamp()`. `now()` is when the transaction started, so all its rows would tie when sorted.
- `db.keystoneCompat` gives a text column the default `''` only if its create schema accepts both no value and `''`. Otherwise the type would let you omit a field that validation requires.
- `updatedAt` is set by the ORM, with no database backstop. Raw SQL leaves it stale, and an empty update does not move it.
- An id from a URL or a tool call is parsed by the list's own id type. A bad one is "not found" or a validation error, never `NaN`.
- `many: true` on both sides, `sort` on an index and `db.idField` on a singleton are refused, because each would otherwise be dropped in silence.
- Key the constraint map by the name Postgres stores, which it cuts to 63 bytes. Postgres names a primary key and keeps `_pkey`. Prisma names a unique, so a long one loses `_key`.

## `types.ts` and `lists.ts`

- Write only what the contract cannot carry: computed types, type overrides, `needs` and whether a list is a singleton. A second copy of the rest would drift.
- Emit named interfaces that extend core's generics, never aliases. A list-keyed alias once made large schemas fail to type-check.
- An empty entry is `Record<never, never>`. With `Record<string, never>`, `keyof` is `string` and every column disappears from the row.
- Imported generics are aliased `Stack$<Name>`, so a list called `Row` does not shadow one.
- Import only what the file uses. An app under `noUnusedLocals` cannot fix generated code.
- A hook's `item` is the stored row, without computed fields: hooks run before those exist. Its `context` has no `sudo`, `unsafe` or `transaction`, because the runtime does not pass them.

## `context.ts`

- Plain Node, `tsx` and the host's bundler all load the bundle. So it has only erasable syntax, `.ts` on relative imports, and no path alias.
- It builds the client from the committed `contract.json`, the file Prisma signs and verifies.
- The client sits in one process-wide slot, in production too. A bundler can copy `context.ts` into several bundles, and each copy would open its own pool.
- The slot records the contract it was built from. A bundle with another contract replaces the client and closes the old one.
- Pass only plain values, and objects the client made, into its raw SQL. A `ParamRef` from another bundle's copy of Prisma fails `instanceof` and is refused.

## Extension packs

- Resolve a pack's `/pack`, `/control` and `/runtime` as Node's `import` would, and test against a real `import`. Otherwise the check passes and the load fails.
- Check them before writing any file, so a refusal leaves nothing behind.
- Prisma runs `CREATE EXTENSION` everywhere. The deployment only makes the extension available and grants the right to create it.
- A folder under `migrations/` for a pack the config no longer declares is refused, never deleted. It is committed history, so removing it is the app's choice.
- Seeding a pack's folder twice writes the same bytes, or CI's diff check fails on unrelated pull requests.

## What is committed

- Examples commit `prisma.config.ts`, `prisma/contract.*` and `migrations/`, and ignore `.opensaas/`. Production migrates from those files.
- The scaffolder strips all of them. They describe the example, not the app being created.
- Once `migrations/app` holds a package, the dev loop puts the committed refs back. A moved ref would make the next migration plan start from the wrong place.

## Replaces

The full text of each record is in Git history:

- [ADR-0004](https://github.com/OpenSaasAU/stack/blob/4fb0ae9a1383b7dfe1720b81942edbe41d28ea16/docs/adr/0004-generator-emits-keystone-compatible-defaults.md): schema defaults
- [ADR-0008](https://github.com/OpenSaasAU/stack/blob/4fb0ae9a1383b7dfe1720b81942edbe41d28ea16/docs/adr/0008-generated-bundle-is-bundler-loadable.md): loading the bundle in a bundler
- [ADR-0040](https://github.com/OpenSaasAU/stack/blob/4fb0ae9a1383b7dfe1720b81942edbe41d28ea16/docs/adr/0040-the-generator-emits-a-typescript-contract-module-not-psl.md): the Contract module
- [ADR-0048](https://github.com/OpenSaasAU/stack/blob/4fb0ae9a1383b7dfe1720b81942edbe41d28ea16/docs/adr/0048-the-deleted-psl-constructs-become-config-defaults-not-ddl.md): ids, timestamps and many-to-many
- [ADR-0052](https://github.com/OpenSaasAU/stack/blob/4fb0ae9a1383b7dfe1720b81942edbe41d28ea16/docs/adr/0052-the-generated-types-declare-the-contract-remainder-and-instantiate-core-generics.md): the generated types
- [ADR-0054](https://github.com/OpenSaasAU/stack/blob/4fb0ae9a1383b7dfe1720b81942edbe41d28ea16/docs/adr/0054-the-generated-bundle-loads-natively-under-plain-node-from-the-committed-contract.md): loading the bundle in plain Node
- [ADR-0065](https://github.com/OpenSaasAU/stack/blob/4fb0ae9a1383b7dfe1720b81942edbe41d28ea16/docs/adr/0065-the-extension-contract-space-is-a-generator-emission-and-prisma-runs-create-extension.md): extension packs
- [ADR-0067](https://github.com/OpenSaasAU/stack/blob/4fb0ae9a1383b7dfe1720b81942edbe41d28ea16/docs/adr/0067-generated-prisma-artifacts-are-committed-in-every-example-and-stripped-from-the-scaffolder-templates.md): which generated files are committed
- [ADR-0070](https://github.com/OpenSaasAU/stack/blob/4fb0ae9a1383b7dfe1720b81942edbe41d28ea16/docs/adr/0070-the-generated-clients-identity-is-a-process-wide-registry-entry.md): one client per process
- [ADR-0100](https://github.com/OpenSaasAU/stack/blob/4fb0ae9a1383b7dfe1720b81942edbe41d28ea16/docs/adr/0100-the-generator-renders-what-nodes-loader-will-load.md): generator details
- [ADR-0098](https://github.com/OpenSaasAU/stack/blob/a437825691e8c29ebab0431b87f4d901574c43c8/docs/adr/0098-core-invariants-that-look-like-accidents.md): defaults and constraint names
