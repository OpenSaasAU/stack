# Tests and repository checks

Read this before you change `.github/workflows`, `e2e/`, `scripts/`, `eslint.config.js`, a `vitest.config.ts`, or a test in `examples/` or `docs/`. How to run each suite is in `CONTRIBUTING.md` and `e2e/README.md`. How engine tests reach a database is in [dev-database-and-dev-loop.md](dev-database-and-dev-loop.md). The rules and what checks each one are in [rule-coverage.md](../adr/rule-coverage.md), under this page's path.

## What gates a pull request

- Coverage is gated in core's `src/access`, `src/context` and `src/validation` only, file by file. A limit everywhere would fail packages that have nothing to do with the change, and an average would hide one untested file.
- Raise a threshold when coverage rises. Lower one only with a reason in the pull request.
- Every example that has a build is built on each pull request, and its suite is run. `blog` and `mcp-demo` have their own job, so another example's failure cannot skip them.
- The published `npm create opensaas-app` runs nightly, not on pull requests. It tests the registry and the last release, not the change.
- A package that compiles its tests into `dist` excludes `**/dist/**` from Vitest. Tests run after a build, so each one would run twice, and the copy may be stale.
- A test that needs a real Postgres skips itself by name when `DATABASE_URL` is unset. The unit test jobs set it, and Turborepo passes it on only if `turbo.json` lists it under the task's `env`. Without that entry the core tests once ran on PGlite beside an unused Postgres, and stayed green.

## The end-to-end suite

- Playwright starts every server before `globalSetup`. So check a variable an app needs in `playwright.config.ts`, and let each server's own `opensaas dev` prepare its database.
- Global setup only adds missing variables to the starter's `.env`, which may hold a contributor's real secrets. It never writes `DATABASE_URL`, because the run would then change that database.
- Every spec, retry and worker of an example shares one database, which is not reset between them. Give each attempt its own slug or email, and look for your own row, not for a count or a position.
- CI splits the specs of each database between two runners, by file. So a spec may not depend on rows another file made. The `e2e (…)` checks that the branch rules require pass only when every part does.
- The user list shows 50 rows and the suite signs up more. Open a user by the id from `/api/auth/get-session`.
- After a click that saves, wait for the server action's response with `submitAndAwaitServerAction`. `networkidle` can settle before the request starts.
- Wait for a dialog to be hidden before you count by role. An open one hides the page from role queries, so a count of zero passes for the wrong reason.
- Find the bulk action report by `data-slot="selection-status"`. The Delete button's spinner has `role="status"` too.
- `json-demo` runs under `next dev`, because the dev bundler fails on server code in a client file that a production build lets through. `tiptap-demo` runs the production build.

## Documentation checks

- Every TypeScript block in the listed docs compiles against the built packages, and a faster check resolves `@opensaas/*` imports in all of them. The overlap is on purpose.
- The blocks' `context.db` is a hand-written copy of the list surface in `scripts/doc-blocks/prelude.d.ts`, because the real type needs a generated contract. When you add a method to a list, add it there too.
- Keep `prelude.d.ts` free of top-level imports. One turns its `declare module` into an addition to a module that does not exist.
- The preludes are copied as `.ts` before compiling. `skipLibCheck` is on, and would skip a `.d.ts`.
- A block that shows a shipped type is compared member by member. Two types can be assignable both ways and still differ by an optional member.

## Other checks

- A build is stale when a hash of `src/` differs, not when a file is newer. Git changes file times on files it did not change.
- Prove that a check can fail. Give each `scripts/check-*.mjs` a test, or a `--self-test` that CI runs, showing it pass on correct input and fail on the mistake it is for.
- ESLint skips `specs/**/spikes/**`, which reach unreleased APIs on purpose, and the self-test fixtures, which hold what the checks must reject.
- The base `no-redeclare` rule is off and the TypeScript one is on. The base rule rejects overload signatures.
- No `P####` Prisma error code appears outside the allow-list. Prisma 8 does not use them.

## Releasing

- Version a release with `pnpm version-packages`, as the release workflow does, not with `changeset version`. It also records the release's rules in `packages/cli/rules/history.json`, which the CLI ships and `opensaas rules changes` reads.
- The history holds released rules only. An unreleased rule there would reach an app as part of a version that does not have it.

## Agent guides

- A guide has a budget in bytes: 13,000 for the root, 6,000 for a package, 9,000 for a starter. An agent reads it whole on every task, so detail goes in `docs/`. Raise a budget only when nothing can be cut or moved.
- Here `CLAUDE.md` is the source and `AGENTS.md` a symlink to it. In a starter it is the other way round, with `CLAUDE.md` holding only `@AGENTS.md`: npm drops symlinks, and Next.js writes into `AGENTS.md`.
- Every path and record a guide names must exist.
- A package is published without its guide, which is about changing the package.

## Examples and the docs site

- Return only what the page needs from a server action. `file-upload-demo`'s `createPost` returns the id alone, because stored file details would reach the browser.
- In `mcp-demo`, keep `jwt()` beside `mcp()`, which issues its tokens through it, and keep `resource` on the path in `mcp.basePath`. Tokens are issued for that address.
- An example's tests get 60 seconds each, because every file starts its own Dev database.
- The docs search route loads with no `OPENAI_API_KEY` and answers with no results. `next build` imports the route, so building the provider at the top would fail the build.
- Each docs page does one job: tutorial, how-to, concept or reference. A package's setup goes in a how-to, not on its reference page.
- When a page moves, add its old address to `docs/lib/redirects.mjs`, and never remove one. Links to it are already published.

## Replaces

The full text of each record is in Git history:

- [ADR-0002](https://github.com/OpenSaasAU/stack/blob/632e2c5036977e1830e40054801813d086ee78db/docs/adr/0002-testing-and-ci-strategy.md): what gates a pull request
- [ADR-0091](https://github.com/OpenSaasAU/stack/blob/632e2c5036977e1830e40054801813d086ee78db/docs/adr/0091-the-e2e-harness-shares-one-database-per-example.md): the end-to-end suite
- [ADR-0092](https://github.com/OpenSaasAU/stack/blob/632e2c5036977e1830e40054801813d086ee78db/docs/adr/0092-how-the-repository-checks-check.md): repository checks and agent guides
- [ADR-0093](https://github.com/OpenSaasAU/stack/blob/632e2c5036977e1830e40054801813d086ee78db/docs/adr/0093-example-and-docs-site-constraints.md): examples and the docs site
- [ADR-0019](https://github.com/OpenSaasAU/stack/blob/a437825691e8c29ebab0431b87f4d901574c43c8/docs/adr/0019-docs-are-diataxis-quadrants-with-permanent-redirects.md): how the docs site is organised
