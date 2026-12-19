---
'@opensaas/stack-core': minor
---

Remove `mcp.auth`, `mcp.resource` and the `McpAuthConfig` type, which nothing read

The OAuth scopes and resource that take effect are the ones on Better Auth's `mcp()` plugin in `authPlugin({ betterAuthPlugins })` and on `createBetterAuthMcpAdapter`. Delete `auth` and `resource` from your `mcp` config; a config that still sets them is a type error.
