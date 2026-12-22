---
'@opensaas/stack-cli': minor
---

`opensaas graph rules` accepts a rule that has no ADR

In the ADR cell, link the document that owns the rule's area and name it by its path from the repository root:

```md
| [docs/topics/billing.md](../topics/billing.md) | One rule. Why: a reason | uncovered | No check found |
```

The rule is published with that path as its `adr`. The command fails when the document does not exist.
