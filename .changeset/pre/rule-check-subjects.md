---
'@opensaas/stack-cli': minor
---

`graph publish --rules` now narrows a `{ file }` check to the files its test is about, so a helper the test imports from elsewhere no longer picks up the test's rules

A check covers the imports named after it (`http.test.ts` covers `http.ts` or `http/index.ts`), else the imports in its own folder (a `__tests__` folder counts as its parent), else every import as before. The hub threshold then applies to that set. In the stack's own rules this takes `core/src/lib/database-errors.ts` from 43 rules to 6.
