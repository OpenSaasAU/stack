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
- `HashedPassword` gives up its hash only when it is converted to a string: `toString`, `valueOf` and `Symbol.toPrimitive` stay unredacted for internal use. `toJSON` and the Node inspect hook print `{ isSet }`, and the hash is a `#private` field, so logging, spreading, cloning or enumerating a row cannot carry it. A TypeScript `private` field would not do, because it is an ordinary property at runtime (#2896).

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
- `createdAt`'s database default: ADR-0048, #1693. It is `clock_timestamp()`, not `now()`, because `now()` is when the transaction started: every row one transaction created would share it, and an order over `createdAt` would tie (#2942).

## Checked by

10 of this ADR's rules are checked by a test or pattern. The rules and their checks are listed under ADR-0098 in [rule-coverage.md](rule-coverage.md).
