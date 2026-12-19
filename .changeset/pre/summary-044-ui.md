---
'@opensaas/stack-ui': minor
---

The Admin UI runs on 0.44's secured surface. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

- List and item views read through `context.db`'s composed reads, and the list total is an `aggregate`.
- The item form writes edges with `connect`, adds a to-many edge as a junction row under that list's create access, and parses ids through the contract.
- Field components receive `id` and `nullable`, and `useFieldValidity` lets a component block submit while its input is invalid.
- `serializeFieldConfigs` is exported from `@opensaas/stack-ui/server`, and client modules import from the client-safe subpaths.
