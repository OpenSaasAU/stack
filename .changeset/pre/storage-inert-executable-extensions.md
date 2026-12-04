---
'@opensaas/stack-storage': patch
---

`file()` with no `acceptedMimeTypes` or `acceptedExtensions` now stores server-executable uploads (`.php`, `.sh`, `.pl`, `.jar`, `.exe` and similar, by declared type or filename) as inert `application/octet-stream` `.bin`. Naming the exact type in `acceptedMimeTypes` or the extension in `acceptedExtensions` opts in.
