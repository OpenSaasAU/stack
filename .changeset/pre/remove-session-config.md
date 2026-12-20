---
'@opensaas/stack-core': minor
---

Remove the unused top-level `session` config key and the `SessionConfig` type

Nothing read it. A session reaches access control through `getContext(session)` or a host (`createServerCaller`, the procedure and MCP handlers). A config that still sets `session` is now a type error: delete the key.
