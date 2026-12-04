---
'@opensaas/stack-core': patch
---

`createMcpHandlers` now caps the request body (`maxBodyBytes`, default 1 MiB, answered as a JSON-RPC error with 413), and procedure field errors are truncated to 200 characters so an unknown key is not echoed back in full.
