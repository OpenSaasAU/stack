# Access rules

Read this before you change `packages/core/src/access`, `secured`, `config/owned-by.ts` or `validation/access-rules.ts`. How an app writes a rule is in `docs/content/concepts/access-control.md`. The rules and what checks each one are in [rule-coverage.md](../adr/rule-coverage.md), under this page's path.

## Two passes

- The Access Filter runs before the query and scopes rows. Field Visibility runs after it and removes fields. They cannot be merged: a field rule reads the fetched row.
- An operation rule returns a boolean or a filter. A field rule returns a boolean only. Any other value throws, because a filter there once granted the whole field.
- `checkFieldAccess` is the only field evaluator, for reads and writes. A second one would drift.
- A list with no rule for an operation is closed. A field with no rule is open.
- When the engine cannot work out a scope, it throws or denies. An include past the depth cap once returned every row, unfiltered.
- Field Visibility has no depth cap: whatever the read fetched is filtered.
- An access filter that limits nothing is refused. An empty filter under `every` limits nothing. Under `some`, `none`, `is` or `isNot` it asks whether a row exists, so it is allowed.

## What a field rule is given

A `read` rule runs on the fetched row, so a relation may be missing. Its answer must not depend on what the caller asked for.

- A rule that reaches for a Withheld key is denied, whatever it returns. The guard's own record decides, so a rule that catches its error is still denied.
- Withheld means one of these: the read never named the relation, the caller narrowed it, only a count arrived, or the related list hid the to-one. An empty foreign key's `null` and a whole relation's `[]` are real answers.
- On the inverse side of a one-to-one, no column tells "none" from "hidden". It is withheld whenever the related list can hide a row.
- Listing the row's keys denies while anything is withheld, because a copy would lose the gap. On a related row it does not.
- Writing through the row denies and changes nothing, at every depth. The next rule reads the same row.
- After a reach, only the `TypeError` it causes becomes a denial. Any other error is the rule's own bug and is thrown. A `DataCloneError` always denies, because the guard causes it.
- `update` and `delete` rules get the same guard, on a row with no relations at all.
- Do not fetch the whole relation for the rule. One wide relation took 1.1 GB of memory.
- Keep `checkRowRead` synchronous when there is no rule. It runs for every field of every row, and a promise there made `sudo()` reads 10% slower.

A rule reads related rows as the session, so finding nothing proves nothing. Three shapes are safe: grant on a row the session can see, keep the fact in a column that can only rise, or ask through `elevate(context)`.

The guard misses three things: `util.inspect`, a class instance such as a `Decimal`, and a read after the rule has settled.

## The order of refusals

- Check the list's `query` access first. A denied caller gets the empty answer even for a bad query, and never learns which fields exist.
- Check every key in a refinement or a nested filter before looking at access to that relation. Otherwise a bad key throws only for people who may read it, which tells everyone who may.
- A read-denied relation is left out of an include, and an undeclared one is refused. This shows that the relation exists, which we accept.
- In `where`, `orderBy` and `distinct`, a read-denied key and an undeclared one give the same error. Check read access before "scalar columns only".
- Each Terminal says whether it applies, refuses or ignores every part of a `ReadPlan`. A new part does not compile until each one has answered.
- `aggregate()` refuses `limit`, `offset`, `cursor` and `distinct`, because each would change a count and none can be applied to one. `nearest()` refuses the last three: distance is its order. `first()` honours `offset` and ignores `limit`.
- Lower a date to UTC ISO text. Prisma refuses a `Date`.

## The Session vocabulary

This is what a session may be told about a list before it asks. It decides what is shown, never what is allowed.

- Keep the three answers: allow, deny and row-dependent. Each consumer treats row-dependent differently: the admin keeps the control, an include fetches, and `where` refuses.
- A rule that throws answers deny, and is logged. The framework's own control flow, such as `redirect()`, passes through.
- A consumer holding a row passes its id. Its own copy has columns stripped, so it could answer differently from the write.
- Answers are kept per context. A successful write clears them before any hook can ask again, and so does a commit. `rawOpensaasContext` keeps none, because it outlives every change.
- The admin never calls an access rule itself.

## Who writes the rules

- A plugin never sets operation access on a list it did not create. It would replace the app's rules without a word. A list it creates ships closed, and the app opens it through the plugin's own options.
- `ownedBy` fills only the slots the app left empty. It sets the owner before the list's own `resolveInput`, so that hook can see it.
- Ids are compared as text, so a session holding `'7'` owns row 7.
- Generate refuses a field whose access was never decided. Any rule on the field, `() => true` included, counts as a decision.
- Generate asks the app's rules and skips one that throws or needs the database. A clean run does not prove that the rules are safe.

## Not decided

- MCP still works out its own answers with the same classifiers, not through the Session vocabulary.

## Replaces

The full text of each record is in Git history:

- [ADR-0001](https://github.com/OpenSaasAU/stack/blob/59dc97f961dcb21a9c999c46ba830d4c47cbbf3a/docs/adr/0001-access-control-is-a-two-phase-read.md): why a read has two passes
- [ADR-0013](https://github.com/OpenSaasAU/stack/blob/59dc97f961dcb21a9c999c46ba830d4c47cbbf3a/docs/adr/0013-access-control-belongs-to-the-application-not-plugins.md): plugins never set access
- [ADR-0022](https://github.com/OpenSaasAU/stack/blob/59dc97f961dcb21a9c999c46ba830d4c47cbbf3a/docs/adr/0022-access-control-fails-closed-when-it-cannot-scope.md): deny when a scope cannot be computed
- [ADR-0030](https://github.com/OpenSaasAU/stack/blob/59dc97f961dcb21a9c999c46ba830d4c47cbbf3a/docs/adr/0030-field-level-access-fails-closed-on-a-non-boolean-result.md): a field rule returns a boolean
- [ADR-0082](https://github.com/OpenSaasAU/stack/blob/59dc97f961dcb21a9c999c46ba830d4c47cbbf3a/docs/adr/0082-a-read-rule-that-reaches-for-a-withheld-key-denies.md): relations a rule was not given
- [ADR-0084](https://github.com/OpenSaasAU/stack/blob/59dc97f961dcb21a9c999c46ba830d4c47cbbf3a/docs/adr/0084-one-session-vocabulary-answers-what-a-session-may-be-told-about-a-list.md): the Session vocabulary
- [ADR-0094](https://github.com/OpenSaasAU/stack/blob/59dc97f961dcb21a9c999c46ba830d4c47cbbf3a/docs/adr/0094-the-secured-read-refuses-before-it-reveals.md): the order of refusals
- [ADR-0104](https://github.com/OpenSaasAU/stack/blob/59dc97f961dcb21a9c999c46ba830d4c47cbbf3a/docs/adr/0104-a-list-says-who-owns-its-rows-and-the-stack-writes-the-rules.md): `ownedBy`
- [ADR-0105](https://github.com/OpenSaasAU/stack/blob/59dc97f961dcb21a9c999c46ba830d4c47cbbf3a/docs/adr/0105-generate-refuses-a-field-whose-access-was-left-undecided.md): what generate refuses
- [ADR-0098](https://github.com/OpenSaasAU/stack/blob/a437825691e8c29ebab0431b87f4d901574c43c8/docs/adr/0098-core-invariants-that-look-like-accidents.md): empty filters
