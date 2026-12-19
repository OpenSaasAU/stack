# A plugin fills a list's MCP settings; it never changes them

Status: accepted

When a plugin's `extendList` carries `mcp`, the engine merges it per key: `mcp.enabled`, each key of `mcp.tools` and each key of `mcp.scopes`. A key the list leaves unset takes the plugin's value. A key the list already sets, by the application or an earlier plugin, may be restated at the same value and keeps the list's own; a different value throws a config error naming the plugin, the list and the key. Scopes compare as sets, so order does not count as a change. `mcp.customTools` is concatenated, the list's own first, and a plugin tool whose name the list or the plugin's own extension already uses throws. Only the four keys `ListMcpConfig` declares are merged, and the merge is typed so that a new key fails to compile until it is given a rule.

## Context

`extendList` spread `mcp` one level deep, so a plugin passing any `mcp.tools` replaced the application's `tools` object whole (issue #2548). Once write tools became opt-in per list (#2537), a dropped key fell back to off, and an application-enabled `update` tool disappeared with no error. `mcp.scopes` and `mcp.customTools` had the same shape of loss: a plugin's `scopes` replaced the application's, and a plugin's `customTools` array replaced the application's tools.

## Considered options

- **Fill unset keys, refuse a changed one (chosen).** Which tools a list exposes to an agent, and which scopes gate them, are exposure decisions in the same family as operation access, which a plugin extending a list may not set (ADR-0013). Refusing keeps the decision with whoever made it, loudly, as ADR-0077 does for a field another plugin introduced.
- **Plugin wins per key**, as it does for an app-declared field under ADR-0077. Rejected: a field redeclaration is a refinement of the same field; a boolean has no refinement, so a plugin's value would silently widen or narrow what the application chose.
- **Application wins per key, silently.** Rejected: the plugin's intent is dropped with no signal, the same failure this record fixes, moved to the other party.

## Consequences

- A plugin that needs a tool on a list the application configured asks the application to set it, or the plugin's own options pass the choice through, as ADR-0013's access passthrough does.
- A plugin may no longer re-enable MCP on a list the application set `mcp.enabled: false` on.
- Lists a plugin creates with `addList` are unaffected: the plugin sets their `mcp` like any other config.

## Checked by

From [rule-coverage.md](rule-coverage.md).

- A plugin's `extendList` `mcp` fills a key the list leaves unset and throws on a different value for a key the list sets: `packages/core/src/config/plugin-engine.test.ts`
- MCP scopes compare as sets in the merge: `packages/core/src/config/plugin-engine.test.ts`
- A plugin's `mcp.customTools` naming a tool the list already has, or the same name twice, throws: `packages/core/src/config/plugin-engine.test.ts`
