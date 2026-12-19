---
description: Review a PR against this repo's standards and the issue it implements
allowed-tools: Read, Glob, Grep, Bash(gh pr:*), Bash(gh issue view:*), Bash(git diff:*), Bash(git log:*), Bash(git fetch:*)
---

Review the pull request you were given.

Sections 1 and 2 are also the instructions for `.github/workflows/claude-review.yml`, the required `claude-review` check on PRs. Keep that workflow's prompt in sync with them.

## 1. Get the diff

Try these in order, stopping at the first that gives you the full diff:

1. `gh pr diff <PR number>`.
2. `git diff origin/<base>...HEAD`, where `<base>` is the PR's base branch, read off the PR. If the checkout is shallow and the merge base is missing, run `git fetch --depth=50 origin <base>` first, or fall back to the two-dot `git diff origin/<base>..HEAD`.
3. If neither works, reconstruct the change set with `gh pr view --json files` plus `Read` on each changed file, and say in your review that you reviewed files rather than a diff.

Never review from the PR title and description alone. If you cannot read the changed code at all, say exactly that.

## 2. Review it

Read the issue the PR body links, so you review against what was asked for, then check the diff on both axes:

- **Standards**: does it follow this repo's documented rules? The root `CLAUDE.md` is the authority, with the `CLAUDE.md` of each package the diff touches and any ADR in `docs/adr/` that covers the code it changes. Mandatory rules include:
  - Access control stays on the secured surface; anything on `context.unsafe` says why it bypasses it.
  - No `any` exposed as an external type, and no type casting.
  - No code comments outside exported TSDoc (`local/no-comments`, ADR-0088), and no `eslint-disable` to land one.
  - Field types stay self-contained: no switch on field type in core or UI.
  - A change under `packages/*` carries a changeset; a change under `claude-plugins/*` or `.claude-plugin/` bumps the plugin version.
  - Generated contract artifacts match the config that produced them.
- **Spec**: does it implement the issue's acceptance criteria, with tests, and without going out of scope?

Prioritise real defects (correctness, access control, data integrity, missing test coverage) over style nits. Cite findings as `file:line`. If you find nothing blocking, say so plainly.

## 3. Report it

When you were asked to post the review, post it as a PR comment with `gh pr comment`. Otherwise print it in your response. Lead with the verdict, then blocking findings, then non-blocking notes, under `###` headers.

Do not push commits, fix the code or open a PR: this command reviews only.
