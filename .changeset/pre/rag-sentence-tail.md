---
'@opensaas/stack-rag': patch
---

Sentence chunking no longer drops text after the last terminal punctuation mark; an unterminated tail becomes its own sentence.
