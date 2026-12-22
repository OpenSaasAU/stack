# Building this app with a coding agent

This project is built on **OpenSaaS Stack** with **authentication** (`@opensaas/stack-auth` / Better-auth) already wired in. You describe the feature you want; the agent implements it against the framework's guardrails. This file tells the agent (and you) the rules that keep changes correct and secure. `CLAUDE.md` imports it, so edit the rules here.

## The model

Your whole schema lives in **`opensaas.config.ts`** — lists, fields, access control, and hooks, plus the `authPlugin()` that adds the `User`/`Session`/`Account`/`Verification` lists. `pnpm generate` produces the Contract module (`prisma/contract.ts`), its emitted artifacts (`prisma/contract.json`, `prisma/contract.d.ts`), `prisma.config.ts`, and an access-controlled context in `.opensaas/`. The admin UI is generated from the same config; sign-in/up pages live under `app/`.

The database is Postgres, and only Postgres. `db: { provider: 'postgresql' }` is the whole database block: no connection string, no adapter, no client constructor. `pnpm dev` runs the **Dev database** for this project; set `DATABASE_URL` in `.env` to use a Postgres of your own instead.

## How to ask for a feature

Describe the outcome, not the plumbing. For example:

- _"Add a `Comment` list owned by the signed-in user; anyone can read, only the author can edit or delete."_
- _"Add a `role` field to users and let only admins delete posts."_
- _"Add GitHub OAuth sign-in."_

The agent edits `opensaas.config.ts` (and auth config where needed), runs `pnpm generate`, and updates UI/server code.

## Rules to follow

1. **Always go through the context, never the ORM directly.** Read in server components through `getServerContext()` from `@/lib/server` and `context.db.<List>`. Write through a procedure (rule 11). `lib/server.ts` is the only file that imports `getContext` from `@/.opensaas/context`, and `pnpm lint` refuses any other import of it. Better-auth's own writes go through its adapter over `context.unsafe`; application code never reaches for that surface without saying why.
2. **List keys are PascalCase everywhere.** `Post` in the config is `context.db.Post` on the context, and the auth lists are `context.db.User`, `context.db.Session`, `context.db.Account`, `context.db.Verification` — `context.db.post` does not exist and is a compile error.
3. **Reads are composed, then run.** `context.db.Post.where({ status: { equals: 'published' } }).all()` returns rows; `.first()` returns one row or `null`. `where` takes `equals`/`not`/`in`/`notIn`/`lt`/`lte`/`gt`/`gte`/`contains` per column, `AND`/`OR`/`NOT`, and `some`/`every`/`none` on a relation. Reach a relation with `.include('author')`; the included to-one is `Row | null` and must be null-checked, whether or not its column is nullable.
4. **Writes are `create`, `update`, `delete`.** `create({ data })`, `update({ where: { id }, data })`, `delete({ where: { id } })`. A relationship is written as `{ connect: { id } }` on the field that owns the foreign key (`author` on `Post`, never `posts` on `User`), and cleared by assigning `null`. There is no nested `create`/`update`/`delete`/`set`; write several rows atomically inside `context.transaction`.
5. **Use the session in access control.** Access checks receive `{ session }`; gate with it and scope rows with a filter in the `where` vocabulary. When a list's rows belong to a user, set `ownedBy: 'author'` on the list instead of writing those rules: it fills in the owner, stops anyone naming someone else, and scopes every operation you do not write a rule for. Anonymous = `session` is null.
6. **Every list needs access control** (`access.operation`: query/create/update/delete). A check returns a boolean or a filter. The auth lists ship closed; open them through `authPlugin({ access })`.
7. **Access denial is silent.** Denied operations return `null` (single) or `[]` (many) — never an error. Always null-check writes:
   ```ts
   const post = await context.db.Post.update({ where: { id }, data })
   if (!post) return { error: 'Not found or access denied' }
   ```
8. **No `any`, no type casts.** Rely on the generated types.
9. **Commit what `pnpm generate` emits, except `.opensaas/`.** `prisma.config.ts`, `prisma/contract.ts`, `prisma/contract.json`, `prisma/contract.d.ts` and `migrations/` are committed alongside the config change that produced them; `.opensaas/` is regenerated and ignored.
10. **Env**: set `BETTER_AUTH_SECRET` in `.env` (`openssl rand -base64 32`); auth URLs default to `http://localhost:3000`. Leave `DATABASE_URL` unset to run on the Dev database.
11. **Actions are procedures.** Define each one in `lib/procedures.ts` with the generated `procedure` builder: a `description`, Zod `input` and `output`, declared `failures` thrown with `fail('<CODE>')`, an `access` rule and `expose: ['web']` (add `'mcp'` only when an agent should be able to call it). Add it to the `procedures` registry (`satisfies ProcedureRegistry<Context>`). Call it from a server action in `lib/actions/` with `callProcedure(name, input)`, and do nothing else there but redirect, revalidate or set cookies; or call it from a `'use client'` component with `createProcedureClient<typeof procedures>()` from `@opensaas/stack-core/procedures/client`, importing the registry with `import type`. `'use server'` is allowed only in `lib/actions/*.ts` and the admin page, and those files never call `withSession` or `sudo`: identity comes from the request, never from an action's arguments.
12. **Check the actor positively.** A procedure meant for people checks `session?.actor?.kind === 'human'`; never test `!== 'agent'`, which admits a session with no actor.
13. **A rule written only in a procedure is not an invariant.** The Admin UI (and any MCP write tool a list enables) changes the same list without calling the procedure, so a rule that must always hold goes in the list's `access` or a `validate` hook.
14. **The lint rules are a guardrail, not a security boundary.** They keep the context factory in one module by default; same-process code can still get around them, and access control is what protects data. Do not disable them to get a session somewhere: use `getServerContext()` or a procedure.

## The loop

After changing `opensaas.config.ts`:

```bash
pnpm dev        # regenerates, reconciles the database, runs the app + admin UI
```

`pnpm dev` watches `opensaas.config.ts`, so an edit regenerates and reconciles
on its own. A change that would destroy data is not applied: the plan is
printed, and the app answers with an error until you run one of the printed
commands in a second terminal or undo the edit. If you renamed a field, use the
one with `--rename`: `pnpm db:update --plan <id>` alone drops the old field's data.

## Get more help from the plugin

For the recipes and slash commands, install the OpenSaaS Stack Claude Code plugin once:

```
/plugin marketplace add OpenSaasAU/stack
/plugin install opensaas-stack@opensaas-stack-marketplace
```

This project registers the OpenSaaS MCP server in `.mcp.json`, at the version it has installed. Run `pnpm install` first, and approve the server when Claude Code asks; the `opensaas_*` tools are then available here. Learn more: https://stack.opensaas.au/docs/how-to/claude-code

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
