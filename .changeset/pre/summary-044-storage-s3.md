---
'@opensaas/stack-storage-s3': minor
---

Works with 0.44's storage package. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

- Object keys come from `path.extname`, and a filename that is not one plain segment is refused.
