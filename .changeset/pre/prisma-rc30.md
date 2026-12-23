---
'@opensaas/stack-core': minor
'@opensaas/stack-cli': minor
'@opensaas/stack-auth': minor
'@opensaas/stack-rag': minor
'@opensaas/stack-ui': minor
---

Move to Prisma ORM 8.0.0-rc.30 and Prisma CLI 8.0.0-rc.46

Install the matching versions, run `pnpm generate`, and commit the result. Deploy every pending migration with your current release first, then sign each existing database once after `prisma db migrate`:

    prisma db migrate
    prisma db sign --no-advance-ref

With pgvector, the generated contract now declares the Postgres extension and `migrations/pgvector/` goes away. An app that has migrations adds one line to its first vector migration. The deploy guide has the steps.

`postgresExtension` on a `db.extensions` entry names the Postgres extension a pack needs, or the schema to install it in.

A `db.extensions` name may no longer be `autoincrement`, `extension`, `now`, `postgres15`, `postgresDriver` or `sql`, because the generated contract imports those names.
