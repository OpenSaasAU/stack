# @opensaas/stack-auth

Better-auth integration for OpenSaas Stack - Add authentication to your app in minutes.

## Features

- **Auto-generated Auth Tables** - User, Session, Account, and Verification lists created automatically
- **Session Integration** - Seamless integration with OpenSaas access control system
- **Pre-built UI Components** - Sign in, sign up, and forgot password forms ready to use
- **Multiple Auth Methods** - Email/password, OAuth providers (GitHub, Google, etc.)
- **Email Verification** - Built-in email verification support
- **Password Reset** - Forgot password flow included
- **Type-Safe** - Full TypeScript support with automatic type generation
- **Configurable Sessions** - Choose which user fields to include in session

## Installation

```bash
pnpm add @opensaas/stack-auth better-auth
```

## Quick Start

### 1. Update Your Config

Add `authPlugin()` to your config's `plugins` array:

```typescript
// opensaas.config.ts
import { config } from '@opensaas/stack-core'
import { authPlugin } from '@opensaas/stack-auth'

export default config({
  db: { provider: 'postgresql' },
  lists: {
    // Your custom lists here
  },
  plugins: [
    authPlugin({
      emailAndPassword: { enabled: true },
      emailVerification: { enabled: true },
      passwordReset: { enabled: true },
      sessionFields: ['userId', 'email', 'name'],
    }),
  ],
})
```

`postgresql` is the only provider, and the connection comes from
`DIRECT_DATABASE_URL` / `DATABASE_URL` or the Dev database `opensaas dev`
starts — not from a `db.url` key.

### 2. Generate and Apply the Schema

`pnpm generate` writes the schema contract, including the auth tables. Locally,
`pnpm dev` runs the Dev database and applies it; when the loop reports a staged
change, accept it from a second terminal with `pnpm db:update` (which talks to
that loop and does nothing without it). In a deployment the same change is a
committed migration applied by `prisma db migrate`.

```bash
pnpm generate
pnpm db:update
```

### 3. Create Auth Server Instance

`createAuth` takes the config and the generated `rawOpensaasContext` — a promise
it resolves lazily, so this module is safe to import at module scope. Both are
required; better-auth's adapter reaches the database through that context rather
than opening a connection of its own.

```typescript
// lib/auth.ts
import { createAuth } from '@opensaas/stack-auth/server'
import config from '../opensaas.config'
import { rawOpensaasContext } from '@/.opensaas/context'

export const auth = createAuth(config, rawOpensaasContext)

export const GET = auth.handler
export const POST = auth.handler
```

### 4. Set Up Auth Route

```typescript
// app/api/auth/[...all]/route.ts
export { GET, POST } from '@/lib/auth'
```

### 5. Create Auth Server Actions

The pre-built forms submit through app-owned server actions (calling better-auth's
server API directly) instead of a browser client. `createAuth` auto-adds better-auth's
`nextCookies` plugin, so the session cookie set inside these actions persists.

```typescript
// lib/actions/auth.ts
'use server'

import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import type { AuthActionResult, SignInInput } from '@opensaas/stack-auth/ui'

export async function signInAction(input: SignInInput): Promise<AuthActionResult> {
  try {
    await auth.api.signInEmail({ body: input, headers: await headers() })
    return { success: true }
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Sign in failed' }
  }
}
// ...and signUpAction / requestPasswordResetAction / resetPasswordAction — see
// examples/starter-auth/lib/actions/auth.ts for the full set.
```

### 6. Add Sign In Page

```typescript
// app/sign-in/page.tsx
import { SignInForm } from '@opensaas/stack-auth/ui'
import { signInAction } from '@/lib/actions/auth'

export default function SignInPage() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <SignInForm signInAction={signInAction} redirectTo="/admin" />
    </div>
  )
}
```

### 7. Use Session in Access Control

Sessions are now automatically available in your access control functions:

```typescript
// opensaas.config.ts
import { config, list } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'
import { authPlugin } from '@opensaas/stack-auth'

export default config({
  db: { provider: 'postgresql' },
  lists: {
    Post: list({
      fields: { title: text(), content: text() },
      access: {
        operation: {
          create: ({ session }) => !!session,
          update: ({ session, item }) => {
            if (!session) return false
            return { authorId: { equals: session.userId } }
          },
        },
      },
    }),
  },
  plugins: [
    authPlugin({
      emailAndPassword: { enabled: true },
      // Session will contain: { userId, email, name }
      sessionFields: ['userId', 'email', 'name'],
    }),
  ],
})
```

## Configuration

### Auth Config Options

```typescript
authPlugin({
  // Email/password authentication
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    requireConfirmation: true, // UI-only — pass to <SignUpForm>/<ResetPasswordForm> directly
    // Passed straight through to better-auth's own `emailAndPassword.sendResetPassword`
    sendResetPassword: async ({ user, url }) => {
      await yourEmailService.send({
        to: user.email,
        subject: 'Reset your password',
        html: `<a href="${url}">Reset your password</a>`,
      })
    },
  },

  // Email verification
  emailVerification: {
    enabled: true,
    sendOnSignUp: true,
    tokenExpiration: 86400, // 24 hours in seconds
    // Passed straight through to better-auth's own `emailVerification.sendVerificationEmail`
    sendVerificationEmail: async ({ user, url }) => {
      await yourEmailService.send({
        to: user.email,
        subject: 'Verify your email',
        html: `<a href="${url}">Verify your email</a>`,
      })
    },
  },

  // Password reset
  passwordReset: {
    enabled: true,
    tokenExpiration: 3600, // 1 hour in seconds
  },

  // OAuth providers
  socialProviders: {
    github: {
      clientId: process.env.GITHUB_CLIENT_ID!,
      clientSecret: process.env.GITHUB_CLIENT_SECRET!,
    },
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    },
  },

  // Session configuration
  session: {
    expiresIn: 604800, // 7 days in seconds
    updateAge: 86400, // seconds between session refreshes; set `false` to disable
  },

  // Fields to include in session object
  sessionFields: ['userId', 'email', 'name', 'role'],

  // Extend User list with custom fields
  extendUserList: {
    fields: {
      role: text({
        defaultValue: 'user',
        access: {
          create: ({ session }) => session?.role === 'admin',
          update: ({ session }) => session?.role === 'admin',
        },
      }),
      company: text(),
    },
  },
})
```

**Any field an access rule reads needs its own write rule.** The rule that lets
people update their own row covers every column in it, so without
`access: { create, update }` on `role`, a signed-in user can make themselves an
admin. The same goes for a `plan`, `organisationId` or `isVerified` field.
Sign-up still sets the default: better-auth writes past these rules.

`fieldAccess` (see "Field-level access on Auth lists" below) only reaches
fields better-auth itself derives — a plain `extendUserList.fields.role` like
the one above is app-authored, so protect it with the field builder's own
`access` option, as shown.
`fieldAccess` becomes the right tool once `role` is a field the `admin()`
plugin derives, rather than one your own config adds.

### Email is lowercased on write, not in a `where`

The `email` field on the User list lowercases on every write through `context.db`
(a field `resolveInput` hook). A `where` on the secured surface is not
normalised — the Where vocabulary matches exactly — so look up with the
lowercased email:

```typescript
await context.db.User.create({ data: { email: 'MiXed@X.com' } }) // stored 'mixed@x.com'

await context.db.User.where({ email: { equals: 'MiXed@X.com' } }).first() // null
await context.db.User.where({ email: { equals: 'mixed@x.com' } }).first() // the row
```

Lowercase the typed email (`email.toLowerCase()`) before a "find, else create"
lookup, or the miss is followed by a unique-index violation. better-auth's own
sign-in and sign-up flows already lowercase before they look up.

## Adopting an Existing better-auth Installation

Migrating a project that **already runs better-auth**? The plugin can adopt your
live tables rather than recreating them, so there's no destructive auth
migration. Use the `adoptBetterAuthTables()` recipe to preset the model/schema
knobs that match a standard separate-schema better-auth install:

```typescript
import { authPlugin, adoptBetterAuthTables } from '@opensaas/stack-auth'

authPlugin({
  // Defaults: AuthUser/AuthSession/AuthAccount/AuthVerification in the `auth`
  // Postgres schema — pinned to your live table names + schema (@@map/@@schema).
  ...adoptBetterAuthTables(),
  emailAndPassword: { enabled: true },
})

// Customise when your live tables diverge from the defaults:
adoptBetterAuthTables({
  schema: 'identity', // default: 'auth'
  modelNamePrefix: 'BA', // default: 'Auth' (→ AuthUser/AuthSession/…)
  fields: { user: { name: 'full_name' }, session: { userId: 'user_id' } },
})
```

**App `User` vs the Auth identity.** The plugin models the **Auth identity** (the
better-auth user, e.g. `AuthUser`). It does not assume that list is your app's
own domain `User` — when the keys differ, your `User` is never extended or
overwritten. **Linking your domain `User` to the Auth identity is your app's
concern** (declare a `relationship({ ref: 'AuthUser' })` on your `User`). See the
[Authentication guide](https://stack.opensaas.au/docs/how-to/authentication) for
the full migrator walkthrough and a Schema-parity (clean-diff) check.

## UI Components

Each form takes app-owned server action props (defined in `lib/actions/auth.ts`),
not an `authClient`. See ADR-0020 and `examples/starter-auth`.

### SignInForm

```typescript
import { SignInForm } from '@opensaas/stack-auth/ui'
import { signInAction, signInSocialAction } from '@/lib/actions/auth'

<SignInForm
  signInAction={signInAction}
  signInSocialAction={signInSocialAction}
  redirectTo="/dashboard"
  showSocialProviders={true}
  socialProviders={['github', 'google']}
  onSuccess={() => console.log('Signed in!')}
  onError={(error) => console.error(error)}
/>
```

### SignUpForm

```typescript
import { SignUpForm } from '@opensaas/stack-auth/ui'
import { signUpAction } from '@/lib/actions/auth'

<SignUpForm
  signUpAction={signUpAction}
  redirectTo="/dashboard"
  requirePasswordConfirmation={true}
  onSuccess={() => console.log('Account created!')}
/>
```

### ForgotPasswordForm

```typescript
import { ForgotPasswordForm } from '@opensaas/stack-auth/ui'
import { requestPasswordResetAction } from '@/lib/actions/auth'

<ForgotPasswordForm
  requestPasswordResetAction={requestPasswordResetAction}
  onSuccess={() => console.log('Reset email sent!')}
/>
```

### ResetPasswordForm

```typescript
// app/reset-password/page.tsx
import { ResetPasswordForm } from '@opensaas/stack-auth/ui'
import { resetPasswordAction } from '@/lib/actions/auth'

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>
}) {
  const { token } = await searchParams
  return <ResetPasswordForm resetPasswordAction={resetPasswordAction} token={token ?? ''} />
}
```

## Auto-Generated Lists

The following lists are automatically created when you use `authPlugin()`:

### User

```typescript
{
  id: string
  name: string
  email: string (unique)
  emailVerified: boolean
  image?: string
  sessions: Session[] (relationship)
  accounts: Account[] (relationship)
  createdAt: Date
  updatedAt: Date
  // Plus any custom fields you add via extendUserList
}
```

### Session

```typescript
{
  id: string
  token: string (unique)
  userId: string
  expiresAt: Date
  ipAddress?: string
  userAgent?: string
  user: User (relationship)
  createdAt: Date
  updatedAt: Date
}
```

### Account

```typescript
{
  id: string
  userId: string
  accountId: string
  providerId: string ('github', 'google', 'credential' for email/password)
  issuer: string
  accessToken?: string
  refreshToken?: string
  accessTokenExpiresAt?: Date
  refreshTokenExpiresAt?: Date
  scope?: string
  idToken?: string
  password?: string
  user: User (relationship)
  createdAt: Date
  updatedAt: Date
}
```

### Verification

```typescript
{
  id: string
  identifier: string (e.g., email address)
  value: string (token)
  expiresAt: Date
  createdAt: Date
  updatedAt: Date
}
```

## Field-level access on Auth lists

Operation-level access (`access.user.operation.update`, `extendUserList.access`)
decides who may write a **row**. It says nothing about which **columns** —
which is why a whole-row owner rule alone is not a safe way to let users edit
their own profile once the row has any sensitive field on it.

Two field-level denies are seeded on the derived Auth lists automatically,
independent of whatever operation-level access you grant:

1. **Credential fields ship read-denied** (`Session.token`, `Account.password`/
   `accessToken`/`refreshToken`/`idToken`, `Verification.identifier`/`value`, and more from
   plugins the stack has first-class support for) — reading the value is
   equivalent to holding it. See the
   [auth reference](https://stack.opensaas.au/docs/reference/auth) for the full list.
2. **Fields better-auth marks `input: false` ship write-denied** —
   `User.emailVerified` always, and once you register the `admin()` plugin,
   `User.role`, `User.banned`, `User.banReason`, `User.banExpires` and
   `Session.impersonatedBy`. These are exactly the fields better-auth's own
   API refuses to accept from a client, so a signed-in user's `context.db`
   write can't set them either — a whole-row owner-update rule doesn't get
   around this.

`sudo()` bypasses both, and so do better-auth's own flows (sign-up, `setRole`,
`banUser`, email verification) — they write through the Auth adapter, not
through `context.db`.

Reopen a seeded deny with `authPlugin({ fieldAccess })`, keyed by better-auth
model key then field key. An entry **replaces** exactly the operations it
names — anything it doesn't name keeps its seeded rule:

```typescript
import { admin } from 'better-auth/plugins'

authPlugin({
  betterAuthPlugins: [admin()],
  access: {
    user: {
      operation: {
        // An admin may update someone else's row too — the operation-level
        // half of letting an admin change another user's role.
        update: ({ session, item }) => session?.userId === item.id || session?.role === 'admin',
      },
    },
  },
  fieldAccess: {
    user: {
      // The field-level half: only an admin session may write `role`, even
      // though the rule above lets a non-admin update their OWN row.
      role: { update: ({ session }) => session?.role === 'admin' },
    },
  },
})
```

`fieldAccess` can never reopen a credential's `read` deny — that throws at
config time. Naming a field that doesn't exist on a model you actually derive
throws too; naming a model you haven't registered a plugin for is a silent
no-op.

## Extending the User List

Add custom fields to the User model:

```typescript
const isAdmin = ({ session }: { session: Session | null }) => session?.role === 'admin'

authPlugin({
  extendUserList: {
    fields: {
      // A field YOU add via extendUserList carries its OWN access, the same
      // way any other field does — `authPlugin({ fieldAccess })` (see "Field-
      // level access on Auth lists" below) only reaches fields better-auth
      // itself derives, never one your own config adds.
      role: select({
        options: [
          { label: 'User', value: 'user' },
          { label: 'Admin', value: 'admin' },
        ],
        defaultValue: 'user',
        access: {
          // A whole-row rule like the `update` below says who may update the
          // ROW — it does not, on its own, say which COLUMNS. Without this,
          // a signed-in user could self-promote by writing `role` through
          // that same rule (issue #1618).
          create: isAdmin,
          update: isAdmin,
        },
      }),
      company: text(),
      phoneNumber: text(),
    },
    // Optionally override access control
    access: {
      operation: {
        query: () => true,
        create: () => true,
        update: ({ session, item }) => session?.userId === item?.id || isAdmin({ session }),
        delete: ({ session }) => isAdmin({ session }),
      },
    },
  },
})
```

**A whole-row owner-update rule does not imply every column is writable.**
`role` here is a plain field, so nothing stops a self-write unless you add
one — the field's own `access` is that seam. Fields better-auth itself marks
`input: false` (`emailVerified` always; `role`/`banned`/`banReason`/
`banExpires`/`Session.impersonatedBy` once you register the `admin()` plugin)
already ship write-denied for you, independent of your own access rules — see
"Field-level access on Auth lists" below for `fieldAccess`, the equivalent
seam for a field better-auth itself derives.

## Session Fields

Control which user fields are included in the session object:

```typescript
authPlugin({
  sessionFields: ['userId', 'email', 'name', 'role'],
})

// Now in access control:
access: {
  operation: {
    create: ({ session }) => {
      console.log(session) // { userId, email, name, role }
      return session?.role === 'admin'
    }
  }
}
```

## Client-Side Hooks

The auth forms no longer need a browser client (they use server actions). To read the
session on the client, create a client yourself with `createClient` and use its hooks:

```typescript
// lib/auth-client.ts
'use client'

import { createClient } from '@opensaas/stack-auth/client'

export const authClient = createClient({
  baseURL: process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
})
```

```typescript
'use client'

import { authClient } from '@/lib/auth-client'

function MyComponent() {
  const { data: session, isPending } = authClient.useSession()

  if (isPending) return <div>Loading...</div>

  if (!session) return <div>Not signed in</div>

  return <div>Welcome, {session.user.name}!</div>
}
```

## Server-Side Session

Access the session in server components or actions:

```typescript
import { getContext } from '@/.opensaas/context'

async function myServerAction() {
  const context = await getContext()

  if (!context.session) {
    throw new Error('Not authenticated')
  }

  console.log(context.session)

  const posts = await context.db.Post.all()
}
```

`context.session` carries exactly the fields named in `sessionFields` — here
`{ userId, email, name }`. Reads through `context.db` are access-controlled, so
`all()` answers `[]` rather than throwing when the session may not read the list.

## Environment Variables

```bash
# .env
DATABASE_URL=postgresql://user:password@localhost:5432/my_app

# OAuth providers (optional)
GITHUB_CLIENT_ID=your_github_client_id
GITHUB_CLIENT_SECRET=your_github_client_secret
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret

# Better-auth
BETTER_AUTH_SECRET=your_secret_key  # Generate with: openssl rand -base64 32
BETTER_AUTH_URL=http://localhost:3000
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

## Examples

See `examples/auth-demo` for a complete working example.

## How It Works

1. **authPlugin()** merges auth lists (User, Session, Account, Verification) with your config
2. **Generator** creates Prisma schema with all auth tables
3. **Session Provider** uses better-auth to get current session
4. **Context** includes session automatically in all access control functions
5. **UI Components** provide ready-to-use auth forms

## License

MIT
