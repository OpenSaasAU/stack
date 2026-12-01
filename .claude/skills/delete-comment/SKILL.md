---
name: delete-comment
description: Remove code comments from a slice of the codebase by classifying each one as Tautology, Stale, Excuse or Decision Record and acting on it, then tighten the local/no-comments ratchet. Use when the user runs /delete-comment, asks to clean up comments, or asks to shrink eslint-suppressions.json.
allowed-tools: Read, Edit, Write, Bash, Grep, Glob, Agent
---

# Delete comments

Comments are banned by `local/no-comments` (`scripts/eslint-rules/no-comments.js`). Two kinds are allowed:

- directives: `eslint-*`, `@ts-*`, `prettier-ignore`, triple-slash, shebang, bundler magic comments
- `/** */` TSDoc directly on an exported declaration in `packages/*/src` (not tests), because consumers read it in their editor

Every other comment that existed when the rule landed is listed in `eslint-suppressions.json`. That file is the ratchet: a file can never gain comments, and when one is removed ESLint fails until the suppression is pruned.

## 1. Pick the slice

Take a path from the user (`/delete-comment packages/ui`). Without one, pick the package or directory with the most suppressed `local/no-comments` entries in `eslint-suppressions.json`, then confirm it with the user.

List the violations:

```bash
npx eslint <path> --suppressions-location /dev/null -f json -o /tmp/comments.json
```

Over ~400 comments, split the slice by directory and hand each part to a subagent with this skill's path and section 2. Subagents return their Excuse and Decision Record lists; they never write ADRs or file issues themselves, because ADR numbers and issues collide when written in parallel.

## 2. Classify and act on each comment

Read the code around the comment, not just the comment.

| Class               | Test                                                                                                                                                              | Action                                                         |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| **Tautology**       | Says what the code, its names or its types already say. Section banners and "Arrange/Act/Assert" labels count.                                                    | Delete                                                         |
| **Stale**           | Names code, behaviour, versions, issues or files that are no longer true. Check with grep or git before deciding.                                                 | Delete                                                         |
| **Excuse**          | Justifies a shortcut: a cast, a swallowed error, a duplicated block, a sleep, a "for now", a workaround with no tracked upstream fix.                             | Delete, and record `file:line`, the comment and what is hacky  |
| **Decision Record** | Records a non-obvious constraint or choice that would be wrong to "fix": an upstream behaviour, a security reason, an ordering requirement, a measured trade-off. | Delete, and record it for an ADR unless an ADR already says it |

Rules while editing:

- If a comment is needed to make the code understandable, improve the code instead: rename, extract a well-named function or constant. Never reword a comment to keep it.
- A comment citing `ADR-NNNN` or an issue is a Decision Record only if the ADR or issue does not already say it. Read the ADR; usually the comment is a Tautology of it.
- A comment on a directive (`// eslint-disable-next-line x -- reason`) keeps its `-- reason`; that is part of the directive.
- In JSX, delete `{/* ... */}` including the braces.
- Leave commented-out code nowhere; git has it.
- Do not change behaviour. If a deletion makes a test name or variable unclear, rename it.
- `examples/starter` and `examples/starter-auth` are scaffolding templates. Check `packages/create-opensaas-app` for a copy or a test that compares them, and keep both in sync.

## 3. Write up the records

**Decision Records.** Group by topic. For each group, check `docs/adr/` (`grep -ril`) for an ADR that covers it:

- covered: nothing to write
- an existing ADR is the right home: append a short section to it
- otherwise: a new ADR at the next free number, in the house style (title as a statement, `Status: accepted`, plain prose, the decision in bold). Run `pnpm check:adr-duplicates`.

Write grounded prose: what was decided and why, citing the code location. No superlatives.

**Excuses.** File one issue per package on `OpenSaasAU/stack` with `gh api repos/OpenSaasAU/stack/issues -f title=... -f body=...`. Title: `Fix workarounds that were hidden behind comments in <package>`. Body: a checklist, one line per Excuse, with a permalink to the line at the base commit, the removed comment quoted and what a real fix looks like. Add the `needs-triage` label. Confirm with the user before filing.

## 4. Tighten the ratchet and verify

```bash
npx eslint . --prune-suppressions
pnpm lint
pnpm format
pnpm build
```

Run the tests of every package you touched. A deletion that changes a test or build outcome was not a comment-only change: put the code back and look again.

Report to the user: comments removed per class, lines removed (`git diff --shortstat`), ADRs written or extended, issues filed, and the remaining suppressed count (`grep -c '"local/no-comments"' eslint-suppressions.json` counts files; sum the `count` fields for comments).

Changesets: comment-only deletions in `packages/*` change no behaviour, but the release pipeline still needs a changeset; use the `pr-changeset` skill with a patch bump.
