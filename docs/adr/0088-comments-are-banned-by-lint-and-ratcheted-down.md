# Comments are banned by lint and ratcheted down

Status: accepted

CLAUDE.md asked for no comments, but a written rule did not hold: the codebase carried about 7,500 comments, roughly 21,000 comment-only lines in 259,000. Agents copy the shape of the code they read, so a comment excusing a cast or a workaround taught the next change to do the same. A comment is also the one part of a file no test can falsify, so it drifts from the code beside it without anyone noticing.

**Comments are a lint error. The ones that existed when the rule landed are suppressed per file and may only go down.**

## The rule

`local/no-comments` (`scripts/eslint-rules/no-comments.js`) reports every comment except:

- directives: `eslint-*`, `@ts-*`, `prettier-ignore`, triple-slash references, the shebang, and bundler magic comments. These are instructions to a tool, not prose.
- `/** */` TSDoc directly on an exported declaration (or a member of one) in `packages/*/src`, outside tests. This is the public API contract a consumer reads in their editor, which the Comments section of CLAUDE.md already exempted.

What a comment used to carry goes somewhere else:

- a decision or an outside constraint: an ADR in `docs/adr/`
- a workaround: a GitHub issue, so the fix is tracked
- an explanation the code needs: a better name or an extracted function

## The ratchet

The suppressions live in `eslint-suppressions.json`, using ESLint's bulk suppressions. A suppressed file fails lint if its comment count rises. When a comment is removed, `pnpm lint` fails on the unused suppression until `eslint --prune-suppressions` lowers the count, so the file records progress and cannot drift back up. A new file has no suppression, so it starts at zero.

The `/delete-comment` skill (`.claude/skills/delete-comment/`) is the procedure for clearing a slice: classify each comment as Tautology, Stale, Excuse or Decision Record, delete it, and move Excuses to issues and Decision Records to ADRs. The first pass cleared everything outside `packages/core`, `packages/ui`, `packages/cli` and `packages/auth`.

## Costs

- An explanation that does not fit a name and is too small for an ADR is lost. We accept that; git blame and the PR that introduced the line still hold it.
- Docs-site code samples in Markdown are not linted and may keep comments.

## Amendment: the ratchet reached zero

The follow-up pass cleared `packages/auth`, `packages/cli` and `packages/ui`, and `eslint-suppressions.json` was deleted. Every comment is now a plain lint error.

The exemption for public TSDoc also covers a declaration exported later through `export { name }`, a member of a mapped type, and a constructor parameter property. TSDoc on a type that an exported type uses but does not export is not exempt, so a type whose members consumers see on hover is exported. `no-empty` allows an empty `catch`, so a deliberate swallow needs no prose.

## Checked by

From [rule-coverage.md](rule-coverage.md).

- Every comment is a lint error except directives and TSDoc on an exported declaration in `packages/*/src` outside tests: ESLint `local/no-comments`
