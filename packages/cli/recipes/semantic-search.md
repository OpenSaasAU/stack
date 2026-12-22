---
title: Semantic search
description: Search posts by meaning, with results limited to posts the session can read.
starter: with-auth
packages: @opensaas/stack-rag @prisma/orm-extension-pgvector
---

Set `OPENAI_API_KEY` in `.env`. Saving a post sends its content to OpenAI and stores the embedding beside it. Posts saved before this change have none until they are saved again.

`nearest()` runs under the same `query` rule as any other read, so a search never finds somebody else's draft. The procedure asks for a session because each search is a paid call.

```diff title="lib/procedures.ts"
@@ -1,3 +1,4 @@
 import * as z from 'zod'
+import { createEmbeddingProvider } from '@opensaas/stack-rag/providers'
 import type { ProcedureRegistry } from '@opensaas/stack-core/procedures'
 import { procedure } from '@/.opensaas/procedures'
@@ -81,5 +82,27 @@
 })

+export const searchPosts = procedure({
+  description: 'Find the posts closest in meaning to a phrase',
+  input: z.object({ query: z.string().trim().min(1).max(500) }),
+  output: z.array(z.object({ slug: z.string(), title: z.string(), score: z.number() })),
+  access: ({ session }) => session !== null,
+  expose: ['web'],
+  run: async ({ input, context }) => {
+    const provider = createEmbeddingProvider({
+      type: 'openai',
+      apiKey: process.env.OPENAI_API_KEY ?? '',
+      model: 'text-embedding-3-small',
+    })
+    const matches = await context.db.Post.nearest(
+      'contentEmbedding',
+      await provider.embed(input.query),
+      { limit: 10 },
+    )
+    return matches.map(({ item, score }) => ({ slug: item.slug, title: item.title, score }))
+  },
+})
+
 export const procedures = {
+  searchPosts,
   createPost,
   updatePost,
```

```diff title="opensaas.config.ts"
@@ -2,4 +2,6 @@
 import { text, relationship, select, timestamp, integer } from '@opensaas/stack-core/fields'
 import { authPlugin } from '@opensaas/stack-auth'
+import { openaiEmbeddings, ragPlugin } from '@opensaas/stack-rag'
+import { embedding } from '@opensaas/stack-rag/fields'
 import type { AccessControl, Session } from '@opensaas/stack-core'
 import type { Lists } from './.opensaas/lists'
@@ -51,4 +53,10 @@
 export default config({
   plugins: [
+    ragPlugin({
+      provider: openaiEmbeddings({
+        apiKey: process.env.OPENAI_API_KEY ?? '',
+        model: 'text-embedding-3-small',
+      }),
+    }),
     authPlugin({
       emailAndPassword: {
@@ -168,4 +176,10 @@
           },
         }),
+        contentEmbedding: embedding({
+          sourceField: 'content',
+          provider: 'openai',
+          dimensions: 1536,
+          autoGenerate: true,
+        }),
         internalNotes: text({
           ui: { displayMode: 'textarea' },
```

Call it from a client component with `callProcedure('searchPosts', { query })`, as `app/posts/post-controls.tsx` does.
