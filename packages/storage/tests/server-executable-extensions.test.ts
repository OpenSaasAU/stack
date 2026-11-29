import { describe, it, expect, beforeEach } from 'vitest'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import {
  uploadFile,
  registerStorageProvider,
  resetStorageProviderRegistry,
} from '../src/runtime/index.js'
import type {
  StorageProvider,
  UploadOptions,
  UploadResult,
  BaseStorageConfig,
} from '../src/config/types.js'

interface FakeStorageConfig extends BaseStorageConfig {
  type: 'fake'
}

const uploads: { filename: string; contentType: string | undefined }[] = []

class FakeStorageProvider implements StorageProvider {
  constructor(public readonly config: FakeStorageConfig) {}
  async upload(
    _file: Buffer | Uint8Array,
    filename: string,
    options?: UploadOptions,
  ): Promise<UploadResult> {
    uploads.push({ filename, contentType: options?.contentType })
    return {
      filename,
      url: `/fake/${filename}`,
      size: 0,
      contentType: options?.contentType ?? 'application/octet-stream',
    }
  }
  async download(): Promise<Buffer> {
    return Buffer.from('')
  }
  async delete(): Promise<void> {}
  getUrl(filename: string): string {
    return `/fake/${filename}`
  }
}

const config = {
  storage: { fake: { type: 'fake' } as FakeStorageConfig },
} as unknown as OpenSaasConfig

beforeEach(() => {
  resetStorageProviderRegistry()
  registerStorageProvider('fake', (c) => new FakeStorageProvider(c as FakeStorageConfig))
  uploads.length = 0
})

async function parsedFile(name: string, type: string): Promise<File> {
  const boundary = 'X-BOUNDARY'
  const body =
    `--${boundary}\r\n` +
    `Content-Disposition: form-data; name="f"; filename="${name}"\r\n` +
    `Content-Type: ${type}\r\n` +
    `\r\nbody\r\n--${boundary}--\r\n`
  const request = new Request('http://localhost/upload', {
    method: 'POST',
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
    body,
  })
  const file = (await request.formData()).get('f')
  if (!(file instanceof File)) throw new Error('no file parsed')
  return file
}

async function upload(file: File, validation?: Parameters<typeof uploadFile>[3]) {
  return uploadFile(
    config,
    'fake',
    { file, buffer: Buffer.from(await file.arrayBuffer()) },
    validation,
  )
}

describe('server-executable extensions with no allowlist', () => {
  it.each([
    ['x.php', ''],
    ['x.sh', ''],
    ['x.pl', ''],
    ['x.htc', ''],
    ['x.swf', ''],
    ['x.jar', ''],
    ['x.exe', ''],
    ['x.phtml', 'application/octet-stream'],
    ['x.cgi', 'application/octet-stream'],
    ['x.jsp', 'application/octet-stream'],
    ['x.cmd', 'application/octet-stream'],
    ['x.php', 'application/octet-stream'],
    ['x.exe', 'application/octet-stream'],
    ['x.txt', 'application/x-httpd-php'],
    ['x.txt', 'application/x-sh'],
    ['x.png', 'application/java-archive'],
    ['x.txt', 'application/x-msdownload'],
  ])('stores %s declared %j as inert octet-stream .bin', async (name, type) => {
    const metadata = await upload(await parsedFile(name, type))
    expect(metadata.mimeType).toBe('application/octet-stream')
    expect(metadata.filename.endsWith('.bin')).toBe(true)
    expect(uploads).toEqual([
      { filename: expect.stringMatching(/\.bin$/), contentType: 'application/octet-stream' },
    ])
  })

  it('still stores an ordinary upload under its own extension', async () => {
    const metadata = await upload(await parsedFile('x.txt', 'text/plain'))
    expect(metadata.filename.endsWith('.txt')).toBe(true)
  })
})

describe('explicit opt-in', () => {
  it('acceptedExtensions naming .php stores it as .php', async () => {
    const metadata = await upload(new File(['body'], 'x.php', { type: '' }), {
      validation: { acceptedExtensions: ['.php'] },
    })
    expect(metadata.mimeType).toBe('application/x-httpd-php')
    expect(metadata.filename.endsWith('.php')).toBe(true)
  })

  it('acceptedMimeTypes naming the type stores it under its extension', async () => {
    const metadata = await upload(await parsedFile('x.sh', 'application/x-sh'), {
      validation: { acceptedMimeTypes: ['application/x-sh'] },
    })
    expect(metadata.filename.endsWith('.sh')).toBe(true)
  })

  it('a wildcard allowlist does not opt in', async () => {
    const metadata = await upload(await parsedFile('x.php', 'application/x-httpd-php'), {
      validation: { acceptedMimeTypes: ['application/*'] },
    }).catch((e: Error) => e)
    expect(metadata).toBeInstanceOf(Error)
  })

  it('an allowlist naming one executable type does not opt in another', async () => {
    const metadata = await upload(await parsedFile('x.sh', 'application/x-sh'), {
      validation: { acceptedExtensions: ['.txt', '.php'] },
    }).catch((e: Error) => e)
    expect(metadata).toBeInstanceOf(Error)
  })
})
