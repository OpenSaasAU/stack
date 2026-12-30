---
'@opensaas/stack-core': minor
'create-opensaas-app': patch
---

The generated MCP tools refuse an argument they do not declare instead of ignoring it

`list_<list>_query`, `_create`, `_update` and `_delete` now answer an unknown argument with an `isError` result that names it and lists the arguments the tool takes. Before, `limit` in place of `take` returned the default 10 rows with no sign that it was ignored.

The `where` of the update and delete tools takes `id` alone. Any other key was dropped, so this call updated the row whatever its status. It is now refused and changes nothing:

```json
{ "where": { "id": "post-123", "status": "draft" }, "data": { "title": "New" } }
```

**What to check when you upgrade:** a client, script or saved prompt that sends an extra argument to one of these tools now gets an error. Remove the argument, or use the declared one. The advertised input schemas carry `additionalProperties: false`, so a client that caches `tools/list` should fetch it again. Custom tools, plugin tools and procedures are unchanged.
