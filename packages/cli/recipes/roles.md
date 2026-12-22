---
title: Admin role
description: A role on each user that only an admin can change, and admins who can see and moderate everything.
starter: with-auth
---

People start as `user`. An admin sees every user and post, and can publish, unpublish or delete any post, but cannot rewrite an author's title or text.

`role` has its own `create` and `update` rule. Any field an access rule reads needs one: the rule that lets people edit their own row covers every column in it, so without it they could make themselves an admin.

```diff title="eslint.config.js"
@@ -56,4 +56,8 @@
     },
   },
+  {
+    files: ['scripts/*.ts'],
+    rules: { 'no-restricted-imports': 'off' },
+  },
   {
     files: SERVER_ACTION_FILES,
```

```diff title="opensaas.config.ts"
@@ -34,4 +34,12 @@
 }

+const isAdmin = ({ session }: { session: Session | null }): boolean => session?.role === 'admin'
+
+const isSelfOrAdmin: AccessControl = (args) => isAdmin(args) || isSelf(args)
+
+const isAuthorOrAdmin: AccessControl = (args) => isAdmin(args) || isAuthor(args)
+
+const isPublishedOrOwnOrAdmin: AccessControl = (args) => isAdmin(args) || isPublishedOrOwn(args)
+
 function isSessionUserOrCleared(value: unknown, userId: unknown): boolean {
   if (value === undefined || value === null) return true
@@ -70,5 +78,5 @@
       },

-      sessionFields: ['userId', 'email', 'name'],
+      sessionFields: ['userId', 'email', 'name', 'role'],

       rateLimit: {
@@ -80,4 +88,12 @@
       extendUserList: {
         fields: {
+          role: select({
+            options: [
+              { label: 'User', value: 'user' },
+              { label: 'Admin', value: 'admin' },
+            ],
+            defaultValue: 'user',
+            access: { create: isAdmin, update: isAdmin },
+          }),
           accounts: relationship({
             ref: 'Account.user',
@@ -127,6 +143,6 @@
         user: {
           operation: {
-            query: isSelf,
-            update: ({ session, item }) => session?.userId === item.id,
+            query: isSelfOrAdmin,
+            update: isSelfOrAdmin,
             delete: ({ session, item }) => session?.userId === item.id,
           },
@@ -197,8 +213,8 @@
       access: {
         operation: {
-          query: isPublishedOrOwn,
+          query: isPublishedOrOwnOrAdmin,
           create: isSignedIn,
-          update: isAuthor,
-          delete: isAuthor,
+          update: isAuthorOrAdmin,
+          delete: isAuthorOrAdmin,
         },
       },
```

```diff title="types/session.d.ts"
@@ -8,4 +8,6 @@

     name?: string
+
+    role?: 'admin' | 'user'
   }
 }
```

```ts title="scripts/make-admin.ts"
import { getContext } from '../.opensaas/context.ts'

const email = process.argv[2]?.toLowerCase()
if (!email) throw new Error('Usage: tsx scripts/make-admin.ts <email>')

const users = (await getContext()).sudo().db.User
const user = await users.where({ email: { equals: email } }).first()
if (user === null) throw new Error(`No user has the email ${email}. Sign up first.`)

await users.update({ where: { id: user.id }, data: { role: 'admin' } })
console.log(`${email} is an admin.`)
process.exit(0)
```

## Make the first admin

Sign up, then run this while `pnpm dev` is running:

```bash
pnpm exec tsx scripts/make-admin.ts you@example.com
```
