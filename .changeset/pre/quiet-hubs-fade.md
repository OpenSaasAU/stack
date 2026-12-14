---
'@opensaas/stack-cli': minor
---

`opensaas graph publish --rules` no longer counts hub files as covered by a `{ file }` check

A file more than 90 indexed files import, such as a package barrel or a shared test helper, is left out of a `{ file }` check's `appliesTo` when the check imports any file that is not a hub, so one rule's test no longer makes a hub match every rule. A check whose every import is a hub still covers them. Each hub left out is named on stdout. Set the count with `--hub-threshold`:

```bash
opensaas graph publish graph.json patterns --rules docs/adr/rules.json --hub-threshold 120
```
