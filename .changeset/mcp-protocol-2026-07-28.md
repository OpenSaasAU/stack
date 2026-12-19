---
'@opensaas/stack-core': minor
'@opensaas/stack-cli': minor
---

Serve MCP protocol 2026-07-28 beside the handshake-based versions

`createMcpHandlers` now answers stateless 2026-07-28 requests, which carry their version and client capabilities in `params._meta`, on the same endpoint as `initialize`-based clients. It implements `server/discover`, checks the `MCP-Protocol-Version`, `Mcp-Method` and `Mcp-Name` headers against the body, refuses an unsupported version with `UnsupportedProtocolVersion` listing the supported ones, and adds `resultType` and the server's identity to every result. Legacy `initialize` now negotiates up to `2025-11-25`, and `notifications/initialized` is answered `202`.

`opensaas mcp`'s local server moves from `@modelcontextprotocol/sdk` 1.x to `@modelcontextprotocol/server` 2.x and serves both eras over stdio.
