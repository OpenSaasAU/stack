# A write may tell its own hooks what its list declared, and nothing carries it further

Status: accepted

A list declares `hookContext: { dispatchedByCaller: 'boolean' }`. A `create`, `update` or `delete` on that list may then pass `hookContext: { dispatchedByCaller: true }`, and every list and field hook of that one write reads it from `args.hookContext`, frozen, and `{}` when none was sent. It is never stored.

## Context

A hook often starts a side effect that the caller has already started, or guards a rule that a parent's hook has already checked. There was no way to say so. The workarounds were writing through `context.unsafe`, which skips every hook on the list, a marker column, an `AsyncLocalStorage` flag, and recognising the caller's payload by object identity, which breaks when the engine copies it.

## Considered options

- **Values the list declares (chosen).** The generated types check both ends, a misspelt key is refused rather than ignored, and reading the config shows what a caller may say.
- **An open record on every write.** Rejected: a typo reads as `undefined`, which for a suppressing flag means the side effect runs twice.
- **A `parent` argument on the hooks of a write made inside a hook.** Rejected: it exposes the parent's input to a list that did not ask for it, and answers only one of the two cases.

## Consequences

- A write made inside a hook starts with none. The hook passes on what it means to.
- A value is a boolean, string or number. Anything larger belongs in the row.
- It says nothing about access. An access rule does not receive it, and a hook that relaxes a check on it trusts the server code that sent it.
- An MCP tool call that sends `hookContext` is refused. Server actions and procedure inputs have nowhere to put it, and inside `data` it is an unknown field.

## Checked by

The rules and their checks are listed under ADR-0107 in [rule-coverage.md](rule-coverage.md).
