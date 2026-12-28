---
name: delete-comment
description: Remove code comments from a slice of the codebase by classifying each one as Tautology, Stale, Excuse or Decision Record and acting on it, so the slice passes local/no-comments. Use when the user runs /delete-comment, asks to clean up comments, or brings in code (a vendored module, an imported project) that carries comments.
allowed-tools: Read, Edit, Write, Bash, Grep, Glob, Agent
---

# Delete comments

Comments are banned by `local/no-comments` (`scripts/eslint-rules/no-comments.js`). Two kinds are allowed:

- directives: `eslint-*`, `@ts-*`, `prettier-ignore`, triple-slash, shebang, bundler magic comments
- `/** */` TSDoc directly on an exported declaration in `packages/*/src` (not tests), because consumers read it in their editor

The codebase has no suppressions, so never add one. Clear the comments from imported code before it lands.

## 1. Pick the slice

Take a path from the user (`/delete-comment packages/ui`). Without one, run `pnpm lint` and take the paths it reports, then confirm the slice with the user.

List the violations:

```bash
npx eslint <path> -f json -o /tmp/comments.json
```

Over ~400 comments, split the slice by directory and hand each part to a subagent with this skill's path and section 2. Subagents return their Excuse and Decision Record lists; they never write rules or file issues themselves, because both collide when written in parallel.

## 2. Classify and act on each comment

Read the code around the comment, not just the comment. Deleting is the default: record a comment only when it passes the Decision Record test.

| Class               | Test                                                                                                                                                                                                                                                                  | Action                                                        |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| **Tautology**       | Says what the code, its names or its types already say. Section banners and "Arrange/Act/Assert" labels count.                                                                                                                                                        | Delete                                                        |
| **Stale**           | Names code, behaviour, versions, issues or files that are no longer true. Check with grep or git before deciding.                                                                                                                                                     | Delete                                                        |
| **Excuse**          | Justifies a shortcut: a cast, a swallowed error, a duplicated block, a sleep, a "for now", a workaround with no tracked upstream fix.                                                                                                                                 | Delete, and record `file:line`, the comment and what is hacky |
| **Decision Record** | Records a non-obvious constraint or choice that would be wrong to "fix": an upstream behaviour, a security reason, an ordering requirement. Undoing it must cause a real bug. If it would only be untidy or a matter of taste, delete the comment and record nothing. | Delete, and record it as a rule unless one already says it    |

Rules while editing:

- If a comment is needed to make the code understandable, improve the code instead: rename, extract a well-named function or constant. Never reword a comment to keep it.
- A comment citing `ADR-NNNN` or an issue is a Decision Record only if the ADR, its rules or the issue do not already say it. Read the ADR; usually the comment is a Tautology of it.
- A comment on a directive (`// eslint-disable-next-line x -- reason`) keeps its `-- reason`; that is part of the directive.
- In JSX, delete `{/* ... */}` including the braces.
- Leave commented-out code nowhere; git has it.
- Do not change behaviour. If a deletion makes a test name or variable unclear, rename it.
- `examples/starter` and `examples/starter-auth` are scaffolding templates. Check `packages/create-opensaas-app` for a copy or a test that compares them, and keep both in sync.

## 3. Write up the records

**Decision Records.** Search `docs/adr/rule-coverage.md` for each one. If a rule already says it, write nothing. Otherwise:

1. **Check it.** Write a test, lint rule or pattern that fails when the rule is broken, and watch it fail. A rule no check can catch is still recorded, as `uncovered`.
2. **Add one row** to the table in `docs/adr/rule-coverage.md`. The Rule cell is one sentence an agent can follow, then `Why:` and the bug it prevents. The ADR cell links the page in `docs/topics/` or the ADR that covers the area, or, when none does, the document that owns it, named by its path: `[packages/core/CLAUDE.md](../../packages/core/CLAUDE.md)`.
3. **Run `pnpm rules:write`** and commit `docs/adr/rules.json` with it. Once merged to `main` the row is published to the factory, where `recall` returns it to agents, checked or not.

Write a new ADR only when the decision is costly to reverse, and ask the user first.

**Excuses.** File one issue per package on `OpenSaasAU/stack` with `gh api repos/OpenSaasAU/stack/issues -f title=... -f body=...`. Title: `Fix workarounds that were hidden behind comments in <package>`. Body: a checklist, one line per Excuse, with a permalink to the line at the base commit, the removed comment quoted and what a real fix looks like. Add the `needs-triage` label. Confirm with the user before filing.

## 4. Tighten the ratchet and verify

```bash
pnpm lint
pnpm format
pnpm build
```

Run the tests of every package you touched. A deletion that changes a test or build outcome was not a comment-only change: put the code back and look again.

Report to the user: comments removed per class, lines removed (`git diff --shortstat`), rules recorded (naming the ones with no check), and issues filed.

Changesets: comment-only deletions in `packages/*` change no behaviour, but the release pipeline still needs a changeset; use the `pr-changeset` skill with a patch bump.
