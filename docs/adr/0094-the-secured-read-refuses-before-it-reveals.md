# The secured read refuses before it reveals

Status: accepted

These were comments in `packages/core/src/secured/` until ADR-0088. Each one fixes an order or a refusal that looks arbitrary and is not. ADR-0031 (a predicate cannot name a field the session cannot read), ADR-0041 and ADR-0055 are the background.

**A read resolves access first, and every refusal it makes after that looks the same whether a key is undeclared, read-denied or unusable in that position.**

## Order

- Operation access resolves before the Where vocabulary. Resolution names the offending key, so resolving first would tell a caller with no access that a field exists and is read-gated. `sudo()` skips access, not the vocabulary (#912, #915).
- Plan dispositions are refused on the resolved plan, after operation access, so a denied caller gets the Silent failure and never learns what the read composed.
- A malformed nested predicate is refused whether or not the session may query the related list, so the refusal cannot reveal which lists it may query.
- A refinement naming an undeclared key is refused before omission is decided, so the refusal cannot reveal which relations are readable.
- `orderBy` checks read access before "scalar columns only", so a read-denied relationship and an undeclared key answer alike. A `cursor` key the active `orderBy` does not name gets the undeclared-key refusal for the same reason.

## Fail closed

- An `undefined` condition is refused, not dropped. The Access Filter lowers through the same code, so `{ authorId: session?.userId }` would otherwise match every row for an anonymous caller (#1147).

## Accepted leak

- A read-denied relation is omitted from an include, while an undeclared one is refused. A caller who can read the list can therefore enumerate relation names. Names are configuration, and closing this would mean fetching every denied relation or varying the refusal by session.

## The plan

- `ReadPlan`'s dispositions are a mapped type over `keyof ReadPlan`, and `scope()` is the only path to the collection. Adding a plan member is a compile error until every terminal states whether it applies, refuses or ignores it.
- `forUpdate` is `true` or absent, never `false`, so absence is the only "not composed" state a terminal checks.
- `distinct` and `distinctOn` do not accumulate: a second call is refused rather than replacing the first.
- `distinctOn` must lead the sort (Postgres 42P10). The engine refuses before the database does and compares the leading group as a set.
- `first()` owns its row bound, so `limit` does not apply to it, but `offset(10).first()` is `LIMIT 1 OFFSET 10`.
- `aggregate()` ignores sort, include and projection, and refuses `distinct`, `cursor`, `limit` and `offset`, which would change a count but cannot be expressed beside one.
- `nearest()` refuses `cursor`, `distinct` and `offset`. Distance is the leading order, `distinct` would make `limit` inexact, and the score is recomputed in float64 over a float4 column, so page boundaries could disagree. See the amendment to ADR-0045.
- A combine's count branch takes sort and page from its own branch, never chained after the rows branch's bound.
- A relation that is both reduced (`count`/`combine`) and named in a sibling field's `needs` carries both: the reduction for the caller and real rows for the hook (#1357).
- A refinement's request lives in a module `WeakMap`, so the refinement exposes nothing but its methods.
- The internal builder is typed with the branded `VisibleRow`, so a terminal returning a plain ORM row fails at the builder, not only at the public type (#1386).

## Types

- `get`, `forUpdate` and the composed read appear through mapped types over key unions that are empty where the member does not apply (a non-singleton, a read outside a transaction, a singleton). A conditional over the whole type would stop a generated interface from extending `SecuredList`.

## Lowering

- Dates are encoded as UTC ISO text: Prisma's string timestamp codecs refuse a `Date` from 8.0.0-rc.21, and every stack date column is `timestamptz`.
- Column comparison methods are optional because the ORM offers them by codec trait (`ilike` on text, ordering on orderable columns). An absent method means the operator does not apply.
- When an owner row vanishes between the read and its declared fetch, the hook gets an empty value and the relation is marked scoped-away, so a rule does not read it as "no row".
