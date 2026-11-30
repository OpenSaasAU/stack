---
'@opensaas/stack-ui': patch
---

`ImageField` and `FileField` now check the field's `maxFileSize`, `acceptedMimeTypes` and `acceptedExtensions` when a file is picked and show a field error, so an oversized file no longer uploads before failing.
