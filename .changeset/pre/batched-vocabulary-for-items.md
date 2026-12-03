---
'@opensaas/stack-core': minor
---

The Session vocabulary can answer its row-dependent write questions for many stored rows in one read

The engine context gains `_sessionVocabularyForItems(listKey, ids)`, which reads every stored row in a single identity query and resolves each row's vocabulary exactly as `_sessionVocabularyForItem` does. It is internal plumbing, read by `@opensaas/stack-ui`.
