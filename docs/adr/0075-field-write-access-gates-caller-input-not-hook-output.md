# Field write access and relationship reachability gate caller input, not hook output

Status: accepted

Field-level `create`/`update` access is evaluated over the keys the caller supplied in `inputData`, including a foreign-key column or multi-column part column mapped back to its owning field. Keys a list-level or field-level `resolveInput` introduces or changes are trusted and persisted. A caller-supplied denied key is refused even if a hook later overwrites or removes it.

The same rule holds for relationship reachability (#1778). The reachability query against the target list's `query` access runs over the edges the caller supplied in `inputData`, in either spelling (`author` or `authorId`), checked against the caller's own value. An edge whose final value a hook introduced or changed is lowered to the foreign key with no reachability query; shape checks still apply. A caller-supplied unreachable target still makes the write return `null` even if a hook overwrote it, and a hook naming a non-existent id surfaces as the foreign-key `DatabaseError`. A `connect` a service passes straight to `context.db` is caller input and stays gated.

## Context

The gate ran over `resolvedData`, after `resolveInput`. A field write-denied to callers therefore could not be set by the list's own `resolveInput`, so the Keystone pattern of a hook-set `createdBy` or `status` was inexpressible and hooks have no `sudo()` (issue #1643).

## Considered options

- **Gate `inputData` keys (chosen).** Gating caller input is what prevents smuggling; hook code is application-authored and trusted.
- **Keep the veto and document it.** Rejected: the pattern stays unexpressible.

## Consequences

- A hook can write any declared field regardless of its field access; `sudo()` is unchanged.
- A `defaultValue` filled on create stays gated as before (`allowCreateDefault` still governs the exemption).
- A hook that copies a caller-supplied value into a denied field cannot launder it: the caller's own key is still gated.

## Amendment (#2299): a clear the session cannot see is a no-op

A caller-supplied `null` on an owning foreign key (`<field>: null` or `<field>Id: null`) is dropped from the write when the stored target fails the session's `query` access on the related list. The rest of the write proceeds and returns as usual, so a hidden edge is indistinguishable from one already null; refusing would tell the session the edge exists. The check costs one reachability query per cleared edge and reuses the one `connect` runs. Hook-introduced clears stay trusted and `sudo()` is unaffected.

## Checked by

From [rule-coverage.md](rule-coverage.md).

- Field write access is checked over the keys the caller supplied, and keys a `resolveInput` hook introduced are trusted: `packages/core/src/access/field-access.test.ts`
- Relationship reachability runs over caller-supplied edges only; a hook-introduced edge is lowered to the foreign key with no reachability query: `packages/core/src/context/hook-edge-reachability.test.ts`
- A caller's `null` on an owning foreign key whose stored target it cannot query is dropped and the write proceeds: `packages/core/src/context/hidden-edge-clear.test.ts`
