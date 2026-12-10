---
'@opensaas/stack-core': minor
---

The MCP handler negotiates its protocol version (`2025-06-18`, `2025-03-26` or `2024-11-05`, answering an unknown request with the newest) and procedure tools now advertise an `outputSchema` for the result envelope and return it as `structuredContent` alongside the text content.
