---
'@opensaas/stack-cli': minor
---

Replace the MCP `opensaas_validate_feature` checklist with `opensaas_validate_config`, which loads `opensaas.config.ts` (or `configPath`) and runs the validation `opensaas generate` runs before emitting, returning every refusal or a pass without writing files. The optional `feature` argument appends that feature's manual checklist.
