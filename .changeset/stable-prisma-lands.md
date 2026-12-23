---
'@opensaas/stack-core': minor
'@opensaas/stack-cli': minor
'@opensaas/stack-auth': minor
'@opensaas/stack-rag': minor
'@opensaas/stack-ui': minor
---

Move to Prisma 8.0.1, the first stable Prisma 8

The stack now accepts any Prisma 8 release from 8.0.1 instead of one exact release candidate. Give `prisma` and every `@prisma/orm-*` entry in your `package.json` the same range, then install:

    "@prisma/orm-postgres": "^8.0.1",
    "prisma": "^8.0.1"

From 8.0.0-rc.30 there is nothing to generate, migrate or sign. From an earlier release candidate, follow the deploy guide.
