---
'@opensaas/stack-core': minor
---

MCP custom and plugin tools can declare an optional `outputSchema` (Zod or JSON Schema). It is advertised in `tools/list`, and the result is returned as `structuredContent` beside the JSON text block. A Zod schema is checked first, and a result that fails it is answered as a tool error.

```ts
customTools: [
  {
    name: 'summarise',
    description: '…',
    inputSchema,
    outputSchema: z.object({ summary: z.string() }),
    handler,
  },
]
```

Generated `list_<list>_<operation>` tools declare no `outputSchema`, so their output stays text-only.
