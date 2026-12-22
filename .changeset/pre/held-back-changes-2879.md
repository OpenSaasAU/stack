---
'@opensaas/stack-cli': minor
'@opensaas/stack-core': patch
---

`opensaas dev` offers a rename when a change is held back, and the app says why it stopped (#2879, #2880)

Renaming a field used to plan as a drop and an add, and accepting it lost the data. The loop now prints a command that keeps it:

```bash
pnpm db:update --plan <id> --rename Product.stock:Product.quantity
```

While a change is held back, the app answers with those commands in place of unrelated ORM errors.
