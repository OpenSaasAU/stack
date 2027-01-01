# Hooks and computed fields

Read this before you change `packages/core/src/hooks`, `context`, `secured/field-visibility.ts` or `access/declared-dependencies.ts`. How an app writes a hook, and the order hooks run in, is in `docs/content/concepts/hooks.md`. The rules and what checks each one are in [rule-coverage.md](../adr/rule-coverage.md), under this page's path.

## Computed fields

A computed field is any field with a `resolveOutput` hook, stored or virtual.

- Run its hook, and fetch what it `needs`, only when the field is going to be returned.
- Leave the key out when the hook did not run. A password's raw value is its hash.
- Give the hook its declared `needs` plus the list's system fields, and nothing else. Its answer must not change with what the caller selected or another field declared.
- A hook never sees another computed field's output. The result would depend on the order of the fields.
- No computed field runs on a relation fetched only for `needs`, because that field's own `needs` were not fetched.
- The array form of `needs` reaches one hop. The object form reaches as deep as it is written.
- `needs` wins over a `read` rule: the hook gets the value and the caller does not. Otherwise a `read` rule on one field would silently change another. `generate` refuses a field made from a guarded one unless it has a `read` rule of its own.
- What `needs` adds does not count towards the include depth limit. A caller's legal read must not fail because of a field's config.
- `generate` writes each field's dependency set, and the engine reads that table. Add no second walk of the config: the two would drift.
- When that table lacks a list, work out its row from the config. The bundle is older than the config, and an empty row would hide the list's columns from their hooks.

## Hooks around a write

- Create defaults are filled before `validate`, so it checks what will be stored.
- Split a multi-column field after validation. Split earlier, a bad value becomes empty columns instead of an error.
- If the write matches no row after its hooks ran, roll back what they wrote and return `null`.
- An `afterTransaction` that throws is reported to `onAfterTransactionError`, and every other hook still runs. The write is already saved, so an error would make the caller retry and duplicate it.
- A context built without a Prisma 8 client writes with no transaction and warns once per list and operation, so tests can use a hand-built double.
- The context factory and the write pipeline import each other on purpose. Both are called only at write time, and a third module would only move the cycle.

## What a hook may do

- Only the list's own `resolveInput` and `defaultValue` set a field with `access: { write: 'hooks' }`. `sudo()`, `elevate` and another list's hook are refused, so the list's rule for that value always runs.
- `db.suppliedByHook` and `write: 'hooks'` make a required field optional in the create type, MCP and the admin form, never in the column. A create where no hook fills it is refused by name.
- `elevate(context)` bypasses access inside the hook's own transaction. A second context would miss uncommitted rows, keep its writes after a rollback, and hang on the Dev database's one connection.
- `elevate` bypasses nothing else, and refuses the context an app holds, which has `sudo()`. To find every bypass, search for both names.
- `hookContext` holds only keys the list declares. A misspelt key that was ignored would run a side effect twice.
- `hookContext` stops at the write it was sent with. A hook passes on what it means to. MCP refuses it, because hooks trust it as coming from server code.

## Server actions and singletons

- `serverAction` returns a result and never throws. Next.js hides the message of a thrown error in production.
- Bulk delete goes row by row and reports "N of M". One failure must not stop the rest, and naming the denied rows would show that they exist.
- Look up a bulk action by its key on the server and check `hasAccess` again there. The browser's word is not enough.
- A singleton's `get()` creates the row only when the `query` rule is exactly `true`, or under `sudo()`. An empty read cannot tell "denied" from "missing".
- That create takes an advisory lock and reads again first, so two first reads make one row.

## Prisma's objects

- Look up a namespace or collection with `Reflect.get` and check the result. Prisma's proxies answer `false` to `in` for a collection that exists.

## Replaces

The full text of each record is in Git history:

- [ADR-0027](https://github.com/OpenSaasAU/stack/blob/9ee71c076d27333d8fb5b686060dde3ebd6fd22d/docs/adr/0027-a-computed-field-runs-only-when-it-is-going-to-be-returned.md): when a computed field runs
- [ADR-0051](https://github.com/OpenSaasAU/stack/blob/9ee71c076d27333d8fb5b686060dde3ebd6fd22d/docs/adr/0051-declared-dependencies-are-an-emitted-one-hop-set.md): what `needs` declares
- [ADR-0074](https://github.com/OpenSaasAU/stack/blob/9ee71c076d27333d8fb5b686060dde3ebd6fd22d/docs/adr/0074-a-throwing-after-transaction-hook-is-reported-never-propagated.md): a throwing `afterTransaction`
- [ADR-0076](https://github.com/OpenSaasAU/stack/blob/9ee71c076d27333d8fb5b686060dde3ebd6fd22d/docs/adr/0076-hook-only-fields-are-refused-for-every-caller.md): hook-only fields
- [ADR-0095](https://github.com/OpenSaasAU/stack/blob/9ee71c076d27333d8fb5b686060dde3ebd6fd22d/docs/adr/0095-context-and-write-pipeline-constraints.md): context and write pipeline details
- [ADR-0106](https://github.com/OpenSaasAU/stack/blob/9ee71c076d27333d8fb5b686060dde3ebd6fd22d/docs/adr/0106-a-hook-or-access-rule-elevates-through-a-function.md): `elevate`
- [ADR-0107](https://github.com/OpenSaasAU/stack/blob/9ee71c076d27333d8fb5b686060dde3ebd6fd22d/docs/adr/0107-a-write-may-tell-its-own-hooks-what-its-list-declared.md): `hookContext`
- [ADR-0098](https://github.com/OpenSaasAU/stack/blob/a437825691e8c29ebab0431b87f4d901574c43c8/docs/adr/0098-core-invariants-that-look-like-accidents.md): a bundle older than the config
