# @opensaas/stack-cli

The `opensaas` command: generation, the dev loop, migrations from other stacks, the module graph and the MCP server a coding agent uses.

## Where to look

| Task touches                            | Read                                                                                        |
| --------------------------------------- | ------------------------------------------------------------------------------------------- |
| Command options and output              | `packages/cli/README.md`                                                                    |
| What `generate` writes, or refuses      | `docs/topics/what-generate-writes.md`; for its access checks, `docs/topics/access-rules.md` |
| The dev loop, held changes, `db update` | `docs/content/how-to/migrate.md`; `docs/topics/dev-database-and-dev-loop.md`                |
| Production migrations                   | `docs/content/how-to/deploy.md`                                                             |
| `opensaas graph`, `rules`, `scenarios`  | `packages/cli/README.md`; `patterns/`                                                       |
| `opensaas migrate`                      | `docs/content/how-to/migrate-from-keystone.md`; `claude-plugins/opensaas-migration/`        |

## Map of `src/`

- `commands/`: one file per command. `dev/`: the loop's parts.
- `generator/`: one renderer per generated file, and `contract-emit.ts`, which shells to Prisma.
- `graph/`: index, run, diff, access, publish and rules. `scenarios/`: tables, results and the check. `rules/`: the history each release ships, and the version markers. `migration/`: introspectors and the config writer.
- `mcp/`: the coding agent's server. An application's own MCP endpoint lives in core and auth.

## Rules

### Generation

- **Core derives, this package renders.** A new column or refusal belongs in core or on the field. No renderer switches on field type.
- **No schema language, anywhere.** `prisma/contract.ts` is literal TypeScript that imports nothing from the config.
- **Refuse before writing.** Validation runs first and names the list, the entry and the fix. `validate-config` runs the same checks and writes nothing.
- **`prisma.config.ts` never imports the app config**, or every Prisma command would run the app's plugins.
- **Loading the config opens no connection.** Its default export may be a promise, so await it.
- **`.opensaas/` is erasable TypeScript**: relative imports end in `.ts`, no path aliases, no enums. Plain Node must load it.
- **`contract.d.js` is spelled that way on purpose.** `./contract.d.ts` would resolve to the module beside it.
- **`rules/history.json` is written only by `pnpm version-packages`**, when a release is versioned. Never edit it or add unreleased rules. `src/rules/history.ts` has no runtime import, because that script runs it with plain Node.
- `opensaas graph`, `rules` and `scenarios` load before the rest of the CLI, so they run with no config and no database. `graph access` alone loads the config, inside its command.
- **`graph access` never guesses.** It asks one rule at a time, under two fixed clocks in UTC, with connections refused. Whatever a rule reads beyond the session makes the answer `needs data`. A route from `withRoutes` is published as `declared` and never decides access.
- **`scenarios check` succeeds only on a store's answer for every table it sent.** Anything else is pending, so a store that is down never lets a change through.
- **A graph edge with `typeOnly: true` is an erased import.** A pattern's `edges` and `edgesFrom()` are runtime only; `allEdges` and `allEdgesFrom()` add type-only ones. `graph publish` sends them, but rule scope and hub counts leave them out.

### The dev loop

- **The loop owns the database, the staged output and the app process.** `db update` asks a running loop and opens no connection.
- **Nothing is promoted until its plan applies.** A destructive plan waits for `db update --plan <id>`, and every request plans afresh: the id is consent only if it still matches. A change to a config file during the request applies nothing.
- **Promotion is one file at a time, `prisma.config.ts` last.** Wait for the loop's own message, not for the app to answer.
- **No `DATABASE_URL` is passed to the app.** Both sides use the same lookup.
- Restart the app after a destructive promotion, because a cached client survives hot reload.

### Recipes

- A recipe is `recipes/<id>.md` with `title`, `description`, `starter` and optional `packages` in its front matter.
- A `diff` fence with a `title` is a patch against `examples/starter-auth`; any other fence with a `title` is a new file.
- Each needs `scripts/recipes/<id>.check.ts`, which uses the result as several people. Run `pnpm check:recipes <id>`.
- After changing the starter, regenerate any recipe diff that no longer applies.

### Adding things

- An MCP tool goes in the `TOOLS` array of `src/mcp/server/index.ts`, with its work in `stack-mcp-server.ts`.
- A migration source needs an introspector, `detectProjectType()` and a branch in `migrate.ts`.
- An exported pattern type is checked by `tsconfig.patterns.json`, so a dropped export fails `pnpm typecheck`.
