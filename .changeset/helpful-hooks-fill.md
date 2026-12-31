---
'@opensaas/stack-core': minor
'@opensaas/stack-cli': minor
'@opensaas/stack-ui': minor
---

`db.suppliedByHook` lets a create leave out a required field that a hook fills

    account: relationship({
      ref: 'Account',
      db: { isNullable: false, suppliedByHook: true },
    })

The generated create type, the MCP create tool and the admin's create form no longer ask for the field. The column stays `NOT NULL`, and a create where no `resolveInput` hook fills it is refused by name.

A required field declared `access: { write: 'hooks' }`, which no caller may send, is now optional in the generated create type too. Run `opensaas generate` to update your types.
