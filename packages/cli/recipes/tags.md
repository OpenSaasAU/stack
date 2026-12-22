---
title: Tags
description: Tags shared by every post, where only a post's author can tag it.
starter: with-auth
---

Many-to-many needs a list of its own: `PostTag` holds one row per post and tag, and the unique index stops duplicates.

`namesOwnPost` looks the post up before a tag is added, because a `create` rule has no existing row to filter on.

```diff title="opensaas.config.ts"
@@ -2,5 +2,5 @@
 import { text, relationship, select, timestamp, integer } from '@opensaas/stack-core/fields'
 import { authPlugin } from '@opensaas/stack-auth'
-import type { AccessControl, Session } from '@opensaas/stack-core'
+import type { AccessControl, FieldAccessRuleArgs, Session } from '@opensaas/stack-core'
 import type { Lists } from './.opensaas/lists'

@@ -34,4 +34,31 @@
 }

+const isOnVisiblePost: AccessControl = () => ({ post: { some: {} } })
+
+const isOnOwnPost: AccessControl = ({ session }) => {
+  if (!session) return false
+  return { post: { some: { authorId: { equals: session.userId } } } }
+}
+
+const namesOwnPost = async ({
+  session,
+  inputData,
+  context,
+}: FieldAccessRuleArgs<'create'>): Promise<boolean> => {
+  const id = connectedId(inputData.post) ?? inputData.postId
+  if (!session?.userId || typeof id !== 'string') return false
+  const post = await context.db.Post.where({
+    id: { equals: id },
+    authorId: { equals: session.userId },
+  }).first()
+  return post !== null
+}
+
+function connectedId(value: unknown): unknown {
+  if (typeof value !== 'object' || value === null || !('connect' in value)) return undefined
+  const target = value.connect
+  return typeof target === 'object' && target !== null && 'id' in target ? target.id : undefined
+}
+
 function isSessionUserOrCleared(value: unknown, userId: unknown): boolean {
   if (value === undefined || value === null) return true
@@ -186,4 +213,5 @@
         publishedAt: timestamp(),
         viewCount: integer({ defaultValue: 0 }),
+        tags: relationship({ ref: 'PostTag.post', many: true }),
         author: relationship({
           ref: 'User.posts',
@@ -280,4 +308,42 @@
     }),

+    Tag: list<Lists.Tag.TypeInfo>({
+      fields: {
+        name: text({ validation: { isRequired: true }, isIndexed: 'unique' }),
+        posts: relationship({ ref: 'PostTag.tag', many: true }),
+      },
+      access: {
+        operation: {
+          query: () => true,
+          create: isSignedIn,
+          update: () => false,
+          delete: () => false,
+        },
+      },
+    }),
+
+    PostTag: list<Lists.PostTag.TypeInfo>({
+      fields: {
+        post: relationship({
+          ref: 'Post.tags',
+          db: { isNullable: false, onDelete: 'cascade' },
+          access: { create: namesOwnPost },
+        }),
+        tag: relationship({
+          ref: 'Tag.posts',
+          db: { isNullable: false, onDelete: 'cascade' },
+        }),
+      },
+      db: { indexes: [{ fields: ['post', 'tag'], unique: true }] },
+      access: {
+        operation: {
+          query: isOnVisiblePost,
+          create: isSignedIn,
+          update: () => false,
+          delete: isOnOwnPost,
+        },
+      },
+    }),
+
     Note: list<Lists.Note.TypeInfo>({
       fields: {
```

## Read posts by tag

```typescript
const posts = await context.db.Post.where({
  tags: { some: { tagId: { equals: tagId } } },
}).all()
```
