# MCP and procedures

Read this before you change `packages/core/src/mcp` or `packages/core/src/procedures`. How an app sets them up is in `docs/content/how-to/mcp.md` and `docs/content/how-to/procedures.md`. Who may read or change a row is in [access-rules.md](access-rules.md). The rules and what checks each one are in [rule-coverage.md](../adr/rule-coverage.md), under this page's path.

## What an assistant is shown

- The tool list is built for each session. It never decides access. Showing too much wastes a call, and showing too little hides a feature, but the engine still checks every read and write.
- Leave out what the session can never use: a list whose `query` denies it, a field whose Row-independent rule denies it, and a create tool with a required field it cannot write. Even a field's name tells it something.
- Keep a field or tool whose rule needs the row or the payload. It may pass for some rows, and leaving it out would hide a field from the person who owns it.
- A `defaultValue` keeps the create tool when the required field is denied, because a default is not a caller's write. `evaluateCreateWhenOmitted` takes that away.
- Refuse a field you left out with the same words as a field that does not exist. A "denied" message would tell the session what leaving it out hid.
- `fields` lists two levels, and anything else is refused. A list can relate to itself, so a full schema would never end. A third level is a second call.
- A generated tool refuses an argument it does not declare, and any key beside `id` in the `where` of an update or delete. If a condition beside the `id` were dropped, the write would run whatever the row holds.
- A page is 10 rows and at most 100. Inside a relation it is 5 and at most 50, because the two multiply in one answer.
- A field too large to send every time sets `mcp: { defaultField: false }`. It is a default, not an access rule.

## Reading through `fields`

- Turn `fields` into `.select()` and `.include()` on `context.db`, and let the engine strip what it added. Do not pick fields again afterwards for a list read. A second copy of that rule would hide an engine bug.
- Read a count-only relation as a page of rows beside the count, then drop the rows. A `read` rule that looks at the relation's rows must be asked about rows, not about a number.
- When a count-only answer has a shape you do not recognise, answer 0. The raw value can hold the relation's rows.
- A relation that `where`, `orderBy`, `fields` or `connect` reaches must lead to a list the session can reach over MCP, with that list's scope. Otherwise it answers as an unknown field.

## Answers

- A failed tool call is a successful JSON-RPC response with `isError`. The model never sees a protocol error, so it could not correct itself. Only an unknown tool or a broken request is a protocol error.
- Send an error's own message only when the stack wrote it, or when it is a custom tool's `McpToolError`. Log anything else and replace it, because it can name columns or hold data.
- A malformed id on update, delete or connect answers as a missing row does, so it cannot be told from someone else's row.
- A malformed id anywhere in a `where` refuses the whole request. Treated as "matches nothing", it would match everything under `NOT`.
- After a write, return the row only when the session could have read it with the query tool. Otherwise return the id.
- Tool names keep the camelCase list key, such as `list_blogPost_query`, although lists are PascalCase everywhere else. Assistants already use those names.

## Which tools a list exposes

- A generated write tool is off until its list turns it on, and an app-wide write key is refused, even set to `false`. A generic write tool beside a careful procedure reopens what the procedure closed.
- A plugin's `extendList` may set an `mcp` key the list leaves unset. A different value for a key the list sets throws. What a list shows an agent belongs to whoever set it first.

## Naming and exposing a procedure

- The registry belongs to the app and is never in the config. Tooling loads the config, and must not load a procedure's SDKs.
- `expose` is required and has no default. An agent reaches a procedure only because its author said so.
- A surface answers a procedure it does not expose exactly as an unknown name.
- Each host checks and serves a frozen copy of the registry, and the MCP handler does the same with the tools. One added later would never be checked.
- Recognise a procedure and its declared failures through the process-wide registry, never `instanceof` or a module variable. A bundler can load core twice.
- A name shaped like a generated tool, or taken by a custom or plugin tool, is refused, whether or not that tool is on.
- A schema that accepts anything, such as `z.any()` or a loose object, is refused at any depth. It would let a column nobody declared leave the server.

## Who is calling

- A host works out who is calling from its own credential. Nothing in a call can say. The in-process caller's `getSession` takes no argument, because a `'use server'` export is a public endpoint.
- Only a host creates an Actor, and it counts only on a session with the same `userId`. Anything else under `actor` is dropped, so a token claim cannot choose it.
- A missing actor is never read as human, and there is no system actor. A rule that says `session !== null` would admit one.
- The HTTP host refuses any `Authorization` header, even beside a cookie. Accepting both would let an MCP token act as a web user. It takes a cookie only from an allowed origin.
- The in-process caller has no request, so it makes no origin check. Next.js does that for a server action only.
- An MCP session with no client id answers 500. A 401 would send the client to sign in again for nothing.
- Never keep a session between calls. One caller serves every request.

## Running a procedure

- Every host goes through `runProcedure`. A second copy would drift.
- Access runs before the input is read and never sees it. That lets the MCP tool list make the same decision as the call. Only `true` admits.
- Narrow the context by building a new object, not with a type. A cast would reach `sudo` again. The definition does it, so no host can forget.
- `plugins` is the app's own registry. A plugin service keeps whatever power it was built with, `sudo` included.
- `run` opens no transaction. An outside call such as an SMS would hold its row locks.
- A returned failure is thrown for the author, so the transaction rolls back. Only the direct result is checked, because a failure deeper in a result can be ordinary data.
- A failure counts only for the procedure whose `fail` made it. Another procedure's is `INTERNAL`, even with the same code.
- `RETRY` says the transaction rolled back, not that work outside it was undone. Neither a host nor the client runs a call again.
- `CONFLICT` is only for a unique clash, which the caller can fix. A foreign key or NOT NULL error is a fault in the app, so it is `INTERNAL`.
- Output is parsed after `run`, so a bad output is `INTERNAL` for work that has already been saved.
- `redirect()` and `notFound()` pass through the in-process caller, and are `INTERNAL` over HTTP and MCP, where no framework is listening.

## Access overrides

- An override replaces one rule, for the procedure's own `context.db` calls. Hooks, access rules, plugin services and other procedures keep the normal rules. Otherwise what a procedure can touch would depend on every hook it sets off.
- Put the new rules in a copy of the config that only the procedure's `db` is bound to. Then no place that checks access needs to know about overrides.
- Field access stays unless a field's rule is named. The write rules of a hook-only field are never replaced.

## The browser client

- It imports types and the codes module, and nothing else. One runtime import would put the registry and all its server code in the browser.
- Read the status and the body's shape together. A gateway's error page after the procedure ran is `malformed`, not a call that never ran.
- Check a name against the host's pattern before sending it. Encoding is not enough, because a browser reads `%2e%2e` as `..`.
- It never retries and never follows a redirect, because the call may already have run.
- CORS is off unless `cors: true`, and it uses the same `allowedOrigins` as the cookie check. Two lists would drift.

## A procedure as an MCP tool

- Its input must be an object at the top level, because a tool's arguments are one JSON object.
- With no `scopes` it needs `mcp.scopes.write`, so forgetting them does not open it.
- Its result is the same JSON as over HTTP. The `outputSchema` forbids extra keys only for a `z.strictObject`, or a later release that adds a key would break clients holding an older tool list.

## Replaces

The full text of each record is in Git history:

- [ADR-0037](https://github.com/OpenSaasAU/stack/blob/0e394feb98db5f72bb4ccf62344ab6bcdbb1cfdd/docs/adr/0037-mcp-tools-advertise-a-bounded-projection.md): the two-level `fields` schema
- [ADR-0053](https://github.com/OpenSaasAU/stack/blob/b9980dfdc46b566e171006aebe187e0f78bb69e8/docs/adr/0053-the-mcp-vocabulary-omits-what-a-row-independent-rule-denies.md): what the tool list leaves out
- [ADR-0086](https://github.com/OpenSaasAU/stack/blob/b9980dfdc46b566e171006aebe187e0f78bb69e8/docs/adr/0086-a-procedure-is-a-named-action-its-surfaces-expose-by-opt-in.md): procedures and their hosts
- [ADR-0096](https://github.com/OpenSaasAU/stack/blob/b9980dfdc46b566e171006aebe187e0f78bb69e8/docs/adr/0096-mcp-answers-are-results-and-reveal-no-more-than-a-missing-row.md): answers, ids and tool names
- [ADR-0103](https://github.com/OpenSaasAU/stack/blob/b9980dfdc46b566e171006aebe187e0f78bb69e8/docs/adr/0103-a-plugin-fills-a-lists-mcp-settings-it-never-changes-them.md): plugins and a list's MCP settings
