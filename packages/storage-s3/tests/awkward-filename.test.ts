import { describe, vi } from 'vitest'
import { S3StorageProvider } from '../src/index.js'
import { keepsAnAwkwardStableFilenameReachable } from '../../storage/tests/awkward-filename-contract.js'

const { bucket } = vi.hoisted(() => ({ bucket: new Map<string, Buffer>() }))

vi.mock('@aws-sdk/s3-request-presigner', () => ({ getSignedUrl: vi.fn() }))
vi.mock('@aws-sdk/client-s3', () => {
  class Command {
    constructor(readonly input: { Key: string; Body?: Buffer }) {}
  }
  class PutObjectCommand extends Command {}
  class GetObjectCommand extends Command {}
  class DeleteObjectCommand extends Command {}
  class S3Client {
    async send(command: Command) {
      const { Key, Body } = command.input
      if (command instanceof PutObjectCommand && Body) bucket.set(Key, Body)
      if (command instanceof DeleteObjectCommand) bucket.delete(Key)
      const found = bucket.get(Key)
      return {
        Body: found && {
          async *[Symbol.asyncIterator]() {
            yield found
          },
        },
      }
    }
  }
  return { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand }
})

describe('an awkward stable filename on the S3 provider', () => {
  keepsAnAwkwardStableFilenameReachable(() => ({
    provider: new S3StorageProvider({
      type: 's3',
      bucket: 'b',
      region: 'us-east-1',
      pathPrefix: 'team files',
      generateUniqueFilenames: false,
    }),
    storedKeys: () => [...bucket.keys()],
    readKey: async (key) => bucket.get(key)?.toString(),
  }))
})
