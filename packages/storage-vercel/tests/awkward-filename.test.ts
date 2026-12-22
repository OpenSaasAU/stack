import { describe, vi } from 'vitest'
import { VercelBlobStorageProvider } from '../src/index.js'
import { keepsAnAwkwardStableFilenameReachable } from '../../storage/tests/awkward-filename-contract.js'

const { blobs } = vi.hoisted(() => ({ blobs: new Map<string, Buffer>() }))

vi.mock('@vercel/blob', () => {
  const urlOf = (pathname: string) =>
    `https://store1.public.blob.vercel-storage.com/${pathname.split('/').map(encodeURIComponent).join('/')}`
  return {
    put: async (pathname: string, body: Buffer) => {
      blobs.set(pathname, body)
      return { url: urlOf(pathname), downloadUrl: urlOf(pathname), pathname }
    },
    del: async (pathname: string) => {
      blobs.delete(pathname)
    },
    get: async (pathname: string) => {
      const found = blobs.get(pathname)
      return found && { statusCode: 200, stream: new Blob([new Uint8Array(found)]).stream() }
    },
    issueSignedToken: vi.fn(),
    presignUrl: vi.fn(),
    BlobNotFoundError: class extends Error {},
  }
})

describe('an awkward stable filename on the Vercel Blob provider', () => {
  keepsAnAwkwardStableFilenameReachable(() => ({
    provider: new VercelBlobStorageProvider({
      type: 'vercel-blob',
      token: 'vercel_blob_rw_store1_secret',
      pathPrefix: 'team files',
      generateUniqueFilenames: false,
    }),
    storedKeys: () => [...blobs.keys()],
    readKey: async (key) => blobs.get(key)?.toString(),
  }))
})
