---
'@opensaas/stack-storage': minor
---

`file()` and `image()` describe their columns through 0.44's contract-shaped field builder. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

- Uploads are checked against the bytes actually read, active content such as HTML and `+xml` is refused by default, and caller-supplied metadata is not trusted.
- `cleanupOnReplace` and `cleanupOnDelete` run only after the write commits, and a rolled-back write removes its new uploads.
