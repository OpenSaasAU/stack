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
- A `defaultValue` the stack fills on create is not caller input, so the field's `create` rule does not run over it (#2933). It used to be gated, which refused every create by a session that may not set the field, even though it never named it. `evaluateCreateWhenOmitted: true` still runs the rule when the caller left the field out, default or not. `FieldAccess.allowCreateDefault`, the per-field exemption from the old rule, is removed.
- A hook that copies a caller-supplied value into a denied field cannot launder it: the caller's own key is still gated.

## Amendment (#2299): a clear the session cannot see is a no-op

A caller-supplied `null` on an owning foreign key (`<field>: null` or `<field>Id: null`) is dropped from the write when the stored target fails the session's `query` access on the related list. The rest of the write proceeds and returns as usual, so a hidden edge is indistinguishable from one already null; refusing would tell the session the edge exists. The check costs one reachability query per cleared edge and reuses the one `connect` runs. Hook-introduced clears stay trusted and `sudo()` is unaffected.

## Amendment (#2941): a list's `create` rule sees the caller's input

A list's `create` rule receives `inputData`: a frozen copy of what the caller supplied, taken before defaults and `resolveInput`, for the reason above. The gate stays ahead of the payload's shape checks, so a denied caller learns no field names from them.

Each owning edge is in the copy under its foreign-key column, whichever way it was spelled. A rule reading only one spelling would refuse the other, or, where it compares two missing values, admit it. A rule that reads `inputData` cannot be answered ahead of a request, so what is advertised treats it as it treats a rule that reads the row (ADR-0053).

## Checked by

4 of this ADR's rules are checked by a test or pattern. The rules and their checks are listed under ADR-0075 in [rule-coverage.md](rule-coverage.md).
