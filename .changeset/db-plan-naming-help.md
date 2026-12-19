---
'@opensaas/stack-cli': minor
---

`opensaas db plan` numbers its default migration name when one planned in the same minute already exists, and `--help` says planning is offline and needs no `DATABASE_URL`:

```bash
opensaas db plan --help
opensaas db plan --name add-tags
```

A failed reconcile during `opensaas dev` prints Prisma's summary and reason instead of a raw JSON envelope. The CLI package no longer has a root import entry; use the `opensaas` binary.
