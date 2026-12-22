import { expect, it } from 'vitest'
import type { StorageProvider } from '../src/config/types.js'

export const AWKWARD_FILENAME = 'My Photo #1 100%?.jpg'

export interface StableFilenameStore {
  provider: StorageProvider
  storedKeys: () => Promise<readonly string[]> | readonly string[]
  readKey: (key: string) => Promise<string | undefined>
}

const keyServedAt = (url: string): string =>
  decodeURIComponent(new URL(url, 'https://app.example').pathname).slice(1)

export function keepsAnAwkwardStableFilenameReachable(
  open: () => Promise<StableFilenameStore> | StableFilenameStore,
): void {
  it(`uploads, serves, replaces and deletes "${AWKWARD_FILENAME}"`, async () => {
    const { provider, storedKeys, readKey } = await open()

    const first = await provider.upload(Buffer.from('one'), AWKWARD_FILENAME)
    expect(first.filename).toBe(AWKWARD_FILENAME)
    expect(first.url).not.toMatch(/\s/)
    expect(provider.getUrl(first.filename)).toBe(first.url)
    expect(await readKey(keyServedAt(first.url))).toBe('one')

    const second = await provider.upload(Buffer.from('two'), AWKWARD_FILENAME)
    expect(second.url).toBe(first.url)
    expect(await readKey(keyServedAt(second.url))).toBe('two')
    expect((await provider.download(second.filename)).toString()).toBe('two')
    expect(await storedKeys()).toHaveLength(1)

    await provider.delete(second.filename)
    expect(await storedKeys()).toEqual([])
  })
}
