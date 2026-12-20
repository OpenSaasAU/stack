---
'@opensaas/stack-tiptap': patch
---

The published `.d.ts` files no longer import the editor's CSS, so a type-only import no longer fails to resolve it.
