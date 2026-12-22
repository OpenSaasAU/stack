---
title: Image upload
description: A cover image on each post, uploaded from the admin and checked for type and size.
starter: with-auth
packages: @opensaas/stack-storage sharp
---

The admin form gains an upload field for `cover`. Files go to `public/uploads`, so anyone with the address can open one, even on a draft.

Local disk suits development and a single server. For serverless hosting use `@opensaas/stack-storage-s3` or `@opensaas/stack-storage-vercel`: https://stack.opensaas.au/docs/how-to/storage

```diff title=".gitignore"
@@ -15,4 +15,7 @@
 dist

+# Uploads
+public/uploads/
+
 # Misc
 .DS_Store
```

```diff title="next.config.mjs"
@@ -1,5 +1,7 @@
 /** @type {import('next').NextConfig} */
 const nextConfig = {
+  experimental: { serverActions: { bodySizeLimit: '6mb' } },
+  serverExternalPackages: ['sharp'],
   logging: { serverFunctions: false },
   transpilePackages: ['@opensaas/stack-ui', '@opensaas/stack-core', '@opensaas/stack-auth'],
 }
```

```diff title="opensaas.config.ts"
@@ -2,4 +2,6 @@
 import { text, relationship, select, timestamp, integer } from '@opensaas/stack-core/fields'
 import { authPlugin } from '@opensaas/stack-auth'
+import { localStorage } from '@opensaas/stack-storage'
+import { image } from '@opensaas/stack-storage/fields'
 import type { AccessControl } from '@opensaas/stack-core'
 import type { Lists } from './.opensaas/lists'
@@ -116,4 +118,11 @@
   },

+  storage: {
+    covers: localStorage({
+      uploadDir: './public/uploads/covers',
+      serveUrl: '/uploads/covers',
+    }),
+  },
+
   lists: {
     Post: list<Lists.Post.TypeInfo>({
@@ -158,4 +167,12 @@
         publishedAt: timestamp(),
         viewCount: integer({ defaultValue: 0 }),
+        cover: image({
+          storage: 'covers',
+          validation: {
+            maxFileSize: 5 * 1024 * 1024,
+            acceptedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
+          },
+          ui: { helpText: 'JPG, PNG or WebP, up to 5 MB' },
+        }),
         author: relationship({ ref: 'User.posts', ui: { itemView: { fieldMode: 'read' } } }),
       },
```
