# RAG and Tiptap runtime constraints

Status: accepted

These were comments in `packages/rag`, `packages/tiptap` and the RAG examples until ADR-0088. Each one looks like something to simplify and is not.

## RAG

- **No provider fallback**, because the provider fixes the column's dimension. `beforeGenerate` refuses the same names so generation and runtime agree. ADR-0045 covers the dimension check; this adds the no-fallback rule.
- **Regeneration reads the persisted row** (#1282). The `afterTransaction` hook re-reads the source field and stored metadata past access control, because `item` has already been through Field Visibility: a read-denied session would see `undefined` and force a provider call on every write. The cost is one id-scoped read per write on every list with an `autoGenerate` field; only `sourceHash` is used from it.
- **Embeddings land after commit.** A row read back straight after a write may still have a `null` embedding. Tests and seeds poll for it; they do not sleep.
- **Refusals are matched by `Error.name`.** `generation-failure.ts` classifies core's escalated refusals by name, not `instanceof`, so a second copy of `stack-core` in the resolved tree cannot turn a standing failure into a transient one.
- **The MCP search tool checks its own arguments.** `handleCustomTool` only validates Zod schemas, so the tool's JSON Schema is not enforced for it. The handler narrows each argument and refuses a wrong type by name rather than substituting a default.
- **Built-in provider configs are intersected.** `EmbeddingProviderConfig`'s custom member is an open `{ type: string }`, so `{ type: 'ollama' }` with no `dimensions` is assignable through it. TypeScript cannot subtract `'ollama'` from `string`, so `createEmbeddingProvider` intersects literals naming a built-in type with that type's config, and helpers annotate their literals with the specific config type.
- **`openai` is an optional peer**, its client shape mirrored locally, so apps that do not install it still build.
- **Declared vector indexes are not created yet.** `@prisma/orm-extension-pgvector@8.0.0-rc.8` registers no index types, so a declared `hnsw` index never becomes `CREATE INDEX` and search is an exact scan (#1265).
- **Seeding a create-denied list** uses `sudo()`, which skips access control but still runs hooks, so seeds still get embeddings.
- **CI proves the pgvector path with a fake provider.** `examples/rag-ollama-demo/test-e2e.ts` registers a deterministic provider under the `ollama` name so the plugin's generation hook uses it instead of an HTTP call (#1395).

## Tiptap

- **`emitUpdate: false`.** Tiptap v3 defaults it to true. Left on, an external change is reported as a user edit, and mounting with `null` writes an empty document into an untouched field.
- **External-change detection.** An incoming value identical to the object the editor just emitted is not a change (an O(1) check per keystroke). The serialised comparison exists because the parent may clone the value, and re-setting an unchanged document drops the selection mid-typing.
- **The last-emitted sentinel is not `null`** because `null` is a legal value a form reset writes.
- **Values are cloned before `onChange`.** Tiptap's null-prototype `attrs` objects serialise to `"$T"` across a Next.js server action.
- **`JSONContent` is re-exported** from `@opensaas/stack-tiptap`, because generated types compile in the consuming app, where `@tiptap/react` is unresolvable under a strict `node_modules` layout.

## Checked by

From [rule-coverage.md](rule-coverage.md).

- A RAG field naming an undeclared provider never falls back to the default provider, and `beforeGenerate` refuses it: `packages/rag/src/config/plugin.test.ts`
- `openai` is an optional peer, loaded with a dynamic import: `rag-no-static-openai` (pattern)
- Tiptap's `setContent` and `setEditable` pass `emitUpdate: false`: `packages/tiptap/tests/tiptap-field.test.tsx`
- Tiptap compares serialised forms before `setContent` when identity fails, and its last-emitted sentinel starts as `undefined`: `packages/tiptap/tests/tiptap-field.test.tsx`
