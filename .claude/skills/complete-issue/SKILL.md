---
name: complete-issue
description: Pick up and complete a GitHub issue end-to-end with TDD, linting, PR creation, and CI review cycle. Use when the user says "complete issue #N", "pick up issue", "work on issue #N", or similar. Args: the GitHub issue number.
---

# Complete GitHub Issue

Pick up a GitHub issue, implement it using /TDD where appropriate, and shepherd it through to a reviewed PR.

## Workflow

Make a todo list for all the tasks below and work through them one at a time, marking each done as you go.

### 1. Read the Issue

- Fetch the issue details using the GitHub MCP tools (`mcp__github__issue_read`) OR using gh cli if MCP is not available
- Understand the requirements, acceptance criteria, and any linked context
- If args were provided, use that as the issue number; otherwise ask the user

### 2. Setup

- Create a new branch off `main`:
- Branch name should be short and relate to the issue (e.g. `feat/issue-42-add-login`)

### 3. Implement with /TDD

- Use the `/tdd` skill for any non-trivial logic
- Write failing tests first, then implement to make them pass
- Keep changes focused on what the issue requires — no scope creep
- **Write few comments.** See the "Comments" section of `CLAUDE.md` for the rule; the failure mode to watch for is specific to working this way. You will finish an issue holding a great deal of hard-won reasoning — why a threshold is 3 and not 5, which two options you weighed, what broke when you tried the obvious thing. The pull to write all of it down next to the code is strong, and it is the wrong destination. **That reasoning is what the PR body, the issue, the changeset and a rule in `docs/adr/rule-coverage.md` are for.** They are dated and reviewable; a docblock is neither, and it rots fastest beside the values most likely to change. If you catch yourself writing a paragraph to justify a line, move it to the PR body and leave the line bare.

  Concretely, do not ship: a file header longer than a couple of lines, a docblock on a self-describing constant, a comment restating the line beneath it, or a note explaining why something is _absent_. If a comment would become false when someone edits the code below it, and no test would catch that, delete it. TSDoc on an exported config option, field builder, or plugin surface is the exception — that is the consumer's editor documentation, not narration.

### 4. Commit and Push

- Commit with a clear message describing the change
- Push to the feature branch:
  ```bash
  git push -u origin <branch-name>
  ```

### 5. Create the PR

- Create a PR targeting `main`
- PR title: short and descriptive
- PR body MUST include `Closes #<issue-number>` so the issue auto-closes on merge
- Example body structure:

  ```
  ## Summary
  - <bullet points of what changed>

  ## Test plan
  - [ ] Tests added/updated
  - [ ] pnpm lint passes

  Closes #<issue-number>
  ```

### 6. Enable auto-merge, then let CI drive the review

The review is done by the **Claude review gate** (`.github/workflows/claude-review.yml`), not by you and not by a reviewer agent. Once the `Test` workflow is green on the PR's head commit, the gate reviews the diff, posts a PR review with inline comments on the lines it flags, and sets the required `claude-review` status.

As soon as the PR is open, enable auto-merge with a squash: `gh api -X PUT repos/OpenSaasAU/stack/pulls/<PR>/ccr/auto_merge -f merge_method=squash`, or `gh pr merge --auto --squash <PR>` where `gh pr` works. GitHub merges once `Test` and `claude-review` are both green.

Every outcome arrives as a new PR comment or review, which wakes you if you are watching the PR:

| What arrives                                | `claude-review` | What you do                                                                    |
| ------------------------------------------- | --------------- | ------------------------------------------------------------------------------ |
| `### ❌ CI is red on …`                     | not set         | Fix the failed jobs it lists, push                                             |
| `## ✅ Claude review: no blocking findings` | success         | Nothing; auto-merge lands it. Act on notes only if they are cheap and in scope |
| `## ❌ Claude review: blocking findings`    | failure         | Fix each `🔴 Blocking` comment, push; the new commit is reviewed again         |
| `## ⚠️ Claude review: needs a human`        | error           | Stop and report to the user what it says a human must decide                   |

### 7. Address review feedback

- Make fixes in the branch, re-run `pnpm format`, commit and push. A push gets a new head commit, so CI and the review run again.
- Do not argue a blocking finding in a comment to get past the gate. If you believe it is wrong, report it to the user.

### 8. Done

- Done means merged, or stopped on `needs_human` with the user told why.
- Report back to the user with the PR URL.
