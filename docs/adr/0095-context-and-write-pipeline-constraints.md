# Context and write pipeline constraints

Status: accepted

These were comments in `packages/core/src/context/` until ADR-0088.

## Writes

- **A write that ends as `null` after its hooks ran rolls them back.** When the persist matches no row (a `beforeOperation` removed it, say), the pipeline throws `WriteAbandonedSignal` inside the transaction so the hooks' writes roll back, and the caller gets `null`.
- **Multi-column splitting runs after validation** (#789). Splitting first let an unrecognised value become `null` part columns instead of throwing.
- **A context without a Prisma 8 client writes without a transaction, and warns.** `getContext` given a hand-built ORM double has no transaction opener, so each write runs directly against the handle. It warns once per list and operation rather than refusing, so tests that build a double still run. That path is also why the Unsafe surface types the client's raw lane and contract loosely and narrows them at runtime (#2646).
- **The context factory and the write pipeline import each other, on purpose.** The write pipeline calls back into `buildDbDelegate` and `rebindDb`, and `buildDbDelegate` wraps the pipeline, so moving either into a third module only moves the cycle. It is safe because both are called at write time, never while modules are being evaluated. Injecting `rebindDb` would break the cycle, but it adds a seam that has no other purpose (#2646).

## Server-facing helpers

- **`serverAction` returns a result object and never throws**, because Next.js redacts a thrown error's message in a production server action.
- **Bulk delete deletes row by row** through the secured context and reports "N of M". One row's failure does not abort the rest, and the answer never says which rows were denied. A custom bulk action's handler is looked up by key on the server and its `hasAccess` gate is re-checked there.

## Singletons

- **`get()` auto-creates only for a strict `true` query rule, or under `sudo()`.** `first()` cannot tell denied from absent, so `get()` consults the rule directly. A filter-returning rule, `false` or a missing rule never creates. The create runs under an advisory lock.

## Prisma 8 proxies

- Prisma 8's `orm` root and namespaces are proxies with a `get` trap and no `has` trap, so `key in namespace` is false for a collection that exists. Every lookup goes through `Reflect.get` and checks the result.
