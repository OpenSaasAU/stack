---
'@opensaas/stack-cli': minor
---

Ship the stack's rules with each release, and add `opensaas rules check` and `opensaas rules changes`

End each of your app's rules that depends on the stack with the version you reviewed it against, such as `Holds for stack 0.50.`, and run the check in CI after the install:

```bash
opensaas rules check AGENTS.md docs/rules.md
```

After an upgrade it fails with each rule to review. To see which of the stack's own rules were added, removed or reworded since a version:

```bash
opensaas rules changes --from 0.50
```
