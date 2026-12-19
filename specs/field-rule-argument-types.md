# Field rule and hook argument types without casts

Agent brief for #2768. Read this before you add a cast where the engine calls user code.

## The rule

The public argument types for hooks and field rules stay as they are. They describe what user code gets on a row, and config authors write against them. Engine code calls user functions through those types, with no `as`.

## Hooks

`packages/core/src/hooks/index.ts` calls each hook with an argument object whose shape matches the hook's declared per-operation type. There are no casts: the 24 `as Parameters<…>[0]` casts were redundant once the argument types matched. Field Visibility calls `resolveOutput` through its declared type too.

To add a hook kind, type its arguments as a per-operation union and build each branch exactly. Don't widen it with a cast.

## Field rules and the classifier probe

`FieldAccessControlArgs` is a per-operation union, and `read` and `update` require `item`. The row-independence classifier (ADR-0031, ADR-0044) calls a rule with `item` and `inputData` absent. A rule that reads them throws a `TypeError`, which marks it row-dependent. Filling the gaps with `?? {}` changes that classification (#2654), so the probe has to pass them absent.

`checkFieldAccess` reads the slots through `FieldRuleSlots`, a private type whose `read`, `create` and `update` are declared with method syntax and take the probe's real shape (`item?`, `inputData?`). TypeScript checks method parameters bivariantly, so a `FieldAccess` value is assignable to it without a cast. The engine passes the arguments it has, and the classification is unchanged.

Keep `FieldRuleSlots` private to `field-access.ts`. Its loose shape is for the engine, and public rules keep their strict per-operation types.

## Answers to the issue's questions

- **Per-operation discriminated unions:** hook and rule argument types already are, or are narrowed per slot. No public type changes.
- **Probe typing:** the private method-syntax slot type described above.
- **Breaking change:** none. Configs typed through `Lists.<List>.TypeInfo` see the same types.
