---
'@opensaas/stack-cli': minor
---

The MCP server serves small tested recipes in place of the feature wizard (#2882)

`opensaas_list_recipes` lists them and `opensaas_get_recipe` returns one: roles, comments, tags, file upload and semantic search. Each is a set of diffs and new files for the auth starter, and CI applies every recipe to it, then lints, type-checks and runs it as several people.

```
opensaas_get_recipe({ id: "comments" })
```

Removed: `opensaas_implement_feature`, `opensaas_answer_feature`, `opensaas_answer_followup`, `opensaas_list_features`, `opensaas_suggest_features` and `opensaas_get_example`. `opensaas_validate_config` no longer takes `feature`.
