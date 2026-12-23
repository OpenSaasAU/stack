---
'@opensaas/stack-ui': minor
---

Add `adminMetadata`, which gives each admin page its own document title

```tsx
export async function generateMetadata({ params }: AdminPageProps) {
  const { admin } = await params
  return adminMetadata({ config: await config, params: admin })
}
```

Titles read "Posts - Acme Console", "New Post - Acme Console" and "Edit Post - Acme Console", with the app's name from `ui.brand.name`.
