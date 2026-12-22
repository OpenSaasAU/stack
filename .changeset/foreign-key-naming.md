---
'@opensaas/stack-core': minor
'@opensaas/stack-cli': minor
---

Adopt a Prisma 7 database without renaming its columns

`db.foreignKeyNaming: 'prisma7'` stores each foreign key in a column named after its relationship field, as Prisma 7 did. The default is still `<field>Id`, and your code uses `<field>Id` either way. Use it with `indexNaming`, and skip `opensaas migrate fk-renames`:

    db: {
      provider: 'postgresql',
      foreignKeyNaming: 'prisma7',
      indexNaming: 'prisma7',
    }

`db.foreignKey.map` may now equal the field's own name, and a scalar column may share a relationship's name. Prisma 8.0.0-rc.30 fixed the include that mixed the two up.

`idDatabaseDefault: true` in a list's `db` gives its id a database default too. Set it on a junction list over a Prisma 7 many-to-many table, and `opensaas migrate junction-ids` adds the default, so an app still on Prisma 7 can keep linking rows.
