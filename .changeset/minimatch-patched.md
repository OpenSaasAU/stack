---
'@opensaas/stack-cli': patch
---

The CLI installs a `minimatch` that has the fixes for five security advisories. It pinned 11.0.10, which ruled every patched version out; it now accepts `^11.0.25`.
