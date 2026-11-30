# @opensaas/stack-storage

File and image upload field types with pluggable storage providers for OpenSaas Stack.

## Features

- 📁 **File Upload Field** - Generic file uploads with metadata storage
- 🖼️ **Image Upload Field** - Image uploads with automatic transformations
- 🔌 **Pluggable Storage** - Multiple named storage providers (local, S3, Vercel Blob)
- 🎨 **Image Transformations** - Automatic thumbnail/variant generation with sharp
- ✅ **Validation** - File size, MIME type, and extension validation
- 📦 **JSON Storage** - Metadata stored as JSON in your database
- 🎯 **Type-Safe** - Full TypeScript support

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

## Basic Usage

### 1. Configure Storage Providers

```typescript
// opensaas.config.ts
import { config, list } from '@opensaas/stack-core'
import { localStorage } from '@opensaas/stack-storage'
import { s3Storage } from '@opensaas/stack-storage-s3'
import { file, image } from '@opensaas/stack-storage/fields'

export default config({
  storage: {
    // Local filesystem storage
    documents: localStorage({
      uploadDir: './public/uploads/documents',
      serveUrl: '/uploads/documents',
    }),

    // S3 storage for images
    avatars: s3Storage({
      bucket: 'my-avatars',
      region: 'us-east-1',
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    }),
  },

  lists: {
    User: list({
      fields: {
        // Image field with transformations
        avatar: image({
          storage: 'avatars',
          transformations: {
            thumbnail: { width: 100, height: 100, fit: 'cover' },
            profile: { width: 400, height: 400, fit: 'cover' },
          },
          validation: {
            maxFileSize: 5 * 1024 * 1024, // 5MB
            acceptedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
          },
        }),

        // File field
        resume: file({
          storage: 'documents',
          validation: {
            maxFileSize: 10 * 1024 * 1024, // 10MB
            acceptedMimeTypes: ['application/pdf'],
          },
        }),
      },
    }),
  },
})
```

### 2. Create Upload API Route

```typescript
// app/api/upload/route.ts
import { NextRequest, NextResponse } from 'next/server.js'
import config from '@/opensaas.config'
import { uploadFile, uploadImage, parseFileFromFormData } from '@opensaas/stack-storage/runtime'

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData()
    const storageProvider = String(formData.get('storage') ?? '')
    const fieldType = formData.get('fieldType') === 'image' ? 'image' : 'file'

    // Parse file from FormData
    const fileData = await parseFileFromFormData(formData, 'file')
    if (!fileData) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    }

    // Upload based on field type
    if (fieldType === 'image') {
      // Get transformations from config if needed
      const metadata = await uploadImage(config, storageProvider, fileData, {
        validation: {
          maxFileSize: 5 * 1024 * 1024,
          acceptedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
        },
        transformations: {
          thumbnail: { width: 100, height: 100, fit: 'cover' },
        },
      })
      return NextResponse.json(metadata)
    } else {
      const metadata = await uploadFile(config, storageProvider, fileData, {
        validation: {
          maxFileSize: 10 * 1024 * 1024,
        },
      })
      return NextResponse.json(metadata)
    }
  } catch (error) {
    console.error('Upload error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Upload failed' },
      { status: 500 },
    )
  }
}
```

### 3. Use in Admin UI

The file and image fields work automatically in the admin UI. In a custom form
there is no upload handler to pass: `ImageField` and `FileField` hold the browser
`File` the user picked and hand it to `onChange`, and the upload happens
server-side when you write the row, through the field's own hooks. So the state
these fields drive is `File | ImageMetadata | null` — a `File` while the user has
just picked one, the stored metadata once a saved row is loaded back.

```typescript
'use client'

import { useState } from 'react'
import { ImageField } from '@opensaas/stack-ui/fields'
import type { ImageMetadata } from '@opensaas/stack-storage'

export function CustomForm({
  onSave,
}: {
  onSave: (avatar: File | ImageMetadata | null) => Promise<{ error: string | null }>
}) {
  const [avatar, setAvatar] = useState<File | ImageMetadata | null>(null)
  const [error, setError] = useState<string | null>(null)

  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault()
        const result = await onSave(avatar)
        setError(result.error)
      }}
    >
      <ImageField
        name="avatar"
        value={avatar}
        onChange={setAvatar}
        label="Avatar"
        helpText="JPG, PNG or WebP, up to 5MB — uploaded when you save"
        showPreview
        previewSize={200}
      />
      {error && <p role="alert">{error}</p>}
      <button type="submit">Save</button>
    </form>
  )
}
```

The `onSave` it is handed is a server action that writes the `File` straight into
the field; the image field's hooks upload it and store the resulting metadata:

```typescript
'use server'

import { getContext } from '@/.opensaas/context'
import type { ImageMetadata } from '@opensaas/stack-storage'

export async function saveAvatar(userId: string, avatar: File | ImageMetadata | null) {
  const context = await getContext()
  const user = await context.db.User.update({ where: { id: userId }, data: { avatar } })
  if (!user) return { error: 'Could not save the avatar' }
  return { error: null }
}
```

`update()` returns `null` for a row that is gone and for one this session may not
write, so the falsy branch covers both.

The `/api/upload` route above is for flows that need the file stored before the
row is written — a standalone uploader, or a draft that outlives the form. A
plain create-or-edit form does not need it.

## Storage Providers

### Local Filesystem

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

### AWS S3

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

### S3-Compatible Services (MinIO, Backblaze, etc.)

```typescript
storage: {
  files: s3Storage({
    bucket: 'my-bucket',
    region: 'us-east-1',
    endpoint: 'https://s3.backblazeb2.com',
    forcePathStyle: true,
    accessKeyId: process.env.B2_KEY_ID,
    secretAccessKey: process.env.B2_APPLICATION_KEY,
  }),
}
```

### Vercel Blob

```typescript
import { vercelBlobStorage } from '@opensaas/stack-storage-vercel'

storage: {
  images: vercelBlobStorage({
    token: process.env.BLOB_READ_WRITE_TOKEN,
    pathPrefix: 'images',
    public: true, // default
  }),
}
```

## Image Transformations

Generate multiple image variants automatically:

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

Available fit modes:

- `cover` - Crop to fill dimensions
- `contain` - Scale to fit within dimensions (letterbox)
- `fill` - Stretch to fill dimensions
- `inside` - Scale down to fit within dimensions
- `outside` - Scale up to cover dimensions

## Validation

```typescript
file({
  storage: 'documents',
  validation: {
    maxFileSize: 10 * 1024 * 1024, // 10MB in bytes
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

Files and images store metadata as JSON in your database:

```typescript
// FileMetadata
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

// ImageMetadata (extends FileMetadata)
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
```

## Custom Storage Providers

Implement the `StorageProvider` interface:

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
      url: 'https://your-cdn.com/file.jpg',
      size: file.length,
      contentType: options?.contentType || 'application/octet-stream',
    }
  }

  async download(filename: string): Promise<Buffer> {
    // Your download logic
  }

  async delete(filename: string): Promise<void> {
    // Your delete logic
  }

  getUrl(filename: string): string {
    return `https://your-cdn.com/${filename}`
  }

  async getSignedUrl(filename: string, expiresIn?: number): Promise<string> {
    // Optional: signed URLs for private files
  }
}
```

## License

MIT
