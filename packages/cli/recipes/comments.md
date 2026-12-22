---
title: Comments
description: Comments on posts, visible wherever the post is, that only their author can change.
starter: with-auth
---

`isOnVisiblePost` asks for comments whose post this session can see. The engine applies the `Post` rule inside it, so a comment on a draft stays as hidden as the draft.

The author always comes from the session. Naming someone else is refused.

```diff title="lib/procedures.ts"
@@ -81,5 +81,22 @@
 })

+export const addComment = procedure({
+  description: 'Comment on a post as the signed-in person',
+  input: z.object({ postId: z.uuid(), body: z.string().trim().min(1).max(2000) }),
+  output: z.object({ id: z.string() }),
+  failures: { NOT_CREATED: 'The comment was not created' },
+  access: ({ session }) => session?.actor?.kind === 'human',
+  expose: ['web'],
+  run: async ({ input, context, fail }) => {
+    const comment = await context.db.Comment.create({
+      data: { body: input.body, post: { connect: { id: input.postId } } },
+    })
+    if (comment === null) throw fail('NOT_CREATED')
+    return { id: comment.id }
+  },
+})
+
 export const procedures = {
+  addComment,
   createPost,
   updatePost,
```

```diff title="opensaas.config.ts"
@@ -34,4 +34,6 @@
 }

+const isOnVisiblePost: AccessControl = () => ({ post: { some: {} } })
+
 function isSessionUserOrCleared(value: unknown, userId: unknown): boolean {
   if (value === undefined || value === null) return true
@@ -111,4 +113,5 @@
             },
           }),
+          comments: relationship({ ref: 'Comment.author', many: true }),
           notes: relationship({
             ref: 'Note.owner',
@@ -186,4 +189,5 @@
         publishedAt: timestamp(),
         viewCount: integer({ defaultValue: 0 }),
+        comments: relationship({ ref: 'Comment.post', many: true }),
         author: relationship({
           ref: 'User.posts',
@@ -280,4 +284,37 @@
     }),

+    Comment: list<Lists.Comment.TypeInfo>({
+      fields: {
+        body: text({
+          validation: { isRequired: true, length: { max: 2000 } },
+          ui: { displayMode: 'textarea' },
+        }),
+        post: relationship({
+          ref: 'Post.comments',
+          db: { isNullable: false },
+          access: { update: () => false },
+        }),
+        author: relationship({
+          ref: 'User.comments',
+          access: { create: linksOnlyToSessionUser('author'), update: () => false },
+        }),
+      },
+      db: { timestamps: true },
+      access: {
+        operation: {
+          query: isOnVisiblePost,
+          create: isSignedIn,
+          update: isAuthor,
+          delete: isAuthor,
+        },
+      },
+      hooks: {
+        resolveInput: async ({ operation, resolvedData, context }) => {
+          if (operation !== 'create' || !context.session?.userId) return resolvedData
+          return { ...resolvedData, author: { connect: { id: context.session.userId } } }
+        },
+      },
+    }),
+
     Note: list<Lists.Note.TypeInfo>({
       fields: {
```

```tsx title="app/posts/[slug]/comment-form.tsx"
'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { createProcedureClient } from '@opensaas/stack-core/procedures/client'
import type { procedures } from '@/lib/procedures'

const callProcedure = createProcedureClient<typeof procedures>()

export function CommentForm({ postId }: { postId: string }) {
  const router = useRouter()
  const [body, setBody] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function submit() {
    const result = await callProcedure('addComment', { postId, body })
    if (!result.success) return setError(result.error.message)
    setError(null)
    setBody('')
    router.refresh()
  }

  return (
    <form action={submit} className="space-y-2">
      <textarea
        aria-label="Comment"
        required
        maxLength={2000}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        className="w-full rounded border p-2"
      />
      {error === null ? null : <p role="alert">{error}</p>}
      <button type="submit" className="rounded bg-blue-600 px-4 py-2 text-white">
        Add comment
      </button>
    </form>
  )
}
```

```tsx title="app/posts/[slug]/page.tsx"
import { notFound } from 'next/navigation'
import { getServerContext } from '@/lib/server'
import { CommentForm } from './comment-form'

export const dynamic = 'force-dynamic'

export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const context = await getServerContext()
  const post = await context.db.Post.where({ slug: { equals: slug } }).first()
  if (post === null) notFound()

  const comments = await context.db.Comment.where({ postId: { equals: post.id } })
    .orderBy({ createdAt: 'asc' })
    .limit(100)
    .all()

  return (
    <article className="mx-auto max-w-2xl space-y-6 p-8">
      <h1 className="text-3xl font-bold">{post.title}</h1>
      <p className="whitespace-pre-wrap">{post.content}</p>
      <h2 className="text-xl font-semibold">Comments</h2>
      <ul className="space-y-2">
        {comments.map((comment) => (
          <li key={comment.id} className="whitespace-pre-wrap rounded border p-3">
            {comment.body}
          </li>
        ))}
      </ul>
      {context.session === null ? null : <CommentForm postId={post.id} />}
    </article>
  )
}
```

Link to the new page from the post list with `/posts/<slug>`.
