---
'@opensaas/stack-cli': patch
---

A config load no longer evicts modules the host process required while it ran. An edit to a project `.cjs` or `.mjs` import still needs a restart; the limit is now stated on `loadOpenSaasConfig`.
