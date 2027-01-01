---
'@opensaas/stack-auth': minor
---

Let a CDN cache the public keys that verify MCP tokens

`/api/auth/jwks` now answers with `Cache-Control: public, max-age=0, s-maxage=1800`, so on Vercel an MCP connection no longer wakes a sleeping database just to check its token. There is nothing to set up.

If you replace a signing key by hand, purge the CDN cache (`vercel cache purge --type cdn`). Otherwise tokens signed with the new key can be refused for about half an hour, and tokens signed with a removed key can still pass. An app that sets `jwks.rotationInterval` gets no cache header.
