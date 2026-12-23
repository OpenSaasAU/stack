---
'create-opensaas-app': minor
---

Scaffolds 0.44 projects: the Prisma 8 contract, the Dev database loop and, in the auth template, procedures. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

- The auth template writes its post actions as procedures, and `pnpm lint` stops other modules from building a context of their own.
- Projects are ES modules and need Node.js 22.18 or later.
