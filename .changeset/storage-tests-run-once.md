---
'@opensaas/stack-storage': patch
'@opensaas/stack-storage-s3': patch
'@opensaas/stack-storage-vercel': patch
'create-opensaas-app': patch
---

The packages' own tests no longer run a second time from the compiled copy in `dist`. Nothing changes for apps.
