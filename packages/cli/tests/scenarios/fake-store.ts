import { createServer, type IncomingHttpHeaders } from 'node:http'
import type { AddressInfo } from 'node:net'
import { gunzipSync } from 'node:zlib'

export interface StoreRequest {
  headers: IncomingHttpHeaders
  body: unknown
}

export interface FakeStore {
  url: string
  received: StoreRequest[]
  answer: { status: number; body: string }
  close: () => Promise<void>
}

export async function startStore(): Promise<FakeStore> {
  const received: StoreRequest[] = []
  const server = createServer((request, response) => {
    const chunks: Buffer[] = []
    request.on('data', (chunk: Buffer) => chunks.push(chunk))
    request.on('end', () => {
      const raw = Buffer.concat(chunks)
      const text = request.headers['content-encoding'] === 'gzip' ? gunzipSync(raw) : raw
      received.push({ headers: request.headers, body: JSON.parse(text.toString('utf-8')) })
      response.writeHead(store.answer.status).end(store.answer.body)
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port }: Pick<AddressInfo, 'port'> = Object(server.address())
  const store: FakeStore = {
    url: `http://127.0.0.1:${port}/`,
    received,
    answer: { status: 200, body: '{}' },
    close: () => new Promise((resolve) => server.close(() => resolve())),
  }
  return store
}
