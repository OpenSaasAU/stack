---
'@opensaas/stack-core': minor
---

0.44 moves the stack onto Prisma 8's contract-driven ORM. PostgreSQL is the only provider. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

- Reads are composed on `context.db.<List>`, keyed by the config's PascalCase list name, and run by a terminal: `context.db.Post.where({ published: { equals: true } }).orderBy({ title: 'asc' }).all()`. `first()`, `aggregate()` and `nearest()` are the other terminals, and the Prisma-style read methods are gone.
- Writes take the row's identity and scalars: `create({ data })`, `update({ where: { id }, data })`, `delete({ where: { id } })`. An edge is written with `connect` on the field that owns the foreign key, and `null` clears it. There are no nested writes, and a write takes no `select` or `include`.
- `context.unsafe` is the Unsafe surface for application-authored SQL. The secured surface has no SQL escape.
- `context.transaction` keeps access control and hooks, and `.forUpdate()` takes a row lock inside it. It takes no isolation option.
- The config: `db.provider: 'postgresql'`, `db.idField` (default `uuid7`), `db.extensions`, `db.client`, per-list `db.indexes`, and `db.timestamps`, which is off by default. Many-to-many is a declared junction list.
- `opensaas dev` runs a Dev database in process, and setting `DATABASE_URL` uses your own Postgres instead.
- Procedures (`@opensaas/stack-core/procedures`) serve application actions over HTTP and MCP, and a host-minted Actor rides on the session.
- `createTestContext` (`@opensaas/stack-core/testing`) builds a fully secured Test context over an in-process database.
- MCP write tools are off until a list enables them, and the handler serves protocol versions 2025-11-25 and 2026-07-28.
