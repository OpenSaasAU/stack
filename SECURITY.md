# Security Policy

## Reporting a vulnerability

Please don't open a public issue. Report it privately through [GitHub's advisory form](https://github.com/OpenSaasAU/stack/security/advisories/new), with:

- what the vulnerability is and what someone could do with it
- the steps to reproduce it, and the package versions you used
- a suggested fix, if you have one

We aim to reply within 48 hours. If you're not sure whether something is expected behaviour, report it anyway.

## Supported versions

Security fixes go into the latest minor release of each package. The stack is pre-1.0, so older minor versions don't receive them.

## What the stack enforces

- **Access control runs on every `context.db` operation.** A denied operation returns `null`, `[]` or `0`, so a caller can't tell a hidden row from a missing one. Your access functions decide who may do what; a permissive rule is a decision the stack can't second-guess. See [access control](https://stack.opensaas.au/docs/concepts/access-control).
- **`context.unsafe` and `context.sudo()` bypass access control.** Search for both when you review an app, and never build either from a request without your own check.
- **A field an access rule reads needs its own write rule.** If a rule tests `role` and people may update their own row, `role` needs an `update` rule or they can promote themselves.
- **The session comes from the server.** Every `'use server'` export is a public endpoint, so never pass a user id from its arguments to `getContext`. Read the session inside the action.
- **Uploads are validated on the server.** `image()` and `file()` check size, type and extension against the limits you set, `image()` also checks that the content is an image, and types that can run script, such as SVG and HTML, are refused unless you allow them. The stack does not scan for malware. Anything a local provider writes under `public/` can be read by anyone.
- **Passwords are hashed.** `password()` fields use bcrypt, and better-auth hashes account passwords itself.
- **Procedures check the origin.** The HTTP host refuses a cookie request from an origin that isn't in `allowedOrigins`. A route handler you write yourself needs its own check.

## What is yours to add

- **Rate limiting beyond sign-in.** With `@opensaas/stack-auth`, better-auth limits its own endpoints in production, in memory by default. On serverless or several instances, use a shared store: `authPlugin({ rateLimit: { enabled: true, storage: 'database' } })`. The stack does not limit the admin, procedures or MCP requests.
- **Audit logging.** Denied operations aren't logged. Record writes in an `afterOperation` or `afterTransaction` hook.
- **Response headers**, such as a Content Security Policy, in your Next.js config.
- **Database access.** Use TLS in production and a role with only the privileges the app needs.

## Raw SQL

Raw SQL runs through `context.unsafe` and skips access control, field visibility and hooks. Prefer the typed builder, which binds values as parameters:

```typescript
const { sql } = context.unsafe
const plan = sql.public.Post.select('id', 'title')
  .where((post, fns) => fns.eq(post.authorId, session.userId))
  .build()
const posts = await context.unsafe.query(plan)
```

Never join user input into a SQL string.

## Before you deploy

- [ ] Every list has the access rules you intend, and sensitive fields have their own
- [ ] `BETTER_AUTH_SECRET` is a fresh random value, and `BETTER_AUTH_URL` is the app's public origin
- [ ] No `.env` file is committed
- [ ] Rate limits use a shared store if you run more than one instance
- [ ] `pnpm audit` is clean, or its findings are understood

Subscribe to this repository's releases to hear about security fixes.
