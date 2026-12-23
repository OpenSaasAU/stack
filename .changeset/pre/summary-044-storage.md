---
'@opensaas/stack-storage': minor
---

`file()` and `image()` describe their columns through 0.44's contract-shaped field builder. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

**Breaking**

- Uploads are checked against the bytes actually read, and caller-supplied metadata is not trusted. Active content such as HTML and `+xml` is refused by default.
- `acceptedExtensions` is checked against the type the file is stored as, not its filename.
- With no accepted types set, `file()` stores server-executable uploads such as `.php` and `.exe` as inert `.bin` files.
- A custom `StorageProvider` should encode the filename in `getUrl`.

**New**

- `cleanupOnReplace` and `cleanupOnDelete` run only after the write commits, keep a file another row still uses, and a rolled-back write removes its new uploads.
- With `generateUniqueFilenames: false`, a rejected write no longer overwrites the stored file. A provider can add `move(from, to)` to support it.
- `db: { indexFilename: true }` indexes the filename, which speeds up that check on a large list.
- A refused upload shows its reason on the field.
