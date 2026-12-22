---
'@opensaas/stack-cli': minor
---

`opensaas dev` prints one line for a config save that applied

```text
Config changed: applying it...
Schema applied: Add column "colour" to "Product".
```

A held-back plan or a failure still prints in full, and the first run prints the generator's steps once. Start the loop with `opensaas dev --verbose` to see every generation step and the SQL on each save.
