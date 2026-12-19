---
'@opensaas/stack-core': minor
---

Refuse an MCP custom or plugin tool whose Zod `inputSchema` cannot be converted to JSON Schema

It used to be advertised as taking no arguments. It is now refused when the config is resolved and when the MCP handlers are created, naming the tool and its list or plugin. Pass a JSON Schema object as `inputSchema` for such a tool. The handlers also copy each tool when they are created, so mutating a tool object afterwards changes neither what is listed nor what is called.
