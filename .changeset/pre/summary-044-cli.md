---
'@opensaas/stack-cli': minor
---

0.44 generates for Prisma 8. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

**Breaking**

- `opensaas generate` writes a TypeScript Contract module, runs `prisma contract emit` for the committed contract artifacts, and writes `prisma.config.ts`, each Extension pack's migration space and the `.opensaas/` bundle. No Prisma schema file is written, and `output.contractModule` replaces `output.prismaSchema`.
- The package has no root import. Use the `opensaas` binary.
- The MCP server's feature wizard is replaced by recipes. `opensaas_list_recipes` and `opensaas_get_recipe` serve tested diffs, and `opensaas_validate_config` replaces `opensaas_validate_feature`.
- Node.js 22.18 or later is required, and an older one is refused by name.

**New**

- `opensaas dev` starts the Dev database, reconciles the schema and runs the app. A change that would lose data is held back with the commands to apply it, including a rename that keeps the column's data.
- `opensaas db update` applies a held-back change, and `opensaas db plan` writes the next migration package offline.
- `opensaas migrate junction-ids` and `opensaas migrate fk-renames` help adopt a 0.43 database.
- `opensaas graph` indexes a repository's imports, runs pattern checks over them, compares two commits and publishes the results.
- The MCP server runs on the v2 MCP SDK.
