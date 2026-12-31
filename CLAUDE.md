# OpenSaaS Stack

A Next.js App Router stack for admin-heavy applications: a config-first schema, an access control engine under every database operation, and a generated admin UI. PostgreSQL only, through Prisma 8's contract-driven ORM. The people building on it are mostly AI agents, so the safe path must be the easy one.

`AGENTS.md` is a symlink to this file. Keep this file to rules an agent needs on most tasks. Detail goes in the documents under [Where to look](#where-to-look), and each fact lives in one place. The same holds for each package's guide, and `pnpm check:agent-guides` fails when one outgrows its budget.

## Where to look

Read the row that matches your task before you design or edit.

| Task touches                                                             | Read                                                                                         |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Any file in `packages/<name>/`                                           | `packages/<name>/CLAUDE.md`, where it exists                                                 |
| What a term means                                                        | `CONTEXT.md`. Use its words in names, issues and tests                                       |
| How the parts fit together, or a cost that looks like a bug              | `specs/prisma-8/architecture-spec.md`; section 14 lists the costs taken knowingly            |
| A rule you are about to change                                           | `docs/adr/rule-coverage.md` for the rule and the check on it, then its ADR                   |
| Access rules, field visibility, the Actor, uniqueness leaks              | `docs/content/concepts/access-control.md`; inside core, `docs/topics/access-rules.md`        |
| `context.db` reads and writes, transactions, row locks, `sudo`, `unsafe` | `docs/content/reference/context-api.md`                                                      |
| Hooks: arguments, order, transaction boundaries, `needs`                 | `docs/content/concepts/hooks.md`; inside core, `docs/topics/hooks-and-computed-fields.md`    |
| Config keys, `db.indexes`, plugins, MCP config                           | `docs/content/reference/config-api.md`                                                       |
| What `opensaas generate` writes, or why it refuses a config              | `docs/content/concepts/generators.md`; to change it, `docs/topics/what-generate-writes.md`   |
| Field types, relationships, virtual fields                               | `docs/content/concepts/field-types.md`, `docs/content/reference/fields-api.md`               |
| A new field type, or registering an admin field component                | `docs/content/how-to/custom-fields.md`; `packages/tiptap/` is the worked third-party package |
| Writing a plugin                                                         | `docs/content/how-to/write-a-plugin.md`                                                      |
| Server actions, HTTP endpoints, procedures                               | `docs/content/how-to/procedures.md`; `examples/starter-auth` is the worked example           |
| Testing a business rule for every kind of person                         | `docs/content/how-to/scenarios.md`                                                           |
| MCP tools and OAuth                                                      | `docs/content/how-to/mcp.md`; inside core, `docs/topics/mcp-and-procedures.md`               |
| How `context.db` and `context.unsafe` work inside core                   | `docs/topics/reading-and-writing-data.md`                                                    |
| How the admin behaves: filters, tables, saving, customising              | `docs/topics/admin-screens.md`                                                               |
| Admin UI components, composing or replacing them                         | `docs/content/how-to/composability.md`, `packages/ui/CLAUDE.md`                              |
| Migrations and deploying                                                 | `docs/content/how-to/deploy.md`                                                              |
| `opensaas dev`, the Dev database, the test harness                       | `docs/topics/dev-database-and-dev-loop.md`                                                   |
| GitHub issues, triage labels, using ADRs                                 | `docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md`, `docs/agents/domain.md`      |
| Turborepo config                                                         | `node_modules/turbo/docs/`, which matches the installed version                              |

Specs and design documents are saved in `specs/`.

## Commands

```bash
pnpm install
pnpm build                    # every package and the docs site
pnpm test                     # inside a package
pnpm lint && pnpm manypkg fix && pnpm format   # before every commit
```

In an example, `pnpm dev` is the whole loop: it starts the Dev database, generates, reconciles the schema and runs the app.

- While `pnpm dev` runs, it owns generation. Save the config to regenerate; `pnpm generate` is refused.
- `pnpm db:update --plan <id>` applies a destructive change the running loop staged; add the printed `--rename` for a renamed field. It needs the loop running, and until you apply or undo the change the app answers with an error naming the commands.
- `pnpm dev -- tsx some-script.ts` runs a script against the loop's database.
- Setting `DATABASE_URL` uses that Postgres instead of the Dev database. Deleting `.opensaas/dev-db/` resets the Dev database.
- Dev reconciles, production migrates: `opensaas db plan` writes the migration package, and production applies the committed `migrations/`.

**Rebuild before testing across packages.** Suites in every package but `core` load other workspace packages, and the CLI itself, from `dist/`. Run `pnpm build` after editing a dependency's `src/`; `assertDistFresh` fails the run and names the stale file if you forget.

**Commit generated files.** After a config change, regenerate and commit `prisma/contract.*` and `migrations/`. CI regenerates and fails on a diff.

## Data access

Two surfaces reach the database, and a query through neither is refused.

- **`context.db`** applies access control, field visibility and hooks. Application code belongs here.
- **`context.unsafe`** bypasses all of that. Use it for SQL the secured surface cannot express, or a read that must stream, and say why in the pull request.

Rules on `context.db`:

- **List names are PascalCase everywhere**: `context.db.BlogPost`. Admin URLs are kebab-case, through `getUrlKey` and `getListKeyFromUrl`.
- **Reads compose, then a terminal runs them**: `context.db.Post.where({ published: { equals: true } }).all()`. Terminals are `all()`, `first()`, `aggregate()` and `nearest()`.
- **Writes sit on the list**: `create({ data })`, `update({ where: { id }, data })`, `delete({ where: { id } })`. `data` takes the row's own columns, plus `connect` on the field that owns the foreign key; `null` clears that edge. A write takes no `select` or `include`, so read the row back.
- **Denial is silent.** A denied operation returns `null`, `[]` or `0`. Check every `first()`, `create`, `update` and `delete` result for `null`.
- **Every included to-one can be `null`**, whatever the column says, because access may scope it away.
- **A list whose rows belong to a user** says `ownedBy: 'author'`. Write `access` only for the slots that differ, and widen with `ownRows('author')`.
- **Several writes that must succeed together** go in `context.transaction`. Guard a concurrent invariant with `.forUpdate()` on the parent row, taken first, then read everything you compare in separate statements after the lock. With no row to lock, every writer passes `isolationLevel: 'Serializable'` and retries.
- **`id` and automatic `createdAt`/`updatedAt` are system fields**: always readable, never writable. Timestamps are off unless `db.timestamps` is set. The id's type varies by list (`db.idField`), so read it from the contract.

### Sessions

- **Take identity from the server.** A `'use server'` export is a public endpoint, so resolve the session inside it and accept no user id argument. `createServerCaller` from `@opensaas/stack-core/procedures` does this for you.
- **Pass the session's own fields**: `getContext({ userId })`, or `getContext()` when there is no session. `getContext({ session })` looks signed in even when `session` is `null`.
- **An absent actor is not human.** Write `session?.actor?.kind === 'human'`. Only a host sets `session.actor`.
- **Put a rule that must always hold in list access or a `validate` hook.** The Admin UI and MCP write tools bypass a rule written only in a procedure.

### Hooks

Write order: list `resolveInput`, field `resolveInput`, list `validate`, field `validate`, built-in validation, field access on the caller's input, relationship resolution, field `beforeOperation`, list `beforeOperation`, the database operation, list `afterOperation`, field `afterOperation`. Read order: the query, field access, field `resolveOutput`.

- Field access checks what the caller sent. Values a hook adds are trusted.
- A `resolveOutput` hook sees only what its field's `needs` declares, plus system fields. `needs` outranks a read denial, so `needs: ['passwordHash']` can leak it. Generate refuses that unless the field has a `read` rule.
- A plugin writing its own column uses `writePluginOwnedField`, because `sudo()` reruns the list's hooks over a partial payload.

### Relationships

- `ref: 'User.posts'` is bidirectional and `ref: 'Category'` is list-only. A list-only `ref` adds a back-relation, `from_<List>_<field>`, on the target: `include` accepts it and `where` refuses it.
- `many: true` on both sides is refused. Declare a junction list with a unique index over the pair.
- `db.indexes` names OpenSaaS fields, not database columns.

## Code rules

- **Field types are self-contained.** Generators, validators and UI call methods on the field config (`getZodSchema`, `getContractField`, `outputType`). Add behaviour there, never a switch on field type in core or UI.
- **Strong types only.** No `any` and no type casts. `unknown` stays inside a package and never reaches a public type.
- **ESM.** Package sources import with `.js` extensions; the generated bundle uses `.ts`. Use `import type` for types.
- **Client modules import client-safe subpaths only**: `@opensaas/stack-ui/{fields,cells,primitives}`, `@opensaas/stack-core/client-safe`, `@opensaas/stack-core/procedures/client`. A package root pulls in server code.
- **Register a field component from a client component that the page renders.** A side-effect import in a server `page.tsx` registers nothing.
- **Props crossing into a `'use client'` component** are serialisable and the minimum it needs.
- **The config is loaded by tooling that must not connect**, so `db.client.pg` is a factory, not a pool.
- **Test against a real context**: `createTestContext(config, session)` from `@opensaas/stack-core/testing`. A test that needs lock contention or real concurrency needs Postgres, so it skips when `DATABASE_URL` is unset; CI sets it.

## Comments

Comments are a lint error (`local/no-comments`): agents copy the comments they see, excuses included, and no test notices when one goes stale. Say it with names, types and test names. Tool directives are allowed, and so is TSDoc on exported config options, field builders and plugin surfaces in `packages/*/src`, because the consumer's editor shows it.

- Keep a TSDoc block only if it says something the line does not, and would not silently become false when the line changes.
- A constraint or decision that would cause a real bug if undone becomes a rule in `docs/adr/rule-coverage.md`, with a check where one is possible; `/delete-comment` says how. A workaround waiting on a fix goes in an issue. A warning about a tempting wrong edit becomes a test that fails on it.
- There are no suppressions. To clear existing comments, use `/delete-comment`.

## Shipping a change

- **Changed anything under `packages/*`?** Add a changeset with the `pr-changeset` skill; the changeset CLI does not work here. Patch for fixes, minor for features, major only when the user asks.
- **Changed anything under `claude-plugins/*` or `.claude-plugin/`?** Bump the version with the `plugin-version` skill.
- **Changed behaviour an ADR or `docs/content` describes?** Update it in the same pull request.
- **Adding a dependency?** Match the version already used elsewhere in the repo.
- **Adding an example?** Scaffold it with `packages/create-opensaas-app` and name it `opensaas-<example-name>-example`.
- **This repository is public.** Keep names, layouts and data from private applications out of it.
