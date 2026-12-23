---
'@opensaas/stack-storage': patch
'@opensaas/stack-storage-s3': patch
'@opensaas/stack-storage-vercel': patch
---

Encode stored filenames in URLs, so stable names with spaces, `#`, `?` or `%` upload and load. A custom `StorageProvider` should encode the name in `getUrl` too
