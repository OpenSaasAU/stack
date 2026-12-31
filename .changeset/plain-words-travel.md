---
'@opensaas/stack-core': minor
---

A mistake in the calling code now throws `UsageError`

`ValidationError` covered both a refusal meant for a person and a misuse of `context.db`, such as a filter on an unknown field or deleting a singleton. The second kind is now a `UsageError`, which extends `ValidationError`, so existing `instanceof ValidationError` checks keep working:

    if (error instanceof ValidationError && !(error instanceof UsageError)) {
      return { error: error.errors.join(' ') }
    }
    throw error

Its `name` is `UsageError`, so code that compares `error.name` with `'ValidationError'` no longer matches these. Messages are unchanged.
