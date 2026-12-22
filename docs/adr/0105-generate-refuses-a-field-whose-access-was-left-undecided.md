# Generate refuses a field whose access was left undecided

Status: accepted

`opensaas generate` stops on three access mistakes a config shows on its own, naming the list, the field and the fix. Each concerns a field with no rule of its own in a place where one was needed:

1. **The owner relationship.** `update` or `delete` scopes rows to the signed-in user through a to-one relationship, and that relationship has no `create` rule while users may create rows, or no `update` rule while `update` is scoped by it.
2. **A session field.** A field the application added to the user list is named in `sessionFields`, users may update their own row, and the field has no `update` rule.
3. **A computed read.** A field's `needs` names, at any depth, a field with a `read` rule, and it has no `read` rule itself.

Any rule on the field, `() => true` included, is a decision and silences the check.

## Context

Rows and columns are decided separately (ADR-0073), so a correct-looking row rule leaves its columns open. The sample apps and docs carried all of these mistakes and people and agents copied them (#2904, #2926). `ownedBy` (ADR-0104) makes the first easy to avoid, but nothing told an app that wrote the rules by hand.

## Considered options

- **Refuse undecided fields (chosen).** The author answers once, in the config, and the answer is readable afterwards.
- **Warn.** Rejected: a warning in a loop's output is read by nobody, least of all an agent that sees the command succeed.
- **Judge the rules that were written.** Rejected: whether `() => true` is right depends on the application.
- **Deny by default instead of refusing.** Rejected: a changed default fails at runtime, in front of a user.
- **Match the rule's source text.** Rejected: it misses named helpers. Asking the rule for its answer sees through them.

## Consequences

- Finding the first two means running the application's operation rules at generate, with a made-up signed-in user, a made-up row and a context that holds only the session. A rule that throws, reads the database or has not settled in a second is skipped, never refused. So a clean run is not proof of safe rules.
- A list whose own hook guards the owner is refused too, because a hook cannot be read that way. The fix is one line on the field.
- `query` alone does not mark an owner: a message its recipient may read is commonly created by someone else.
- better-auth's own fields are left out of the second check. ADR-0073 already denies the ones better-auth guards, and a user may change the rest, such as `name`.
- The second check lives in the auth plugin's `beforeGenerate`, because only it knows `sessionFields`. It throws before core's checks run, so its refusals are reported first and alone.
- An existing config can stop generating after the upgrade. The migration guide says so.

## Checked by

The rules and their checks are listed under ADR-0105 in [rule-coverage.md](rule-coverage.md).
