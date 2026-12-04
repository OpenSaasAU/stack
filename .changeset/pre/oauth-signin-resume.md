---
'@opensaas/stack-auth': patch
'@opensaas/stack-cli': patch
---

Fix MCP OAuth authorize flows started signed-out: `SignInForm` now forwards the signed OAuth query (`SignInInput.oauthQuery`) and follows the redirect better-auth returns.
