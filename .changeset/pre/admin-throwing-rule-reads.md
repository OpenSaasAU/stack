---
'@opensaas/stack-ui': patch
---

The admin's list and item reads now follow the Session vocabulary: a field whose read rule throws is left out of the read, and a relationship to a list whose `query` rule throws renders as unavailable, so a throwing rule no longer takes the list and related screens down.

A to-many count over a list the session cannot query is now unknown (empty cell) rather than `0`.
