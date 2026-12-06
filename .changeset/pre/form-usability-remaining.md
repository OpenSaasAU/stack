---
'@opensaas/stack-core': patch
'@opensaas/stack-ui': patch
---

Form usability: whitespace-only required text is refused, a missing required password says "is required", a foreign-key violation no longer reads "The database refused this operation", `select({ ui: { displayMode: 'segmented-control' | 'radio' } })` renders its options, a non-image dropped on an image field says so, required passwords are marked before "Set Password", the error banner drops the "Validation failed:" prefix and the repeat of field errors, and `bigInt` defaults show on create forms.
