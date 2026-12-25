---
'@opensaas/stack-core': minor
---

Let a `validate` hook give its refusal a code

`addValidationError` takes an optional `code`, and the `ValidationError` the write throws lists
every distinct code on `codes`, so server code can tell one refusal from another without matching
on its message:

```typescript
addValidationError('This term has finished', { code: 'TERM_CLOSED' })

if (error instanceof ValidationError && error.codes.includes('TERM_CLOSED')) {
  // handle it
}
```
