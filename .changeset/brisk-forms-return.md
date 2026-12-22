---
'@opensaas/stack-core': minor
'@opensaas/stack-ui': minor
---

Tell a user whose session ended that they were signed out, instead of "Access denied"

A form save refused because the session ended now says "You've been signed out. Sign in again to save.", with a link that opens sign-in in a new tab, and keeps what was typed. `AdminUI` links to `basePath`; set `signInHref` when sign-in lives elsewhere:

```tsx
<AdminUI signInHref="/sign-in" {...props} />
```

`context.serverAction` marks such a refusal with `noSession: true`.
