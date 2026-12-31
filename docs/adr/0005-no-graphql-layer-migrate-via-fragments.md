# The stack has no GraphQL layer

Status: accepted

The stack ships no GraphQL server, schema or typed-document runtime. `context.db` is the only data surface. An app coming from Keystone rewrites its `context.graphql.run` and `context.query` calls to `context.db`, with the [migration guide](../content/how-to/migrate-from-keystone.md) and the `migrate-context-calls` skill.

## Decisions

- **No GraphQL adapter, not even an optional one.** It would be a second path to the data, with its own copy of access control to keep right.
- **No codemod.** A tool can rewrite only the simplest calls. Nested reads and different filter shapes need judgement, so a skill does the work.
- **`.select()` and `.include()` replace fragments.** A shared fragment becomes an ordinary function that returns a composed query. The stack's own fragment API is deleted.

## Why this is recorded

It is the first question from anyone moving from Keystone, and the obvious answer is to build an adapter. This stops that work from being started again.
