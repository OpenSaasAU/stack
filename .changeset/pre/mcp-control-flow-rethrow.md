---
'@opensaas/stack-core': patch
---

The MCP handler rethrows a framework's control flow (`redirect()`, `notFound()`, or anything `isFrameworkControlFlow` recognises) to the host instead of logging it and answering 500.
