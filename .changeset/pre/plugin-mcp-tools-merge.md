---
'@opensaas/stack-core': patch
---

Fix `extendList` replacing a list's `mcp.tools`, `mcp.scopes` and `mcp.customTools` whole: they now merge per key, and a plugin changing a key the list already sets throws (ADR-0103).
