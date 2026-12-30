---
'@opensaas/stack-auth': patch
'create-opensaas-app': patch
---

Password reset in the starter app is now rate limited, and auth error messages no longer cite decision records that have been retired

`resetPasswordAction` called better-auth's API directly, which skips its rate limiter. It now posts with `postAuthEndpoint`, like sign-in and sign-up. An app scaffolded earlier keeps its own copy, so change `resetPasswordAction` in `lib/actions/auth.ts` there:

```ts
return postToAuth('/reset-password', { newPassword: input.password, token: input.token })
```
