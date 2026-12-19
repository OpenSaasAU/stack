# Filter grammar is an AND-only URL contract

The admin UI's filter builder stores its raw query in a URL search param and executes it server-side through the secured context, so the query grammar is a public contract the moment users bookmark or share a filtered view. We deliberately committed v1 to the smallest honest grammar — tokens joined by implicit AND, quoted values for spaces (`name:"Ada Lovelace"`), comparison operators on numeric/date fields (`orders:>5`), bare words as free-text search — and rejected OR, grouping, and negation for now, because every construct we ship must parse identically forever while the rejected ones can all be added later without changing the meaning of any existing URL. Fields participate by declaring a Filter spec on the field builder itself (the same self-contained pattern as `getPrismaType` et al.); a field without one is not filterable, which is also what retires the old hard-coded `type === 'text'` search behaviour.

## Consequences

- The parser must treat unknown syntax as free text, never as an error, so future grammar additions degrade gracefully in old deployments.
- Suggestion UX is structural only (fields, operators, config-enumerated values, relationship label search) — no data-derived value suggestions, so no distinct-values endpoint exists to secure.
- A relationship's Filter spec is pure (no DB access), so its nested condition — a to-one's `is` label match or a to-many's count marker — cannot itself apply the related list's access control. `resolveRelationshipLabelFilters` and `resolveRelationshipCountFilters` (`packages/core/src/access/`) resolve these into access-scoped equivalents (the related list's `query` access ANDed in, or a never-match when denied) before the query runs, so a session can never use a relationship filter token to distinguish parent rows by a related field it cannot itself read (issue #749).

## Amendment — the compilation target is the Where vocabulary (ADR-0055)

[ADR-0055](0055-the-secured-surface-accepts-a-where-vocabulary-the-engine-lowers.md) keeps the grammar frozen exactly as decided above and moves only what it compiles _to_: a value in the secured surface's Where vocabulary, handed to `.where()` and ANDed with the access filter inside the Collection rather than by hand. Three things in the third consequence above no longer hold. A to-one's label match is a `some`, not an `is` (Prisma 8 has no to-one predicate form); a to-many's count marker is gone, and the count comparison **shrinks to presence** — `orders:0` and `orders:>0` filter, any other count degrades to free text under the first consequence's own rule; and `resolveRelationshipLabelFilters`/`resolveRelationshipCountFilters` are deletions, the related list's `query` access now being ANDed inside the `EXISTS` by the engine's lowering. Text `eq` also becomes case-insensitive (`ILIKE`), a meaning change to existing URLs taken deliberately; they still parse identically.

## Amendment — OR groups and negation (ADR-0083)

[ADR-0083](0083-the-filter-grammar-gains-or-groups-and-negation.md) supersedes the AND-only commitment. The claim above that OR, grouping and negation could be added without changing any existing URL did not hold, because those constructs were free text; ADR-0083 takes that break deliberately. The free-text degradation rule and the structural-only suggestions stand.

## Checked by

From [rule-coverage.md](rule-coverage.md).

- The filter parser treats unknown syntax as free text, never as an error: `packages/core/src/filter/filter.test.ts`
- A to-many count filter is presence only (`:0`, `:>0`); any other count degrades to free text: `packages/core/src/filter/filter.test.ts`
