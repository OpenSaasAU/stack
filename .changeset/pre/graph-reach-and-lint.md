---
'@opensaas/stack-cli': minor
---

`opensaas graph index` now indexes dot directories, so a route under `app/.well-known/` is in the graph. It still skips `.git`, tool caches (`.next`, `.turbo`, `.vercel`, `.cache` and the like), `.opensaas` and any nested checkout. Every edge now carries `subpath`, the part of its specifier after the package name, so `import { start } from 'workflow/api'` records `package: 'workflow'` and `subpath: 'api'`; a pattern can tell `workflow/api` from `workflow` without parsing the specifier. A graph file written before reads back with `subpath: null`.

`opensaas graph publish --rules` counts a file as covered by an `{ eslint }` check only when ESLint lints that file at all: ESLint's default `**/*.js`, `**/*.mjs` or `**/*.cjs`, or a block's own `files` (a pattern such as `src/**` alone does not count), outside the global ignores. A config block with no `files` no longer claims files such as a `.mts` script that no `files` pattern lints.

An `{ eslint }` check in the rules file can now be an allow-list: `{ "eslint": "local/only-x", "appliesTo": "exempted", "exceptFiles": ["**/*.test.ts"] }` applies the rule to the linted files the config exempts from that id (an enabling block's own `ignores`, or a later block setting it to `off`), less the `exceptFiles` globs, rather than to every file the id checks. Its `checkedBy` reads `eslint:local/only-x exempted`.
