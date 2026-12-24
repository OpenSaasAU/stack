# A hook or an access rule elevates through a function, inside its own transaction

Status: accepted

`elevate(context)`, exported from `@opensaas/stack-core`, takes the `context` a hook or an access rule was handed and returns the same context with its access decisions bypassed. It keeps the transaction, the session, the plugins and the row lock lane. The `StackContext` an application holds is refused, by its type and at runtime, because it has `sudo()`.

## Context

ADR-0052 left hooks with an `AccessContext`, which has no `sudo()`. An integrity check, such as refusing a delete while any dependant exists, has to count rows the caller cannot see. Run under the caller's access it misses them and passes, so it fails open. The alternative, `(await getContext()).sudo()`, opens another connection: it misses uncommitted rows, its writes survive a rollback, and on the single-connection Dev database it blocks.

Access rules need the same thing. A relation named in an Access Filter also gets the related list's own rule ([ADR-0061](https://github.com/OpenSaasAU/stack/blob/f79a8505462edba58cfafbe24097e4c9bb62d083/docs/adr/0061-no-key-reaches-the-orm-the-access-filter-has-not-scoped.md)), so two lists scoped through each other are cyclic, and the way out is to resolve the ids first with an elevated read.

## Considered options

- **A function (chosen).** `AccessContext` gains no member, so its type stays free of the self-reference that a `sudo(): AccessContext<DB>` method brought back into every hook's types.
- **A `sudo()` method on hook contexts.** Rejected for that reason, and because it would suggest the hook context is the application's context, which also has `transaction` and `unsafe`.
- **Marking a predicate as trusted, so the related list's rule is not added.** Rejected: a filter that silently skips another list's rule is a bypass nobody can find by searching for one.

## Consequences

- `elevate` bypasses access and nothing else. Hooks, validation and the Where vocabulary still run, and a hook-only field is still refused.
- Used in `beforeTransaction` and `afterTransaction` it runs on the connection those hooks have, outside the write's transaction.
- Searching a codebase for `sudo(` no longer finds every bypass. Search for `elevate(` as well.

## Checked by

The rules and their checks are listed under ADR-0106 in [rule-coverage.md](rule-coverage.md).
