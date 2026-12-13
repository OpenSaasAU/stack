---
'@opensaas/stack-core': minor
---

Contexts report their transaction state publicly: `context.isTransactionBound` is true inside `context.transaction()` and in a write's hook context, and `context.transactionId` is an opaque `TransactionId` comparable with `===` (a nested `transaction()` joins the outer one and reports the same id).

```ts
if (context.isTransactionBound) throw new Error('refusing to run inside a transaction')
if (grant.transactionId !== context.transactionId) throw new Error('grant issued elsewhere')
```
