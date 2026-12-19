---
'@opensaas/stack-cli': minor
---

0.44 generates for Prisma 8. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

- `opensaas generate` writes a TypeScript Contract module, runs `prisma contract emit` for the committed contract artifacts, and writes `prisma.config.ts`, each Extension pack's migration space and the `.opensaas/` bundle. No Prisma schema file is written.
- `opensaas dev` starts the Dev database, reconciles the schema and runs the app, staging each config change until its plan applies.
- `opensaas db update` applies a change the running loop staged, and `opensaas db plan` writes the next migration package offline.
- `opensaas migrate fk-renames` and `opensaas migrate junction-ids` help adopt a 0.43 database.
- The MCP server bin runs on the v2 MCP SDK.
