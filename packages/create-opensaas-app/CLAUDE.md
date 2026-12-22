# create-opensaas-app

`npm create opensaas-app`: copies a working example, fills in its name and environment, then installs and generates.

## Where to look

| Task touches                                   | Read                                                                           |
| ---------------------------------------------- | ------------------------------------------------------------------------------ |
| Flags and prompts                              | `packages/create-opensaas-app/README.md`                                       |
| What a new user is told                        | `docs/content/how-to/installation.md`, `docs/content/tutorials/quick-start.md` |
| Constraints on the examples                    | ADR-0093                                                                       |
| The Dev database a new app starts with         | ADR-0063                                                                       |
| Why the contract and migrations are not copied | ADR-0067                                                                       |

## Map of `src/`

- `index.ts`: a thin command over the pure functions in `lib/`, which hold the behaviour and the tests.
- `copy-templates.ts`: runs in the build. `examples/starter` becomes `templates/basic`, and `examples/starter-auth` becomes `templates/with-auth`.

## Rules

- **Never edit `templates/`.** Change the example, check it works, then `pnpm build` here.
- **An example is the product.** What you write in the two starters is what a new user reads first, so keep them runnable, documented and free of repo-only paths.
- **The scaffold must run with no setup.** `.env` is written ready to use and sets no `DATABASE_URL`, because that would switch the Dev database off. Never add a step that needs a database before `pnpm dev`.
- **`AGENTS.md` holds the starter's rules** and `CLAUDE.md` imports it, so every coding agent reads the same file. A new AI file goes in `aiBundlePaths`, or `--no-ai` leaves it behind.
- **`--db` is refused, not ignored.** Ignoring it would scaffold a project named `postgres` from `--db postgres my-app`.
- **A failed step prints its own retry command** and stops.
- **All of `--with-auth`/`--no-auth`, `--with-ai`/`--no-ai` and `--no-install` together ask nothing**, which CI needs.
- Project names match `/^[a-z0-9-]+$/`.
- Every `packages/*` pull request also needs a changeset for this package, because a scaffold pins the stack's version.

## Tests

- `tests/scaffold-first-run-guard.test.ts` scaffolds a real app and runs it. CI gives it a job of its own.
