---
'@opensaas/stack-auth': minor
---

`socialProviders` takes every option Better Auth has for a provider

Each provider was limited to `clientId`, `clientSecret` and `enabled`, and anything else was dropped.
Its options now have Better Auth's own types and reach the Better Auth instance:

    authPlugin({
      socialProviders: {
        google: { clientId, clientSecret, prompt: 'select_account', getAccountFields },
      },
    })

If you repeated a provider under `betterAuthOptions.socialProviders` to set these, move them here.
A provider name or option that Better Auth doesn't have is now a type error. The exported `OAuthProvider` type now
includes Better Auth's function form, so narrow it before you read `clientId`.
