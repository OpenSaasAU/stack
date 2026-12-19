# Core invariants that look like accidents

Status: accepted

These were comments elsewhere in `packages/core` until ADR-0088. Each line describes code that a tidy-up would plausibly break.

## The Unsafe surface's proxy

- A value is treated as a lazy `AsyncIterableResult` only when all five of its members are present, because a `Promise` shares `then`.
- A non-writable, non-configurable own data property is handed back untouched; anything else from a `get` trap is a `TypeError`. The descriptor is read only where the trap would substitute.
- Calls read through `Reflect.get` with the target as receiver, because Prisma's collections have private fields that throw against a proxy receiver.
- Known limit: a thenable's resolved value is not marked, so the connection `ctx.runtime.connection()` resolves to needs its own origin.

## Errors and passwords

- `lib/database-errors.ts`: `origin.ts` imports it, and a runtime import would put the error classes in a cycle with the surfaces that raise them.
- Driver errors: fields other than `kind` are narrowed where read, so one unexpected field loses only that field.
- `comparePassword`'s `false` on error means an error can never act as an authentication bypass.
- `HashedPassword.toJSON` is the redaction point and never returns the hash. `toString`, `valueOf` and `Symbol.toPrimitive` stay unredacted for internal use.

## Access

- Allow-all Access Filters: under `some`, `none`, `is` or `isNot` an empty predicate is an existence test, not allow-all.
- A multi-column part whose name equals its field's name resolves as that field, not as a separate part column.
- `AccessContext` is an interface so consumers can augment it, and its `DB` parameter is unconstrained because the generated `DB` interface has no index signature (ADR-0032).
- Empty filter tokens: a contains-style match on the empty string matches every row (#1509).
- When the emitted dependency table lacks a list the config has, the bundle is older than the config, so that list's set is derived from the config rather than answered empty.

## Contract and fields

- Constraint names over 63 bytes: a primary key is unnamed in Prisma's DDL, so PostgreSQL's `makeObjectName` names it and keeps `_pkey`; a unique is named by Prisma and clipped by `truncate_identifier`, losing `_key`. An adopted `db.indexes` name is clipped too, so the constraint map is keyed by the name the server stores.
- `calendarDay` strings: pg serialises a `Date` in local time, which drifts a day under negative offsets (#621, #1437). An impossible day such as `2025-02-31` degrades to free text in a filter.
- `db.keystoneCompat` gives a non-null text column an implicit `''` default only where the field's create schema accepts both the omission and `''`.
- Required json fields: a bare `z.unknown()` is optional inside `z.object()` (#597, #604). Under Zod 4.4 a union with `z.undefined()` rejects a missing key, so update shapes use `.optional()` (#570).
- `createdAt`'s database default: ADR-0048, #1693.

## Checked by

From [rule-coverage.md](rule-coverage.md).

- `lib/database-errors.ts` imports nothing at runtime: `database-errors-imports-nothing` (pattern)
- A driver error is matched on `kind` alone: `packages/core/src/lib/database-errors.test.ts`
- `comparePassword` returns `false` on a malformed hash or any bcrypt error: `packages/core/src/utils/password.test.ts`
- Only an empty predicate under `every` counts as allow-all when refusing an Access Filter that constrains nothing: `packages/core/src/secured/vacuous-access-filter.test.ts`
- An empty filter token (`role:` or `""`) is skipped before the free-text path: `packages/core/src/filter/filter.test.ts`
- The constraint map is keyed by the name the server stores after clipping to 63 bytes: `packages/core/src/contract/dependencies.test.ts`
- `calendarDay` is a string end to end: `packages/core/src/fields/calendar-day.test.ts`
- A required json field rejects `undefined` and `null` explicitly: `packages/core/src/validation/schema.test.ts`
- `createdAt` keeps a database `now()` default: `packages/cli/tests/contract-equivalence.test.ts`
