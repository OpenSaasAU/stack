# @opensaas/stack-rag

Embeddings and semantic search over a native pgvector column, inside access control.

## Where to look

| Task touches                                                                 | Read                                                                   |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `ragPlugin`, `embedding()`, `searchable()`, runtime helpers, the admin field | `docs/content/reference/rag.md`                                        |
| Setting it up, provisioning pgvector, troubleshooting                        | `docs/content/how-to/rag.md`                                           |
| Manual writes, chunking, hybrid search, custom providers                     | `docs/content/how-to/rag-advanced.md`                                  |
| How search is scoped, and why generation runs after commit                   | `docs/content/reference/rag.md`, `docs/content/how-to/rag-advanced.md` |
| The plugin's write of its own column                                         | `docs/content/how-to/rag-advanced.md`                                  |
| Runtime constraints                                                          | ADR-0090                                                               |

## Map of `src/`

- `config/`: `ragPlugin` and provider helpers. `fields/`: `embedding()` and `searchable()`.
- `providers/`: OpenAI, Ollama and the registry. `runtime/`: search, chunking, batching.
- `components/`: the admin field and cell. `mcp/`: types for a custom search tool; `ragPlugin` registers the built-in ones.

## Rules

- **Search through `nearest()`.** It ranks only the rows the session may see. A query on `context.unsafe` skips access.
- **An embedding is the plugin's output.** An ordinary write naming it is refused. The plugin uses `writePluginOwnedField`, never `sudo().db`, because `sudo()` reruns the list's hooks over a payload holding only the vector.
- **A list that keeps its own vectors** sets `allowManualWrites: true` and no `sourceField`.
- **Generation runs in `afterTransaction`.** A provider call must not hold a connection open, so a failure is logged and leaves a null embedding.
- **`sourceHash` stops a second API call** when the source text has not changed. Compare with the persisted text, after `resolveInput`.
- **`autoGenerate` without `sourceField` is a config error**, not a quiet skip.
- **`dimensions` is the column's type.** It must match the provider, and changing it drops the stored vectors. A provider that cannot tell its own refuses rather than guesses.
- **`index` builds no database index yet** (#1265). `generate` warns for each one.
- **Never write pgvector SQL.** The plugin declares the extension pack, and `generate` writes its migration.
- **The vector stays on the server** unless the field sets `ui.showVector`.
- **OpenAI is optional.** Load it lazily; the `rag-no-static-openai` pattern fails a static import.
