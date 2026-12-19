# The generator renders what Node's loader will load

Status: accepted

These were comments in `packages/cli/src/generator`, `packages/cli/src/mcp` and `packages/cli/src/migration` until ADR-0088. ADR-0040 (the Contract module), ADR-0052 (the generated types) and ADR-0054 (the bundle) are the background.

## Loading the config

- jiti's module cache is Node's process-wide `require.cache`, so a load evicts the config path and only the entries it added. It does so on the failure path too, because jiti does not clean up after a rejected async evaluation.
- Entries under `node_modules` are evicted as well. A dependency still in source form (a workspace link, a git dependency) goes through the same transform and cache as a project file.
- jiti's `interopDefault` does not unwrap an async default export, so the default is awaited explicitly.

## The Contract module

- `literal()` omits an `undefined` object member, as `JSON.stringify` does, but refuses `undefined`, a function or a symbol as an array element or argument, because dropping it would shift the positions after it.
- Binding prefixes: config names have no casing or reserved-word rules, so an unprefixed name could shadow the builder callback's `field`, `model`, `rel` or `type` parameter, or the `models` record. The prefixes are injective.
- Every relation target is reached through a `models` record, because `rel.belongsTo` reads its target eagerly and a const declared later, or the model itself, cannot satisfy it.
- Both `.attributes()` and `.sql()` are always emitted, so the rendered module and `buildPrismaContract` reach the builder the same way.
- A timestamp precision is spread onto the descriptor as `typeParams.precision`, because Prisma rc.8's `timestamp` and `timestamptz` descriptors are constants with no precision parameter.

## Extension packs

- Import conditions (`node`, `import`, `default`) are how the generated `prisma.config.ts` and Contract module import pack subpaths. `require` conditions would refuse a correct ESM-only pack and pick the CJS half of a dual publish.
- Ranking overlapping `exports` patterns by prefix alone could pick a file the loader does not load.
- A pattern's `*` must match at least one character, as in Node: `./control*` does not match `./control`.
- An existing directory is not a resolution. ESM has no directory index, and importing a directory throws `ERR_UNSUPPORTED_DIR_IMPORT`.
- The resolved `/control` URL is the one the seeder then imports, so the subpath check and the load cannot disagree.
- Only the control descriptor's `id` is checked. The seed phase validates the rest and names the pack by id, but it cannot report a missing descriptor, which has no id to name.
- `verifyExtensionSubpaths` is pure resolution. It runs before the Contract module and `prisma.config.ts` are written, so it neither executes the pack nor writes anything a later refusal would leave behind.
- Node's loader is the resolver's test oracle rather than a second copy of the rule.
- The per-extension descriptor type is projected out of the seed-phase inputs type, the only one the Prisma toolchain exports.
- Orphaned contract-space directories: removal is left to the user, per the toolchain's `orphanSpaceDir` remediation.
- The marker table name `prisma_contract.marker` is hardcoded, because `@prisma/orm-target-postgres` does not export it.
- Byte-identical seeding: otherwise CI's dirty-tree check fails on every unrelated PR.

## types.ts

- The empty remainder member is `Record<never, never>`, not an index-signature type, so its `keyof` is `never` and an empty output map cannot `Omit` every column off the row.
- Imported generics are aliased `Stack$<Name>`. `$` is illegal in a list name, so a list called `Row` or `Contract` cannot shadow the generic its own interface extends.
- `claimNames` refuses a config whose lists and computed fields would declare one name twice (`Post` and `PostList`), naming both origins, rather than emitting a file that does not compile.
- `Context` names the app's `PostgresClient<Contract>` as `StackContext`'s client, so `context.unsafe.sql` and `.raw` keep Prisma's typed builder instead of degrading to `object` at the generic default (#1206). It is imported even when the config declares no lists.
- Only the core types actually used are imported, because a project compiling `.opensaas/` under `noUnusedLocals` cannot edit generated code.
- `readDescriptor` calls `getContractField` once and swallows a throw. `validateConfigFields` has already gated the config and is the step designed to name a throwing field.
- A hook's `item` type is the stored row without computed keys, because hooks run before `resolveOutput` (ADR-0027).

## context.ts

- `next/navigation` is imported lazily, because plain Node cannot resolve it. Known limit: detection reads only the project's own `package.json`, so a workspace that declares `next` only at its root gets no injection.

## Emitted config snippets

- The MCP feature generator puts an explanatory comment above a field entry, not after it. Entries are comma-joined, so a trailing `//` would swallow the separator and the next field.

## Migration known limits

- The Prisma introspector neither checks for nor warns about a composite `@@id`.
- The Keystone introspector reports `isUnique: false` for every field, so unique constraints are lost.
- Outside enum-backed `select` fields, the migration generator maps only a `DateTime` `now()` default and Boolean literal defaults. Other Prisma defaults are dropped without a warning.
- When introspection fails for any reason, the migration generator falls back to an example config without saying so.

## Tests

- Temp directories are realpath'd. jiti reports the canonical module graph and macOS `os.tmpdir()` sits behind `/var` to `/private/var`, so without it the tests fail on every Mac and never on Linux CI.
- Scratch projects live inside the package, not in `os.tmpdir()`, so Node and jiti resolution walk up to its `node_modules` and find core and the declared packs.
- The emitted `prisma.config.ts` is evaluated, not only read, with CI connection variables removed. A `.env` that never loads or an unguarded `loadEnvFile` breaks every Prisma command, and only evaluation shows it.
- The emitted-surface and auto-timestamp suites import core by relative path into `core/src`, because `@opensaas/stack-core` resolves to `dist` and they must run against the tree under test.
- Prisma CLI runs are async. `spawnSync` blocks the event loop the Dev database socket is served on, which deadlocks the first db update (ADR-0063).

## Checked by

From [rule-coverage.md](rule-coverage.md).

- Contract module bindings are prefixed `model_` and enums sit in an `...Enum` namespace: `packages/cli/tests/contract-equivalence.test.ts`
- Pack subpaths resolve under Node's import conditions and `PATTERN_KEY_COMPARE`, tested against a real `import`: `packages/cli/src/generator/extension-spaces.test.ts`
- Orphaned contract-space directories are refused, never removed: `packages/cli/src/generator/extension-spaces.test.ts`
- Seeding an extension space is byte-identical on a second run: `packages/cli/src/generator/extension-spaces.test.ts`
