import * as fs from 'node:fs'
import * as http from 'node:http'
import * as path from 'node:path'
import * as z from 'zod'
import { text } from '@opensaas/stack-core/fields'
import { createProcedureBuilder, createProcedureHandler } from '@opensaas/stack-core/procedures'
import { createTestDatabase } from '@opensaas/stack-core/testing'

const clientDir = path.join(process.cwd(), 'packages', 'core', 'dist', 'procedures')

const PAGE = `<!doctype html>
<html>
  <body>
    <script type="module">
      import { createProcedureClient } from '/client.js'
      window.callProcedure = (baseUrl, name, input) =>
        createProcedureClient({ baseUrl, credentials: 'include' })(name, input)
    </script>
  </body>
</html>`

const ran = []
const exchanges = []

const database = await createTestDatabase({
  db: { provider: 'postgresql' },
  lists: {
    Note: {
      fields: { body: text(), authorId: text() },
      access: {
        operation: {
          query: () => true,
          create: ({ session }) => session !== null,
          update: () => false,
          delete: () => false,
        },
      },
    },
  },
})

const procedure = createProcedureBuilder()

const procedures = {
  whoAmI: procedure({
    description: 'Say who the cookie session is',
    input: z.object({}),
    output: z.object({ userId: z.string() }),
    access: ({ session }) => session !== null,
    expose: ['web'],
    run: ({ context }) => {
      ran.push('whoAmI')
      return { userId: String(context.session.userId) }
    },
  }),
  addNote: procedure({
    description: 'Write a note as the cookie session',
    input: z.object({ body: z.string() }),
    output: z.object({ id: z.string() }),
    access: ({ session }) => session !== null,
    expose: ['web'],
    run: async ({ input, context }) => {
      ran.push('addNote')
      const note = await context.db.Note.create({
        data: { body: input.body, authorId: String(context.session.userId) },
      })
      if (note === null) throw new Error('create denied')
      return { id: String(note.id) }
    },
  }),
}

function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`))
  })
}

async function readBody(request) {
  const chunks = []
  for await (const chunk of request) chunks.push(Buffer.from(chunk))
  return Buffer.concat(chunks)
}

async function state() {
  const notes = await database.context().sudo().db.Note.all()
  const snapshot = {
    ran: [...ran],
    exchanges: [...exchanges],
    notes: notes.map((note) => ({ body: note.body, authorId: note.authorId })),
  }
  ran.length = 0
  exchanges.length = 0
  await database.truncate()
  return snapshot
}

function serveHost(handle) {
  return http.createServer(async (incoming, outgoing) => {
    if (incoming.url === '/__state') {
      outgoing.writeHead(200, { 'content-type': 'application/json' })
      outgoing.end(JSON.stringify(await state()))
      return
    }
    const headers = new Headers()
    for (const [key, value] of Object.entries(incoming.headers)) {
      if (typeof value === 'string') headers.set(key, value)
    }
    const method = incoming.method ?? 'GET'
    const body = await readBody(incoming)
    const response = await handle(
      new Request(`http://${incoming.headers.host}${incoming.url}`, {
        method,
        headers,
        body: method === 'POST' ? body : undefined,
      }),
    )
    exchanges.push({
      method,
      origin: headers.get('origin'),
      status: response.status,
      allowOrigin: response.headers.get('access-control-allow-origin'),
    })
    outgoing.writeHead(response.status, Object.fromEntries(response.headers))
    outgoing.end(Buffer.from(await response.arrayBuffer()))
  })
}

function servePage() {
  return http.createServer((incoming, outgoing) => {
    if (incoming.url === '/client.js' || incoming.url === '/codes.js') {
      outgoing.writeHead(200, { 'content-type': 'text/javascript' })
      outgoing.end(fs.readFileSync(path.join(clientDir, incoming.url.slice(1))))
      return
    }
    outgoing.writeHead(200, { 'content-type': 'text/html' })
    outgoing.end(PAGE)
  })
}

const listedPage = await listen(servePage())
const unlistedPage = await listen(servePage())

const hostOptions = {
  procedures,
  getContext: async (session) => database.context(session),
  getSession: async (request) => {
    const userId = /session=([a-z]+)/.exec(request.headers.get('cookie') ?? '')?.[1]
    return userId === undefined ? null : { userId }
  },
  allowedOrigins: [listedPage],
}

const corsHost = await listen(serveHost(createProcedureHandler({ ...hostOptions, cors: true })))
const plainHost = await listen(serveHost(createProcedureHandler(hostOptions)))

process.stdout.write(`${JSON.stringify({ listedPage, unlistedPage, corsHost, plainHost })}\n`)

process.on('SIGTERM', async () => {
  await database.close()
  process.exit(0)
})
