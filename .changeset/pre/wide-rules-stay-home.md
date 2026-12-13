---
'@opensaas/stack-cli': minor
---

`opensaas graph publish --rules` leaves out a rule that applies to more than half the indexed files, so repo-wide rules no longer come back for every piece of work. Each left-out rule prints one line before `Published ...`:

```
Left out ADR-0088 (No code comments): applies to 812 of 1204 indexed files, over the repo-wide threshold of 0.5
```

`--repo-wide-threshold <fraction>` sets the share (default `0.5`, `1` leaves nothing out). A value that is not a number greater than 0 and at most 1 exits 1 before anything runs. The share is counted before `appliesTo` is collapsed, and a left-out rule is never held to the 500-entry limit. A rule with no checks is never left out. When every rule is left out, `rules: []` is posted after the empty-rules warning.

`buildPublishRules` now returns `{ rules, leftOut }` and takes the threshold as a fourth argument; `LeftOutRule`, `PublishRules` and `DEFAULT_REPO_WIDE_THRESHOLD` are exported from `@opensaas/stack-cli/graph`.
