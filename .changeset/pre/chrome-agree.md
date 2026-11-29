---
'@opensaas/stack-ui': minor
'@opensaas/stack-core': minor
'create-opensaas-app': patch
---

Brand the admin, name lists in the plural, and theme under a strict CSP

`ui.brand` sets the name, and an optional logo, that the admin shows in place of
"OpenSaas Admin":

```typescript
export default config({
  db: { provider: 'postgresql' },
  lists: {},
  ui: { brand: { name: 'Acme Console', logo: '/acme.svg' } },
})
```

Lists are now named in the plural in the sidebar, on list pages, on the
dashboard and in "Back to …" links, using `ui.plural` when a list sets one.

`AdminUI` takes a `nonce` for the inline style that carries `ui.theme`. The sidebar
no longer marks a list active on another list whose URL starts with its own
(`/post` on `/post-tag`).
