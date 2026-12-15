---
'@opensaas/stack-cli': patch
'create-opensaas-app': patch
---

`opensaas generate` no longer writes narration comments into generated files; each keeps its DO NOT EDIT header and the TSDoc on its exports.
