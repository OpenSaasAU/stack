# Storage Package

File and image upload field types with pluggable storage providers for Stack.

## Overview

The storage package provides:

- **File Upload Fields** - Generic file uploads with metadata storage
- **Image Upload Fields** - Image uploads with automatic transformations
- **Multiple Storage Backends** - Local filesystem, AWS S3, Vercel Blob, and more
- **Automatic Image Optimization** - Server-side image transformations with sharp
- **Type-Safe Metadata** - JSON-backed metadata storage in your database
- **Flexible Validation** - File size, MIME type, and extension validation

## Installation

```bash
pnpm add @opensaas/stack-storage sharp
```

For S3 storage:

```bash
pnpm add @opensaas/stack-storage-s3
```

For Vercel Blob storage:

```bash
pnpm add @opensaas/stack-storage-vercel
```

## Quick Start

### 1. Configure Storage Providers

```typescript
// opensaas.config.ts
import { config, list } from '@opensaas/stack-core'
import { localStorage } from '@opensaas/stack-storage'
import { file, image } from '@opensaas/stack-storage/fields'

export default config({
  db: { provider: 'postgresql' },
  storage: {
    documents: localStorage({
      uploadDir: './public/uploads/documents',
      serveUrl: '/uploads/documents',
    }),
  },
  lists: {
    User: list({
      fields: {
        avatar: image({
          storage: 'documents',
          transformations: {
            thumbnail: { width: 100, height: 100, fit: 'cover' },
            profile: { width: 400, height: 400, fit: 'cover' },
          },
          validation: {
            maxFileSize: 5 * 1024 * 1024, // 5MB
            acceptedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
          },
        }),
      },
    }),
  },
})
```

### 2. Use in Admin UI

File and image fields work automatically in the admin UI. The fields appear in forms with drag-and-drop upload interfaces.

There is no upload route to write. Saving the form uploads the file through the field, under the list's own `create` and `update` access.

## Field Types

### File Field

Generic file uploads that store metadata as JSON:

```typescript
import { file } from '@opensaas/stack-storage/fields'

fields: {
  resume: file({
    storage: 'documents',
    validation: {
      maxFileSize: 10 * 1024 * 1024, // 10MB
      acceptedMimeTypes: ['application/pdf'],
      acceptedExtensions: ['.pdf'],
    },
  }),
}
```

### Image Field

Image uploads with automatic transformations:

```typescript
import { image } from '@opensaas/stack-storage/fields'

fields: {
  avatar: image({
    storage: 'avatars',
    transformations: {
      thumbnail: {
        width: 100,
        height: 100,
        fit: 'cover',
        format: 'webp',
        quality: 80,
      },
      large: {
        width: 1200,
        height: 1200,
        fit: 'inside',
        format: 'jpeg',
        quality: 90,
      },
    },
    validation: {
      maxFileSize: 5 * 1024 * 1024,
      acceptedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    },
  }),
}
```

## Storage Providers

### Local Filesystem

Store files on the local filesystem:

```typescript
import { localStorage } from '@opensaas/stack-storage'

storage: {
  documents: localStorage({
    uploadDir: './public/uploads/documents',
    serveUrl: '/uploads/documents',
    generateUniqueFilenames: true, // default
  }),
}
```

**Best for:** Development, small deployments, or when files need to be served from the same server.

### AWS S3

Store files in Amazon S3 or S3-compatible services:

```typescript
import { s3Storage } from '@opensaas/stack-storage-s3'

storage: {
  avatars: s3Storage({
    bucket: 'my-bucket',
    region: 'us-east-1',
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    pathPrefix: 'avatars', // optional
    acl: 'public-read', // default: 'private'
    customDomain: 'https://cdn.example.com', // optional
  }),
}
```

**Best for:** Production deployments, scalable storage, CDN integration.

### Vercel Blob

Store files in Vercel Blob storage:

```typescript
import { vercelBlobStorage } from '@opensaas/stack-storage-vercel'

storage: {
  images: vercelBlobStorage({
    token: process.env.BLOB_READ_WRITE_TOKEN,
    pathPrefix: 'images',
    public: true, // default
    cacheControlMaxAge: 31536000, // seconds
  }),
}
```

With Vercel OIDC federation enabled, no static token is needed — pass the blob
store id instead (or set the `BLOB_STORE_ID` environment variable):

```typescript
storage: {
  images: vercelBlobStorage({
    storeId: process.env.BLOB_STORE_ID, // OIDC auth via VERCEL_OIDC_TOKEN
    pathPrefix: 'images',
  }),
}
```

Auth options: `token` (static read-write token; wins when set), `storeId` and
`oidcToken` (OIDC auth; override `BLOB_STORE_ID` / `VERCEL_OIDC_TOKEN`). When
none are set, the SDK falls back to `BLOB_READ_WRITE_TOKEN`.

**Best for:** Vercel deployments, automatic CDN distribution, simplified setup.

Set `public: false` to upload private blobs instead of public ones. Private blobs are not fetchable via their plain URL — `download()` and `getSignedUrl()` read them through `@vercel/blob`'s authorized read path instead:

```typescript
storage: {
  documents: vercelBlobStorage({
    token: process.env.BLOB_READ_WRITE_TOKEN,
    pathPrefix: 'documents',
    public: false,
  }),
}
```

The filename is kept exactly as uploaded, and `url` is the encoded form: `My Photo #1.jpg` is
stored under that name and served at `/uploads/My%20Photo%20%231.jpg`. Next.js decodes a route's
`params` once, so a file route passes `filename` straight to the provider.

With `generateUniqueFilenames: false` on any provider, stable names are per-key, not per-row. A
`file()`/`image()` upload whose key another row of the same list already stores is refused with a
`ValidationError` ("a file with this name already belongs to another item"), and cleanup (rollback,
`cleanupOnReplace`, `cleanupOnDelete`) skips a file another row still references. A row replacing
its own file is unaffected. The database answers the check without
loading rows, by scanning the list's table. On a list of many thousands of rows, set
`db: { indexFilename: true }` on the field to give the check an index. It works for both column
layouts, and costs a migration and slightly slower writes. A single-column field must keep the
default `jsonb` type, and generate refuses any other `db.nativeType` with it. The check covers one field of one list, and is not atomic against two concurrent
uploads of the same new name. It does not cross access boundaries or fields: an
anonymous upload to one list's field can overwrite a same-named file another list's
admin-only row points at, and deleting the public row removes the file the private row
still references. Keep stable filenames to fields that share an access boundary.

The Blob API rejects uploads to an existing pathname unless `allowOverwrite` is
sent. With `generateUniqueFilenames: false` (stable filenames), `allowOverwrite`
defaults to `true` since re-uploading to the same pathname is the expected
replace workflow (e.g. a field configured with `cleanupOnReplace`). With
generated filenames, collisions aren't expected, so it's left at the API's
default of rejecting overwrites. Set `allowOverwrite` explicitly to override
either default:

```typescript
storage: {
  avatars: vercelBlobStorage({
    token: process.env.BLOB_READ_WRITE_TOKEN,
    generateUniqueFilenames: false,
    allowOverwrite: false, // restore reject-on-overwrite even with stable names
  }),
}
```

## Image Transformations

Automatically generate multiple image variants with different sizes and formats:

```typescript
avatar: image({
  storage: 'avatars',
  transformations: {
    thumbnail: {
      width: 100,
      height: 100,
      fit: 'cover', // crop to fill
      format: 'webp',
      quality: 80,
    },
    medium: {
      width: 400,
      height: 400,
      fit: 'cover',
      format: 'webp',
    },
    large: {
      width: 1200,
      height: 1200,
      fit: 'inside', // scale to fit within bounds
      format: 'jpeg',
      quality: 90,
    },
  },
})
```

### Fit Modes

- **`cover`** - Crop to fill dimensions (default)
- **`contain`** - Scale to fit within dimensions (letterbox)
- **`fill`** - Stretch to fill dimensions
- **`inside`** - Scale down to fit within dimensions
- **`outside`** - Scale up to cover dimensions

### Supported Formats

- `jpeg`
- `png`
- `webp` (recommended for web)
- `avif` (modern, best compression)

## Validation

Control what files can be uploaded:

```typescript
file({
  storage: 'documents',
  validation: {
    maxFileSize: 10 * 1024 * 1024, // 10MB in bytes
    maxPixels: 50_000_000, // image() only: width × height cap (default 50 megapixels)
    acceptedMimeTypes: ['application/pdf', 'application/msword'],
    acceptedExtensions: ['.pdf', '.doc', '.docx'],
  },
})
```

### Uploads over 1 MB

Uploads from the admin go through a Next.js server action, whose body limit defaults to 1 MB. Set `experimental.serverActions.bodySizeLimit` in `next.config.js` to at least your largest `maxFileSize`:

```javascript
// next.config.js
const nextConfig = {
  experimental: {
    serverActions: { bodySizeLimit: '12mb' },
  },
}
export default nextConfig
```

The admin's `ImageField` and `FileField` also check `maxFileSize`, `acceptedMimeTypes` and `acceptedExtensions` in the browser and show a field error before anything is sent; the server check still applies.

## Metadata Storage

By default a `file()` or `image()` field is one `jsonb` column, named after the
field, holding the whole metadata object. So a `User` with `avatar: image()` and
`resume: file()` emits `avatar jsonb` and `resume jsonb`, nullable unless
`db: { isNullable: false }` says otherwise.

Multi-column mode is the alternative, for adopting a live Keystone database in
place: the field maps onto Keystone's existing per-part columns (seven for an
image, three for a file) and assembles them into one metadata value on read.

Multi-column `image()` cannot be combined with `transformations`: there is no column to store the generated variants, so the field throws when built. Use the default single-`jsonb` backing if you need transformations.

### File Metadata

```typescript
{
  filename: "1234567890-abc123.pdf",
  originalFilename: "resume.pdf",
  url: "https://bucket.s3.amazonaws.com/...",
  mimeType: "application/pdf",
  size: 245678,
  uploadedAt: "2025-10-31T12:00:00Z",
  storageProvider: "documents",
  metadata: { /* custom metadata */ }
}
```

### Image Metadata

Extends `FileMetadata` with image-specific fields:

```typescript
{
  filename: "1234567890-abc123.jpg",
  originalFilename: "avatar.jpg",
  url: "https://bucket.s3.amazonaws.com/...",
  mimeType: "image/jpeg",
  size: 123456,
  width: 1200,
  height: 800,
  uploadedAt: "2025-10-31T12:00:00Z",
  storageProvider: "avatars",
  transformations: {
    thumbnail: {
      url: "https://...",
      width: 100,
      height: 100,
      size: 5678
    },
    large: {
      url: "https://...",
      width: 1200,
      height: 1200,
      size: 98765
    }
  }
}
```

## Runtime Utilities

### Upload Helpers

```typescript
import { uploadFile, uploadImage, deleteFile, deleteImage } from '@opensaas/stack-storage/runtime'

// Upload file
const metadata = await uploadFile(
  config,
  'documents',
  { file, buffer },
  {
    validation: { maxFileSize: 10 * 1024 * 1024 },
  },
)

// Upload image with transformations
const imageMetadata = await uploadImage(
  config,
  'avatars',
  { file, buffer },
  {
    validation: { maxFileSize: 5 * 1024 * 1024 },
    transformations: {
      thumbnail: { width: 100, height: 100, fit: 'cover' },
    },
  },
)

// Delete file
await deleteFile(config, 'documents', metadata.filename)

// Delete image (includes all transformations)
await deleteImage(config, imageMetadata)
```

### Validation Utilities

```typescript
import { validateFile, formatFileSize, getMimeType } from '@opensaas/stack-storage'

const validation = validateFile(
  { size: file.size, name: file.name, type: file.type },
  { maxFileSize: 10 * 1024 * 1024, acceptedMimeTypes: ['application/pdf'] },
)

if (!validation.valid) {
  console.error(validation.error)
}

// Format file sizes
formatFileSize(1024) // "1 KB"
formatFileSize(1048576) // "1 MB"

// Get MIME type from filename
getMimeType('document.pdf') // "application/pdf"
```

### Parse FormData

```typescript
import { parseFileFromFormData } from '@opensaas/stack-storage/runtime'

const fileData = await parseFileFromFormData(formData, 'file')
if (fileData) {
  const { file, buffer } = fileData
  // Upload file...
}
```

### Uploads outside a field

Most apps never need this: a file that belongs to a row goes through the field. Write a route only for a file no field holds, such as an import that a job reads later. A metadata value the route returns cannot be saved into a `file()` or `image()` field, because a write may only carry metadata the row already owns.

A route is a public endpoint, so it checks the session itself, and it names the storage provider and any transformations on the server. `getServerContext()` is the context for the signed-in person, from [`lib/server.ts`](/docs/reference/context-api).

```typescript
// app/api/imports/route.ts
import { NextRequest, NextResponse } from 'next/server.js'
import { parseFileFromFormData, uploadFile } from '@opensaas/stack-storage/runtime'
import config from '@/opensaas.config'
import { getServerContext } from '@/lib/server'

export async function POST(request: NextRequest) {
  const context = await getServerContext()
  if (!context.session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const fileData = await parseFileFromFormData(await request.formData(), 'file')
  if (!fileData) {
    return NextResponse.json({ error: 'No file provided' }, { status: 400 })
  }

  try {
    const metadata = await uploadFile(config, 'documents', fileData, {
      validation: { maxFileSize: 10 * 1024 * 1024, acceptedMimeTypes: ['text/csv'] },
    })
    return NextResponse.json({ filename: metadata.filename })
  } catch (error) {
    console.error('Upload error:', error)
    return NextResponse.json({ error: 'Upload failed' }, { status: 400 })
  }
}
```

## Custom Storage Providers

Implement the `StorageProvider` interface to create custom storage backends:

```typescript
import type { StorageProvider, UploadOptions, UploadResult } from '@opensaas/stack-storage'

export class CustomStorageProvider implements StorageProvider {
  async upload(
    file: Buffer | Uint8Array,
    filename: string,
    options?: UploadOptions,
  ): Promise<UploadResult> {
    // Your upload logic
    return {
      filename: 'generated-filename.jpg',
      url: `https://your-cdn.com/${encodeURIComponent(filename)}`,
      size: file.length,
      contentType: options?.contentType || 'application/octet-stream',
    }
  }

  async download(filename: string): Promise<Buffer> {
    // Your download logic
  }

  async delete(filename: string): Promise<void> {
    // Your delete logic — must be idempotent (see below)
  }

  getUrl(filename: string): string {
    return `https://your-cdn.com/${encodeURIComponent(filename)}`
  }

  async getSignedUrl(filename: string, expiresIn?: number): Promise<string> {
    // Optional: signed URLs for private files
  }
}
```

### `delete()` is idempotent

`StorageProvider.delete()` must resolve without error when the given filename
doesn't exist in the backing store — treat a missing file as an already-deleted
file, not a failure. Only propagate errors that aren't about existence
(permissions, network failures, etc.). This lets callers (e.g.
`cleanupOnDelete`/`cleanupOnReplace` field hooks) delete unconditionally
without first checking whether the file is still there.

The built-in providers follow this contract:

- **Local**: `delete()` swallows `ENOENT` (file already gone); other
  filesystem errors still propagate.
- **Vercel Blob**: `delete()` swallows `BlobNotFoundError`; other SDK errors
  still propagate.

## Common Patterns

### Multiple Storage Providers

Use different storage providers for different file types:

```typescript
storage: {
  avatars: s3Storage({
    bucket: 'user-avatars',
    region: 'us-east-1',
    acl: 'public-read',
  }),
  documents: localStorage({
    uploadDir: './private/documents',
    serveUrl: '/api/files',
  }),
  videos: vercelBlobStorage({
    token: process.env.BLOB_TOKEN,
    pathPrefix: 'videos',
  }),
}
```

### Private Files

Serve files through a route of your own that checks the session. The route also owns two things a provider does not do for you: refusing a name that is not a bare filename, and encoding the name before it goes into a header. `getServerContext()` is the context for the signed-in person, from [`lib/server.ts`](/docs/reference/context-api).

```typescript
// app/api/files/[filename]/route.ts
import path from 'node:path'
import { NextRequest, NextResponse } from 'next/server.js'
import { createStorageProvider } from '@opensaas/stack-storage/runtime'
import config from '@/opensaas.config'
import { getServerContext } from '@/lib/server'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ filename: string }> },
) {
  const context = await getServerContext()
  if (!context.session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { filename } = await params
  if (path.basename(filename) !== filename) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  const provider = createStorageProvider(config, 'documents')
  try {
    const buffer = await provider.download(filename)
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
      },
    })
  } catch {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }
}
```

A session check says who is asking, not whether the file is theirs, so add the ownership check your app needs. Better still, serve uploads from a separate origin (a distinct subdomain, or the S3 or Vercel Blob URL), so a type you chose to accept, such as `text/html`, can never run with your app's cookies.

### Environment-Specific Storage

Use different storage providers for development and production:

```typescript
import { config, list } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'
import { localStorage } from '@opensaas/stack-storage'
import { s3Storage } from '@opensaas/stack-storage-s3'

const storage =
  process.env.NODE_ENV === 'production'
    ? {
        avatars: s3Storage({
          bucket: process.env.AWS_BUCKET!,
          region: process.env.AWS_REGION!,
        }),
      }
    : {
        avatars: localStorage({
          uploadDir: './public/uploads',
          serveUrl: '/uploads',
        }),
      }

export default config({
  db: { provider: 'postgresql' },
  storage,
  lists: {
    User: list({ fields: { name: text() } }),
  },
})
```

Import `localStorage` explicitly even in an abbreviated sample. Without the
import the name resolves to the browser's `Window.localStorage`, which type-checks
as a call and then fails at runtime.

## Security

What the package enforces:

- **The effective type is checked, not the claim.** `acceptedMimeTypes` is compared with the declared type for `file()` (or the type looked up from the filename when none is declared), and with the type sharp reads from the bytes for `image()`. The stored extension and the provider's content type follow that type, never the client's filename.
- **Active content is refused by default.** `text/html`, `image/svg+xml`, `application/xhtml+xml`, `text/xml`, `application/xml`, `text/xsl`, every `+xml` type and the JavaScript types are refused unless the field's `acceptedMimeTypes` names the exact type, including on a field with no `validation` at all.
- **A declared type a browser would sniff becomes inert.** One that does not parse as `type/subtype`, or is `unknown/unknown`, `application/unknown` or `*/*`, is stored as `application/octet-stream` under `.bin`. No field can opt in to it, and `acceptedExtensions` never admits `application/octet-stream`.
- **`file()` does not read the bytes.** A false declaration produces a correctly typed, inert file. When a field accepts only some types, check the bytes yourself in the list's `resolveInput` hook, which runs before the upload.
- **An upload runs under the list's own access.** It happens in the field's `resolveInput` hook, so `create` and `update` access gate it and there is no upload endpoint to secure.
- **Metadata is trusted only when it is already the row's own.** A write carrying `FileMetadata` or `ImageMetadata` must equal the row's stored value, or run under `sudo()`. Otherwise a session could point a later cleanup at another row's file.
- **Cleanup uses the field's configured provider**, never the `storageProvider` a stored value names.
- **Providers refuse names that are not a single plain segment**: anything containing `/`, `\` or NUL, or equal to `.` or `..`. The local provider also resolves every name inside `uploadDir`.

What it leaves to you:

- **There is no default size limit.** Set `validation.maxFileSize`.
- **A public `uploadDir` has no read access control.** Anyone with the URL can read the file. Put private files behind a [route of your own](#private-files) or signed URLs.
- **An upload is not atomic with the write.** The file is stored before the transaction commits. When the write is refused or rolled back, the field deletes the upload afterwards, and keeps the old file. An orphaned file is left only when that delete fails or the process stops first.

## Next Steps

- [Storage Setup Guide](/docs/how-to/storage) - Detailed setup instructions for all storage providers
- [Custom Fields Guide](/docs/how-to/custom-fields) - Learn about creating custom field types
- [Hooks System](/docs/concepts/hooks) - Add custom behavior to file uploads
