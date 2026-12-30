# OpenSaas Stack

Config-first stack for admin-heavy Next.js applications, whose defining feature is an access-control engine that automatically secures every database operation.

## Language

### Access control

**Operation-level access**:
A check that gates whether a session may perform an action (query/create/update/delete) on a list, returning either a boolean or a Prisma filter that scopes which rows are visible.
_Avoid_: list access, row access

**Field-level access**:
A check that gates whether a session may read or write a single field, returning a boolean only. Cannot scope rows — a denied field is removed, not used to exclude records.
_Avoid_: column access, property access

**Row-independent rule**:
A field-level rule, or a list's `create` rule, the session alone can decide — one that never reaches into the row (`item`) or, for a write, the payload (`inputData`). Told apart from a row-dependent rule by evaluating it once with those arguments poisoned, so the rule itself is interpreted in exactly one place and each consumer only chooses what to do with the answer: a predicate names it and is refused, an include leaves the relation out, a published vocabulary omits the field (`docs/topics/access-rules.md`, `docs/topics/mcp-and-procedures.md`). A rule that touches the row is never decided ahead of it.
_Avoid_: static rule, session-only rule, constant rule

**Session vocabulary**:
What a session may be told about a list ahead of any request: for each field, whether it can be read and written, and for the list, which operations are open to it at all. Each answer is one of allow, deny or row-dependent, resolved from Row-independent rules, and each consumer chooses what to do with it — the admin withholds a denied field from the client, MCP omits it from what it advertises. It is disclosure only: Field Visibility and the Access Filter still decide every read and write, so a vocabulary that is wrong can mislead a caller but never widen what it gets.
_Avoid_: permissions, capabilities, field mask, published schema

**Predicate-time read check**:
A field-level `read` rule evaluated BEFORE the query runs, against a key named in a caller's `where`/`orderBy`, rather than against an already-fetched row — the check that stops a field's withheld value or relative order from being recovered by probing a query that returns no rows containing it (e.g. `count()`). There is no row yet at this point, so a rule that depends on one (dereferences `item`) cannot be answered and resolves to a denial rather than being skipped (ADR-0031).
_Avoid_: filter access check, where validation

**Where vocabulary**:
The closed, data-shaped predicate grammar the secured surface accepts in a `where`/`orderBy` — a handful of scalar operators, `AND`/`OR`/`NOT`, and `some`/`every`/`none` on a relation of any cardinality — which the Terminal operation lowers onto the ORM's own query form in one place. Every producer of a predicate speaks it: an access rule's returned filter, the admin UI's Filter builder, and MCP's `where` argument. A key or operator outside it is refused at lowering, never dropped, so a predicate can only ever narrow (`docs/topics/reading-and-writing-data.md`).
_Avoid_: Prisma where, where clause, where input, filter object

**Access Filter** (pre-query phase):
The first pass of a read, run before the database is hit. Uses operation-level access to build the access-scoped `include`/`where` so the database only returns rows and relations the session is allowed to see. It scopes the relations a read asked for, and leaves out one the session may not read at all when that can be decided without a row; otherwise it does not choose which relations a read fetches (see Bare read). Leaving one out is a saving, never the decision — Field Visibility checks every relation it is handed regardless (ADR-0044). Failing to compute a scope is a **denial**, never a passthrough: a caller-supplied `include` nested deeper than the phase can scope throws rather than returning unscoped rows (`docs/topics/access-rules.md`), and the same rule covers a key the list config never declared a relationship for — an unrecognised or synthetic key named in a caller's `include` is denied, not passed through, exactly as a too-deep one is (ADR-0061). This is distinct from having nothing to scope — a list with no relationships — which passes through unchanged.
_Avoid_: query builder, include builder

**List member**:
A name a caller can use on a list, in at least one position. It is one of: a declared field; the foreign-key column of a to-one this side owns, always spelled `<field>Id`; a part column of a field that owns several columns; a Synthetic back-relation; or a system field. What a name is gets decided once per list, from the config; where a kind may be used is each position's own rule — a part column can be filtered on but not selected or written, a Synthetic back-relation can be included but not filtered on. The to-one on the side that does not own the key has no foreign-key member at all.
_Avoid_: list key (that is the list's own name), field key (a declared field only), column (a member need not be one)

**Synthetic back-relation**:
The key schema generation adds to the target of a list-only `ref` (`from_<List>_<field>`) because the ORM requires an opposite field there, even though no list config declares one. It is reachable in `include` because the generated `Include` type is built additively on the ORM's own, so a caller can name it — and wherever a caller can name it, it is treated as the declared relationship field it stands for, always to-many, so the Access Filter and Field Visibility scope, gate and compute through it exactly as they would a declared relationship (the write path resolved it first, #978).
_Avoid_: reverse relation, back-reference, implicit relation

**Field Visibility** (post-query phase):
The second pass of a read, run on the returned rows. Removes fields the session cannot read and produces the value of every computed field the read is going to return — so a computed field on a Bare read arrives from here, not from the query. A field the read will not return does no work here at all — neither its read check nor its computation — so this phase costs what the read asked for rather than what the list happens to define. Running a hook extends the read's resolve chain, which bounds how far a hook-issued read may re-enter this phase.
_Avoid_: result filter, output filter, field stripper

**Withheld key**:
A relation key of a row's list that holds no value under what a `read` rule is shown: the read never named it, the caller shaped it, or a count stands in for it. A rule that reaches for one denies, whatever it returns or throws. So is a to-one whose related row the session cannot see, although it reads as `null`. The `null` of a to-one that links to nothing is not withheld, because it was fetched and found empty; a scalar column never is.
_Avoid_: missing relation, unloaded relation

**Resolve chain**:
The sequence of `resolveOutput` hooks a read has entered on the way to a value — a hook that issues its own read extends the chain with that read's hooks. A top-level read starts an empty chain, and each hook's chain is its own: two hooks running concurrently never see each other's. A chain may not repeat a (list, field) pair, because a hook that re-enters itself cannot terminate; that is refused loudly. Chain length is bounded separately, as a cost limit only.
_Avoid_: hook chain (that is plugins composing hooks), resolveOutput depth, recursion depth

**Bare read**:
A read that names no relations. It returns the row's own columns and never its relations — the ORM's own behaviour for the same call, not something this codebase adds (ADR-0043). Computed fields come back on top of it, from Field Visibility. The rule holds for every read: single, many, and singleton, whether or not access control is being bypassed. Related data is always something a read asks for, so a call site's shape is readable from the call site.
_Avoid_: auto-include, default include, unqualified read

**One hop**:
The reach of naming a relation: it fetches that relation's own columns and stops, so reaching further means naming further. This is the Bare read rule at every level rather than only at the root — a read describes the tree it returns, one level at a time, and no part of that tree arrives because the engine went looking for it. The ORM enforces it (ADR-0043), and it holds for every relation a caller can name — both sides of a one-to-one included, since the ORM reaches a to-one from either side (ADR-0064) — so the rule carries no exception. How far a caller may reach is a separate cost limit, refused loudly.
_Avoid_: deep include, nested expansion, relation tree

**Projection**:
A caller's statement of which fields it wants back, at each level it names — the reciprocal of One hop, which says how far naming reaches. A projection may be narrower than a Bare read as easily as wider, since it selects the row's own fields too, and what it selects is what gets computed. Where a projection crosses a trust boundary the reachable vocabulary is published ahead of the request and anything outside it is refused, so a caller can tell what it may ask for without asking; what a Row-independent rule denies the session is already absent from that vocabulary, and asking for it anyway is refused exactly as an unknown name is (`docs/topics/mcp-and-procedures.md`).
_Avoid_: include, field mask. (`select` is the ORM's spelling of this term, honoured exactly — the word is fine; what it names is narrower than the term.)

**Computed field**:
A field whose value is produced rather than read straight from storage — one with no column of its own, or one that transforms what its column holds. It is produced only where the read is going to return it, and it sees its own declared dependencies and the system fields, never another computed field's value and never whatever else the caller happened to select. Reaching for either finds nothing there, so no two computed fields can depend on the order they were declared in, and no field's value can change because of how a call site shaped its read.
_Avoid_: virtual field (that names one kind, not the category), derived field, resolver

**Declared dependency**:
A stored column or a relation a computed field names as an input it cannot compute without. The read fetches it for the field's benefit wherever that field is computed, and does not return it — a declared dependency never widens what a caller receives, so a call site's shape stays readable from the call site (see Bare read). It is fetched exactly where the field is computed and nowhere else, so a read pays for a dependency precisely when it pays for the field that named it. Declaring it is what earns the data: a computed field that reaches for anything it did not declare finds nothing there, including when some other field's declaration, or the caller's own projection, happened to fetch it. A declaration is also what the field is owed rather than what the caller is owed, so it outranks a rule denying the caller read access to the same column or relation — the value reaches the hook and is still stripped before the caller sees it.
_Avoid_: auto-include, eager load, field dependency, prefetch

**Declared dependency set**:
Everything one computed field declares, resolved once at generation time and emitted for the engine to read rather than worked out per read. It reaches exactly as far as it is written — one hop in the array form, any depth in the object form — and does not compose: no computed field runs on a branch the caller never receives, so nothing on that branch declares anything further. A read widens its projection by the union of the sets belonging to the fields it is about to compute, and strips the difference before returning. Because widening never triggers another computation, a set cannot cycle and cannot outgrow the read-include depth cap, which bounds the caller's own tree and exempts the widening.
_Avoid_: declaration closure (it asserted a transitivity this does not have), dependency graph, needs chain, include tree

**Session-relative value**:
A computed field's value reflects exactly the rows the reading session may see, never more — down to and including none of them. A total over a relation the Access Filter scoped is a projection of the visible rows, not a fact about the underlying row; computing the true figure would leak the values of rows the session was denied. A field always computes, on whatever its session can see, so one that declares two dependencies and is granted one still produces a value; reconciling that with what the field means is the field author's job. A field that genuinely needs the unscoped view has to ask for it explicitly, through a privileged read inside its own hook.
_Avoid_: filtered total, partial value, true value

**Silent failure**:
The convention that an access-denied operation returns `null` (single) or `[]` (many) rather than throwing, so callers cannot distinguish "denied" from "does not exist". A relation the related list's operation-level `query` access scopes away from the reading session is present as `null` (to-one) or `[]` (to-many) in the row it hangs off, and is typed that way whatever its column says — a required to-one is required to write and nullable to read (ADR-0058). That is a different denial from the relationship field's own field-level `read` rule, which removes the key like any other denied field. A denial is atomic with the result it replaces — a caller never receives part of a read that was refused, which is why a read arrives whole rather than a row at a time (see Terminal operation).
_Avoid_: access error, permission error

**Engine stamp**:
A mark the access engine puts on every query it executes, and the only thing the ORM-level tripwire reads. It is ambient rather than attached: the surface executing a query enters an async-context origin around exactly that execution, so every statement the ORM issues for one logical call — the identity lookups and related-row writes a per-plan mark cannot reach — carries it (`docs/topics/reading-and-writing-data.md`). It carries no session and no policy — it answers one question, "did this execution come through a declared surface?", which is what lets a query neither surface executed be refused before it compiles (`docs/topics/reading-and-writing-data.md`). Because it says nothing about _who_ is reading, scoping a query to a session stays an ordinary rebind. The mark is entered inside the terminal around the ORM call it issues, never around a hook and never at an application call site, and the tripwire that reads it is stack-owned rather than configured — the two are one component that is removed together or not at all (ADR-0049).
_Avoid_: query tag, session token, middleware context, annotation (its first mechanism; the term names the guarantee, not how it is carried)

**Unsafe surface**:
The deliberately unsecured client, reached as `context.unsafe` — a name that states the bypass. It carries neither access control nor hooks, and every query executed through it — ORM, typed SQL or raw — is marked as intentionally unscoped, so a bypass is an audited act rather than an absence indistinguishable from a mistake; a query bearing no mark at all belongs to neither surface and is refused. Better-auth's own flows run here by design (`docs/topics/access-rules.md`, `docs/topics/reading-and-writing-data.md`). It is also the only address for application-authored SQL: it hands out the ORM's typed SQL builder and raw tag untouched and executes their plans through its own executors, and its ORM lane is a transparent proxy over the ORM's own collections; each enters the unsafe origin around the execution it performs, so a plan or a query value is unmarked until the surface executes it and no application ever writes a mark (`docs/topics/reading-and-writing-data.md`). It exposes neither the bare client nor its `prepare()`, since a prepared statement executes unobserved by the tripwire. Scoping such a query is the caller's alone. It has a transaction-bound shape, reached from the transaction context.
_Avoid_: raw client, escape hatch, prisma passthrough, context.sql

**ORM handle**:
The engine's own ORM client, carried as `ormHandle` on the `AccessContext` and narrowed to one model by `ormModel()`. It is what the secured surface's terminals, the Write Pipeline and the access filter actually issue their queries through: the engine applies the Access Filter, Field Visibility and hooks _around_ it, so the handle itself enforces none of them. The Write Pipeline rebinds it alongside `context.db` to whatever client the write runs against, and every write opens a transaction (`docs/topics/reading-and-writing-data.md`), so a hook's database work through it rolls back with the write. It is not the Unsafe surface — that is `context.unsafe` on the request context, the application's documented bypass, and it is not a member of `AccessContext`. Plugin hooks and `runtime()` factories are handed an `AccessContext`, so the handle is what a plugin author reaches, and it bypasses as much as `unsafe` does.
_Avoid_: `context.prisma` (its name before #1207's rename landed), raw client, internal prisma

**Extension pack**:
A bundle of database capability — column types, codecs, typed operations — contributed by a package and named in `db.extensions` as an import descriptor (`{ name, from }`, `from` being the package name) rather than as a value, so the generated contract, config and runtime can each import the façade they need. Declaring one makes `Vector(n)` a column type the schema can use and declares the Postgres extension that type needs in the contract, so Prisma itself installs it; the deployment's job is to make the extension available and the privilege to create it (`docs/topics/what-generate-writes.md`). A pack may be declared by the application or contributed by a plugin that knows it needs one; a field whose type names a pack the config does not declare fails generation (ADR-0049).
_Avoid_: preview feature, database extension, plugin, adapter

**Extension contract space**:
The migration space an Extension pack may ship with itself — a fixed migration history, a head ref and a contract snapshot — which `pnpm generate` materialises under `migrations/`, committed and regenerated like the emitted contract. A pack whose only need is its Postgres extension, such as pgvector, ships none: the app's own contract declares that extension (`docs/topics/what-generate-writes.md`).
_Avoid_: extension migration, install migration, migrations/pgvector, seed phase

**Terminal operation**:
The operation that executes a built-up query and the only place a read or write is secured — it resolves operation-level access, merges the access filter, and applies Field Visibility to what comes back. The query itself is an immutable value that can be composed anywhere; nothing about it is enforced until a terminal runs it. Silent failure lives here, which is why the terminals stay the engine's and are never delegated to the ORM (ADR-0039). A terminal yields its rows all at once and never one at a time, so a refusal — including one raised part-way through securing the rows — reaches the caller before any row does; bounding a large read is the caller's job, and a read that must be consumed incrementally belongs on the Unsafe surface (`docs/topics/reading-and-writing-data.md`).
_Avoid_: executor, query runner, resolver, stream

**Row lock**:
A locking `SELECT` the engine issues inside a transaction. The caller's spelling is `.forUpdate()`, a `SELECT … FOR UPDATE` reachable only on a transaction-bound builder because outside a transaction it is a silent no-op. A root update or delete also takes one on its own target before hooks run: `FOR NO KEY UPDATE` for an update, `FOR UPDATE` for a delete (ADR-0078). It is the stack's concurrency gate now that no isolation level can be selected (`docs/topics/reading-and-writing-data.md`): the contended parent row is locked as a **mutex token** — every racer takes the same token before reading the count it will branch on — rather than as protection against every other change to that row. The engine issues it as a second statement over the primary keys the scoped read returned, always ordered by primary key, so the locked set is provably a subset of the readable set and acquisition order is the same in every session. A terminal never returns a row it did not lock, and it reads the locked rows again under the lock, so their columns are current and a row that left the session's access is dropped. The ORM has no locking clause, so the terminal composes that statement itself through the ORM's raw lane — names quoted and keys bound by Prisma's own helpers with the identity column's codec, run by the transaction's executor — and the stack authors only the locking clause (ADR-0062).
_Avoid_: pessimistic lock, select for update, transaction lock, raw lock (it is raw only in how the engine lowers it)

**Connect**:
The only relationship spelling a write payload accepts (`author: { connect: { id } }`), legal **only on the field that owns the foreign key**. There it is engine-owned sugar for a **foreign-key assignment**, not a nested write: the terminal issues a reachability query for the target and then writes the scalar column, both statements carrying the engine stamp. Assigning `null` to the same field is its counterpart, and replaces what nested `disconnect` used to spell. It requires read/query access on the target row _and_ the owning relationship field's write access, so a foreign key can never become a probing oracle. On any non-FK-owning field — an inverse to-many, the non-owning side of a one-to-one, or a junction list — it is a **generation error**, because there it would be N secured writes against another list wearing one field's name (`docs/topics/reading-and-writing-data.md`).
_Avoid_: nested connect, link, attach

**Write Pipeline**:
The single module that runs the canonical, secured write sequence (operation-level access → hooks → validation → writable-field filtering → relationship resolution → persistence → after-hooks → Field Visibility) for one create/update/delete. Operation-level access is resolved first, outside the transaction (#590) — a denied write short-circuits to `null` before any hook fires. Owns the phase order in one place; per-operation differences (target resolution, which input phases run, the database verb and returned row) are supplied by a per-operation strategy.
_Avoid_: operation handler, mutation service

**Elevated context**:
What `elevate(context)` returns: the context a hook or an access rule was handed, with access decisions bypassed and the transaction, session and row lock lane kept. The application's own context elevates with `sudo()` instead.

**Hook context values** (`hookContext`):
What one write tells its own hooks, limited to the keys its list declares. Never stored, never inherited by a write made inside a hook, and never accepted from MCP.
_Avoid_: hook metadata, write options

**Plugin-owned field write**:
The write a plugin makes to a field it computes and application code is denied — an embedding, say. It is not an application update: it carries that field's columns alone and completes a write the application already made, whose hooks have already run against the caller's real input, so it runs **no** hook. `writePluginOwnedField` on `@opensaas/stack-core/extend` is the whole of it: resolve the field against the config the context carries, split the value through that field's own `splitColumns`, issue one id-scoped `UPDATE` marked with the engine origin. It reaches no field but the one named — enforced, since the caller supplies no column layout — and a list, a field or a value (`undefined`) it cannot make sense of is refused by name. Driving it through `sudo().db` instead re-runs the list's pipeline over a payload naming one field, which recomputes a derived field from input that is not there and destroys it (ADR-0068).
_Avoid_: sudo write, plugin update, escalated update

**Hook-only field**:
A field declared `access: { write: 'hooks' }`. No caller may name it in a create or update payload — `sudo()`, the admin UI, MCP and another list's hook included — and a `ValidationError` names it. Only the list's own list-level and field-level `resolveInput`, and `defaultValue` on create, may set it. `context.unsafe` and `writePluginOwnedField` are unaffected (`docs/topics/hooks-and-computed-fields.md`).
_Avoid_: system field (that is `id`/auto timestamps), write-protected field

**Hook Pipeline**:
The module that runs the transform+validate span of a write — list `resolveInput` → field `resolveInput` → list `validate` → field `validate` → built-in field rules → split multi-column fields — owning that order and the `resolvedData` threading through it. It throws a validation error (never silent) when a validate hook reports via `addValidationError` or a built-in field rule fails, and returns the transformed `resolvedData` on success. A multi-column field (e.g. storage `image()`/`file()` in Keystone-parity mode) is validated under its logical field key BEFORE it is split into its per-part physical columns, so an unrecognised value throws instead of being silently split into null/undefined columns (#789). The Write Pipeline delegates this span to it; side-effect hooks (`beforeOperation`/`afterOperation`), access, writable-field filtering, persistence and Field Visibility stay in the Write Pipeline.
_Avoid_: validation service, input resolver

**In-transaction hooks** (`beforeOperation` / `afterOperation`):
Side-effect hooks that run _inside_ the write's database transaction and roll back with it — for work that must be atomic with the write (typically DB work through the transaction client). They fire once per record written. Nested relation input was removed, so there is only one call shape, so hook parity across shapes is true by construction rather than by machinery.
_Avoid_: operation hooks (ambiguous about the boundary)

**Transaction-boundary hooks** (`beforeTransaction` / `afterTransaction`):
Side-effect hooks that run _outside_ the write's database transaction, for non-transactional work (e.g. external API calls) that must not hold the transaction open. `beforeTransaction` runs before its write; `afterTransaction` runs when the outermost transaction the write participates in settles, and **always** runs — reporting whether that transaction committed or rolled back — so the pair forms a compensation bracket around the atomic write. Like the in-transaction hooks, they fire per list involved in the write — that is exactly one list per write, since nested relation input was removed, and a caller writing several lists does so through **Transaction owner**'s `context.transaction()`, where each write brings its own bracket.
_Avoid_: outer hooks, outbox hooks

**Joined write**:
A `context.db` write that runs inside a transaction it did not open, because the client it was handed exposes no way to open one. Arises both inside an interactive transaction and from a hook writing through the context it was given.
_Avoid_: nested write (nested relation input was removed from the write surface; do not revive that sense here), inner write

**Transaction owner**:
The component that opened the transaction a write participates in, and so the only one that knows when it settles. A joined write's transaction-boundary hooks report the outcome its owner observed.
_Avoid_: transaction opener, transaction root

**Unowned join**:
A joined write with no transaction owner — the stack did not open the enclosing transaction and cannot observe its settle, as when an application manages its own transaction. Its `afterTransaction` reports optimistically at write time, the one case where the outcome is not a fact.
_Avoid_: orphan write, detached write

### Migration & schema generation

**Schema parity**:
The property that the generated contract matches a pre-existing (typically Keystone-generated) database — `prisma db update --dry-run` plans no destructive change, so a project can adopt the stack without a destructive migration. It is the go/no-go gate for every migration phase.
_Avoid_: schema match, clean diff, byte-compatibility

**Keystone-compat mode**:
An opt-in generator setting that makes schema output follow Keystone 6 conventions a migrating project depends on but a greenfield project would not want by default (e.g. non-null text columns defaulting to `""`). Conventions that every project wants are the plain default, not part of this mode.
_Avoid_: legacy mode, compatibility flag, migration mode

### Code generation

**Contract module**:
The TypeScript `defineContract` source the generator emits from `opensaas.config.ts` — the replacement for the generated Prisma schema, and the single declared source of truth for the database's shape. It is **standalone and fully literal**: it imports nothing from the app config, so the builder's purity rules (no env, clock, random, or side effects; no functions, class instances or `Date`) hold by construction rather than by discipline. No PSL is emitted alongside it (`docs/topics/what-generate-writes.md`).
_Avoid_: generated schema, schema.prisma, contract source

**Contract artifacts**:
The `contract.json` + `contract.d.ts` pair that `prisma contract emit` produces from the Contract module. Both are committed and diffable, emission is byte-deterministic, and the type artifact carries what the stack used to derive by hand — read and write field shapes, per-field nullability and codec, the domain-to-column mapping, and the relation graph with cardinality. They are generated: changing them means changing the Contract module and re-emitting.
_Avoid_: contract file, emitted schema, generated types

**Contract remainder**:
The per-list facts the generator writes into the Generated bundle because the Contract artifacts cannot carry them — a computed field's output type, a stored field's TypeScript override of its codec's type, each field's declared dependency set rendered as a type, and whether the list is a singleton. Everything else a list's types need is read from the contract and never re-derived: the generated types declare the remainder and instantiate core's contract-keyed generics with it (`docs/topics/what-generate-writes.md`).
_Avoid_: virtual field types, type overrides, generated types (that names the file, not the content)

**Generated bundle**:
The `.opensaas/` directory the generator emits from `opensaas.config.ts` — `context.ts` (the `getContext`/`config` factory, which constructs the ORM client from the committed `contract.json`), `types.ts`, `lists.ts`, `plugin-types.ts`, `procedures.ts` and `tables.ts` (the emitted dependency-set and unique-constraint tables, `docs/topics/hooks-and-computed-fields.md`, `docs/topics/reading-and-writing-data.md`). It carries no Prisma code: its runtime imports are npm packages plus that one JSON artifact, and its relative imports use explicit `.ts` extensions and never the host app's path aliases. It is erasable TypeScript by contract, so the host's bundler compiles it and plain Node loads it natively (`docs/topics/what-generate-writes.md`); there is no compiled twin. The bundle's own loadability in a given runtime is the stack's concern, while what the app's `opensaas.config` reaches at runtime — and so drags into the load — is the app's.
_Avoid_: generated context, output dir, .opensaas folder, node build, dist build, compiled bundle

### Local development

**Dev database**:
The Postgres the stack itself runs for a project while `opensaas dev` is running — an in-process PGlite behind a socket on a loopback port, persisted under the Generated bundle's directory and reset by deleting it. It is the same database a Test context stands on, started from the same module; every other process reaches it through its socket, never by opening its data directory (`docs/topics/dev-database-and-dev-loop.md`).
_Avoid_: prisma dev, PGlite loop, local Postgres, dev server database

**Database escape**:
Any Postgres the stack does not own, selected by setting `DATABASE_URL`, at which point no Dev database starts. It exists for parity with production or for contention the Dev database cannot produce — CI, a Row lock under load — never because the Dev database lacks a capability (`docs/topics/dev-database-and-dev-loop.md`).
_Avoid_: escape hatch, DATABASE_URL override, external database, real database

### Testing

**Test context**:
A real, fully secured context stood up for a test from a config object — the same engine, tripwire and terminals as production, over an in-process database — rather than a fake of the secured surface. It is the only double the stack offers for `context.db`; there is no in-memory imitation of the surface's guarantees (`docs/topics/dev-database-and-dev-loop.md`).
_Avoid_: mock context, mocked db, fake prisma, mock delegate

**Scenario table**:
A business rule stated as every combination of who acts and which facts hold, each with the one outcome it must have. Rows group combinations for a reader; the table means the combinations, so regrouping its rows changes nothing.
_Avoid_: test matrix, truth table, test plan

**Case**:
One combination of a Scenario table: a person and a value for every fact. A case agrees or disagrees with the table once the app's real code has answered it, and one that could not be run does neither.
_Avoid_: scenario (that is the whole table), example, test case

**Recording middleware**:
A `beforeCompile` registered beside the engine's stamp in a test, capturing each compiled plan so a test can assert on the query the engine built — the merged Access Filter, the widened selection, the Engine stamp, which it reads from the same ambient origin the tripwire reads — without any seam on the secured surface. It observes and passes through; it never rewrites and never skips the tripwire.
_Avoid_: plan spy, query interceptor, test seam

**Escape-only test**:
A test whose guarantee the in-process database cannot exercise — a Row lock under contention, vector search — and which runs only under the Database escape. It skips visibly otherwise; CI always sets the escape, so the PR gate still covers it.
_Avoid_: integration test, CI-only test, real-db test

### Authentication

**Auth lists**:
The user/session/account/verification lists the auth plugin derives from the better-auth config — their keys, table/column maps, and database schema all follow that config, so they can be modelled to match (adopt) pre-existing better-auth tables. Distinct from any application domain User.
_Avoid_: auth tables, auth models, auth schema

**Auth adapter**:
The stack-authored better-auth adapter that drives the Unsafe surface — its ORM lane for what a Collection can express, its typed SQL lane for the rest — so better-auth's flows share the stack's connection and transaction model without ever touching the secured surface. It owns no schema: the Auth lists it reads and writes derive from better-auth's own table definitions, the stack's generator emits them, and the ORM mints their ids (`docs/topics/sign-in.md`).
_Avoid_: prisma adapter, kysely adapter, database adapter, auth storage

**Auth identity**:
The better-auth-owned record of who a session belongs to (the better-auth user). Separate from, and not assumed to be, the application's own domain User; an app links the two itself when it needs to.
_Avoid_: auth user, principal, account

**Auth action**:
An app-owned `'use server'` function that runs an authentication mutation (sign in, sign up, request/perform password reset, social sign-in) by calling better-auth's server API directly against the app's own auth instance. The pre-built auth forms invoke Auth actions passed as props — one prop per concern — instead of the browser calling the `/api/auth/*` endpoints; the auth instance therefore never leaves the server, and the package owns only the form components and the actions' contract types, never the actions themselves.
_Avoid_: auth handler, form action, authClient call

### Procedures

**Procedure**:
A named application action with a description, input and output schemas, the failures it declares, an access rule, the surfaces that expose it, and a `run` function, defined with the generated builder and held in an application-owned registry, never in the config. Its name is its identity on every surface: one HTTP route, and one MCP tool when it exposes `'mcp'`. A host resolves who is calling; nothing in a call supplies a session. `run` sees the secured surface, the session, storage, plugin services and a transaction it may open, and never `sudo`, the Unsafe surface or a way to change who is asking, inside that transaction included. It opens no transaction of its own, and reports an expected outcome by throwing a declared failure, which rolls an open transaction back. A rule that must always hold still belongs in list access or a validate hook, because other surfaces can change the same list (`docs/topics/mcp-and-procedures.md`).
_Avoid_: server action (that is Next's mechanism a procedure can be called from), endpoint, RPC, command

**Access override**:
A rule a procedure declares in place of one operation's or one field's own, in force for that procedure's own `context.db` calls and nothing they set off: hooks, access rules and other procedures keep the list's rules. Not a scoped `sudo`, because every rule not named, validation, hooks and Field Visibility still run (`docs/topics/mcp-and-procedures.md`).
_Avoid_: grant, elevation, scoped sudo

**Actor**:
Who a session says is acting, under the reserved `actor` key: a human (`{ kind: 'human', userId, via: 'web' }`), set by the procedure HTTP host and by the In-process caller, or an agent acting on behalf of a human (`{ kind: 'agent', clientId, onBehalfOf, via: 'mcp' }`), set by the MCP handler from the OAuth client id its session provider verified. An agent's session keeps the user's `userId`, so existing rules scope it as that user. Only a host mints one: core keeps a private record of minted actors and strips any other `actor` value before a session reaches a rule, a hook or a transaction, so no caller, token claim or session provider can choose it, and application code chooses identity only through the `getSession` it gives a host. A minted actor is kept only on a session whose own `userId` it was minted for. The actor is frozen and so is the session a context carries. The MCP handler answers `500` for a session with no verified client id, and `mcpContextSession` builds the same agent session for a context built outside the handler. A session no host built has none, and an absent actor is never read as human: a rule checks positively for the kind it wants. There is no system actor (`docs/topics/mcp-and-procedures.md`).
_Avoid_: principal, caller, user (a user is who an agent acts for, not the actor itself)

**In-process caller**:
The host server code calls procedures through, made with `createServerCaller`: `call(name, input)` runs the same pipeline as the HTTP host, for procedures exposed to `'web'` only, and `context()` gives a server component the context for the same request's session. Neither takes a session; both resolve it from the server on every call with an argument-free `getSession`, and the session carries a human actor. Unlike the other hosts it lets a framework's control flow (`redirect()`, `notFound()`) through (`docs/topics/mcp-and-procedures.md`).
_Avoid_: server action (the Next mechanism that calls it), local client, direct call

### Storage

**Storage provider**:
A backing store for `image()`/`file()` assets — local disk, S3, Vercel Blob, or a custom one — implementing the common provider interface. Each provider ships as its own package so its SDK stays an optional dependency, pulled in only by apps that use it.
_Avoid_: storage backend, storage adapter, uploader

**Provider registry**:
The lookup from a configured provider `type` to the constructor that builds it, which the storage runtime consults instead of a closed `switch`. A host registers the (optional) provider packages it uses, so non-`local` and custom providers are constructable without the runtime depending on every provider's SDK.
_Avoid_: provider switch, provider map, plugin registry

### Rich text

**Rich text feature set**:
The nodes, marks and attribute policies (heading levels, link protocols) a `richText()` field allows. The editor offers exactly these and a write containing anything else is refused; a field that declares none gets the default feature set. It governs writes only — a stored document is never re-checked on read.
_Avoid_: allowlist, extensions, schema, rich text config

### Website & docs

**Stack** (public name):
The product's name in public-site copy and the wordmark, attributed "by OpenSaas". Package names (`@opensaas/stack-*`) and the GitHub org keep their full names; only the public voice shortens.
_Avoid_: OpenSaaS Stack (in site copy), the stack (as a name)

**Guardrails story**:
The site's core narrative: AI coding agents ship features fast but can't be trusted with security, so Stack makes the secure path the only path — access control enforced on every operation is the reason agent-built features can be trusted. Speaks to developers already building with AI agents; names Claude Code as the first-class workflow, not the headline.
_Avoid_: AI story, marketing angle, Claude Code story

**Narrative landing**:
The single public page that tells the Guardrails story as one scroll — pain, turn, proof, how it works, get started. All other public content lives in the docs.
_Avoid_: marketing site, homepage (ambiguous with the docs landing)

**Session switcher**:
The Narrative landing's interactive proof block: one config and one query with the requesting session switchable (anonymous / author / other user), showing rows being scoped and Silent failure happening. Runs on precomputed results and says so — it demonstrates, it does not execute.
_Avoid_: live demo (it isn't one), playground

**Docs quadrants**:
The Diátaxis organization of the docs — Tutorials, How-to guides, Concepts, Reference — where every page has exactly one of those four jobs. Concepts carry this glossary's vocabulary; per-package pages are Reference.
_Avoid_: docs sections, categories

**Flagship tutorial**:
The learning-path tutorial anchoring the Tutorials quadrant: build a small real app by describing features to Claude Code, punctuated by Checkpoints.
_Avoid_: quick start (that's setup), walkthrough

**Checkpoint**:
A canonical config snapshot inside the Flagship tutorial that re-anchors the reader ("your config should now look like this") regardless of what the agent generated along the way — the device that keeps an agent-driven tutorial truthful.
_Avoid_: step, milestone

### Admin UI

**Label field**:
The field a list uses to represent its rows as a single value — resolved by `getLabelFieldName` from `ui.labelField` (when configured and pointing at a declared, non-relationship field) or the fallback order `name` → `title` → `id`. The single source of truth so the field chosen for projection can never drift from the field used for rendering.
_Avoid_: display field, title field, name field (the fallback happens to check a field called `name`, but the concept isn't tied to that key)

**Item label**:
The rendered text for one row, produced by `getItemLabel` reading the Label field off that row and falling back to `id` when the field is missing (e.g. stripped by field-level access). Used anywhere the admin UI shows a row as a reference — relationship cells, dropdown options, page headings.
_Avoid_: display value, row label

**Theme token**:
A named visual variable — a colour, font family, radius, or shadow — that forms the admin UI's single theming contract: components consume only tokens, and every customization layer writes to them.
_Avoid_: CSS variable (the mechanism, not the concept), design variable

**Theme preset**:
A named, curated assignment of values to every Theme token, selectable as a starting point and overridable per token.
_Avoid_: skin, theme (ambiguous with the whole token set)

**Slot**:
A stable, named styling handle on one rendered part of an admin UI component, kept as a compatibility promise so custom styling can target that part without forking the component.
_Avoid_: CSS hook, part, element selector

**Admin chrome**:
The persistent shell the admin UI wraps around list and item content — navigation, page headers, user menu, dashboard framing.
_Avoid_: layout, shell, frame

**Chrome slot**:
The seam through which a host application supplies its own Admin chrome, replacing the built-in sidebar wholesale while the admin keeps ownership of routing, the page shell, and content rendering. Supplied at the mount site, never through config — host navigation is the host's routing, not shared schema, and config cannot carry React icons.
_Avoid_: custom nav, chrome override, sidebar prop

**Nav item**:
One entry in the Admin chrome's sidebar. Built-in items are derived from the config's lists and singletons; host-supplied items are contributed through the Chrome slot's children region and render with the same active state, icon slot, count badge, and Slot contract as built-in ones.
_Avoid_: nav link (that's the component), menu entry, sidebar item

**Filter builder**:
The list view's single query input that turns a typed query into scoped, server-executed filtering. Filter state lives in the URL, so a filtered view is shareable and survives refresh; filtering always runs through the secured context so access control is never bypassed.
_Avoid_: search bar (that's the free-text subset), query builder

**Filter token**:
One parsed unit of a filter query — a field, an operator, and a value — displayed as a removable chip. Tokens combine conjunctively unless they belong to an OR group, a token can be negated or name several values, values with spaces are quoted, numeric/date fields take comparison operators, a to-many relationship takes only a presence test (none, or at least one), and a bare word is free-text search across text-searchable fields. A relationship token can name one exact related record; its chip shows that record's Item label, while the URL carries the id. Text matching is case-insensitive.
_Avoid_: filter chip (the chip is the rendering, not the concept), predicate

**OR group**:
Two or more adjacent Filter tokens of which a row need match only one. An OR group is itself one term of the query's conjunction, so a query reads as `(A or B) and C`. Groups do not nest: a query is an AND of tokens and OR groups, nothing deeper.
_Avoid_: filter group, OR clause, alternatives

**Filter spec**:
A field's self-declared filtering capability: which operators it supports, how a token maps to a Where vocabulary condition, and what the suggestion dropdown may offer for it (enumerated values for closed fields, label search for relationships, structure only for unbounded fields — never data-derived values). A field that can be empty also says what empty means for it. A field without a Filter spec is not filterable and never suggested. A relationship's Filter spec is pure (it cannot itself resolve access control): it emits a relation predicate — a to-one's label match, a to-many's presence test — and the engine's lowering ANDs the related list's `query` access inside it, a denied related list counting as empty, so the "never bypassed" guarantee holds for nested relationship conditions too (issue #749, ADR-0055).
_Avoid_: filter config, operator list

**Preset view**:
A named starting point for a list view, declared in that list's config and offered as a tab. It can depend on the session, so one preset shows each person their own rows; a link to it means that preset, not the sender's rows. Changing any filter leaves the preset and keeps what was on screen.
_Avoid_: saved view, filter tab

**Bulk action**:
An operation applied to an explicitly selected set of rows in a list view. Delete is the only built-in, shown only when the session's access allows it and honouring Silent failure per row; every other bulk action is list-specific, declared in that list's config, and runs server-side with the secured context. Selection is always an explicit set of row ids — accumulated across pages, cleared when the filter changes — never "everything matching the filter".
_Avoid_: batch operation, mass action

**Row action**:
An operation offered on one row of a list view, from that row's menu. Edit, Copy link and Delete are built in; every other row action is list-specific, declared in that list's config, and runs server-side with the secured context. It can depend on the row it is offered on, and it re-checks that row when it runs, so a row the session can no longer reach ends in Silent failure.
_Avoid_: item action, context action, single bulk action

**Cell**:
The list-table rendering of one field's value, resolved through the same priority chain as form field components (per-field override → custom type registry → field-type registry → plain text). Each field type ships its own default cell, so a third-party field's values render correctly in tables without core changes.
_Avoid_: column renderer, formatter

**Relationship table**:
The edit view's rendering of a to-many relationship as a table of the related list's rows. Its columns default to the related list's own column curation (minus the back-reference to the parent), its cells are the related list's Cells, and every edit in it is an operation on the related list — subject to that list's access control, never the parent's. Removing a row disconnects by default; true deletion is an explicit per-relationship opt-in.
_Avoid_: nested table, child table, sub-list

**Inline cell edit**:
Editing a single field of a row directly in a Relationship table cell: commit on Enter or blur, cancel on Escape, applied optimistically and reverted — with the reason shown — when the write comes back as a Silent failure or a validation error. Fields the session cannot write never show the edit affordance.
_Avoid_: in-place edit, quick edit
