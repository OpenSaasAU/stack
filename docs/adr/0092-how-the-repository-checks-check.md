# How the repository checks check

Status: accepted

These were comments in `scripts/` and `eslint.config.js` until ADR-0088.

## Documentation TypeScript blocks

`check-doc-typescript-blocks.mjs` compiles every TypeScript block in the docs against the built packages.

- Each block is wrapped with `export {}` so it compiles as a module: top-level `await` is legal, and a block's own `const context` shadows the prelude's global.
- `scripts/doc-blocks/prelude.d.ts` is a global script with no top-level import, because an import would turn its `declare module '@/.opensaas/context'` into an augmentation.
- The prelude's `context.db` hand-writes a mirror of `ListQuery`/`ListOps` from `packages/core/src/types/secured-list.ts`, because the real `SecuredList` is instantiated from a generated contract the docs do not have. A change to the secured surface must update the mirror.
- Package exports a nested excerpt uses without importing live in a separate prelude (`prelude-exports.d.ts`), each bound to `typeof import(...)` of the real export.
- Preludes are copied into the scratch project as `.ts`, because `skipLibCheck`, which Prisma's generated client needs, would skip a `.d.ts` entirely.
- A redeclared shipped type is compared member by member, because mutual assignability misses an added optional member.
- A block's opt-out marker is an HTML comment on the nearest non-blank line above the fence, because CommonMark forbids a backtick in a backtick fence's info string.
- Scratch cleanup on SIGINT/SIGTERM is a signal handler that re-raises the signal. It only runs because `runBlocks` yields to the event loop between blocks.

`check-doc-import-specifiers.mjs` resolves `@opensaas/*` imports from source without compiling, so it needs no build and runs over every doc root. The two checkers overlap on purpose: one is fast and broad, the other is slow and exact.

## Other checks

- `scripts/lib/dist-freshness.mjs` hashes `src/` content instead of comparing mtimes, because git rewrites mtimes on byte-identical files and tsc's incremental build then never refreshes `dist/`.
- `check-prisma-error-codes.mjs` skips `pnpm-lock.yaml` and embedding files, whose hashes and floats match `P####` by accident.
- ESLint ignores `specs/**/spikes/**`, because spikes deliberately reach pre-release `@internal` APIs, and the self-test fixture directories, because they must contain the shapes the checks reject.
- Base `no-redeclare` is off in favour of `@typescript-eslint/no-redeclare`, because the base rule flags overload signatures.

## Checked by

From [rule-coverage.md](rule-coverage.md).

- Every TypeScript block in the docs compiles against the built packages: `scripts/check-doc-typescript-blocks.mjs`
- Every `@opensaas/*` import in the docs resolves from source: `scripts/check-doc-import-specifiers.mjs`
- No `P####` Prisma error-code literal appears outside the allowed files: `scripts/check-prisma-error-codes.mjs`
