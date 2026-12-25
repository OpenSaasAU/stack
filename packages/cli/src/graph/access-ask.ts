import { AsyncLocalStorage } from 'node:async_hooks'
import { Socket } from 'node:net'
import { settleRule, type RuleSettlement } from '@opensaas/stack-core/internal'

interface Attempt {
  reached?: string
}

const attempts = new AsyncLocalStorage<Attempt>()

class WithheldError extends Error {}

/** Thrown by a question whose rule answered with something the engine would refuse. Its message is the reason. */
export class Unanswerable extends Error {}

function withheld(attempt: Attempt, reasonFor: (key: string) => string): Record<string, unknown> {
  const refuse = (key: string | symbol): never => {
    const reason = reasonFor(String(key))
    attempt.reached ??= reason
    throw new WithheldError(reason)
  }
  return new Proxy(Object.create(null), {
    get: (_target, key) => refuse(key),
    has: (_target, key) => refuse(key),
    ownKeys: () => refuse('fields'),
    getOwnPropertyDescriptor: (_target, key) => refuse(key),
  })
}

const DATABASE_KEYS: ReadonlySet<string> = new Set(['db', 'sudo', 'unsafe', 'ormHandle', '_config'])

function contextHolding(session: unknown, attempt: Attempt): Record<string, unknown> {
  const beyond = withheld(attempt, (key) =>
    DATABASE_KEYS.has(key) ? 'reads the database' : `uses context.${key}`,
  )
  const known: Record<string, unknown> = Object.assign(Object.create(null), {
    session,
    _isSudo: false,
  })
  return new Proxy(known, {
    get: (target, key) => Reflect.get(key in target ? target : beyond, key),
    has: (target, key) => key in target || Reflect.has(beyond, key),
    ownKeys: () => Reflect.ownKeys(beyond),
  })
}

/** What a rule may look at besides the session: each slot throws and is remembered when it is read. */
export type Withheld = 'item' | 'inputData'

/** One rule, asked of the arguments it is handed, and the arguments the engine has only during a request. */
export interface RuleQuestion {
  ask: (args: Record<string, unknown>) => unknown
  withholds: readonly Withheld[]
}

const WITHHELD_REASONS: Record<Withheld, (key: string) => string> = {
  item: (key) => `reads the row's ${key}`,
  inputData: (key) => `reads the input's ${key}`,
}

export type RuleOutcome = { answer: unknown } | { needs: string }

const REASON_LIMIT = 200

function thrownReason(error: unknown): string {
  if (error instanceof Unanswerable) return error.message
  if (!(error instanceof Error)) return 'throws something that is not an error'
  const [firstLine] = error.message.replaceAll(process.cwd(), '.').split('\n')
  return `throws ${error.name}: ${firstLine}`.slice(0, REASON_LIMIT)
}

async function attemptOnce(
  { ask, withholds }: RuleQuestion,
  session: Record<string, unknown> | null,
): Promise<{ settled: RuleSettlement; reached?: string }> {
  const attempt: Attempt = {}
  const own = session && Object.freeze({ ...session })
  const args = {
    session: own,
    context: contextHolding(own, attempt),
    ...Object.fromEntries(
      withholds.map((slot) => [slot, withheld(attempt, WITHHELD_REASONS[slot])]),
    ),
  }
  const settled = await attempts.run(attempt, () => settleRule(() => ask(args)))
  return { settled, reached: attempt.reached }
}

/** Ask a rule about a session, twice when it runs out of time, so a slow first import does not decide the answer. */
export async function askRule(
  question: RuleQuestion,
  session: Record<string, unknown> | null,
): Promise<RuleOutcome> {
  let asked = await attemptOnce(question, session)
  if (asked.settled.kind === 'unsettled' && asked.reached === undefined) {
    asked = await attemptOnce(question, session)
  }
  const { settled, reached } = asked
  if (reached !== undefined) return { needs: reached }
  if (settled.kind === 'unsettled') return { needs: 'does not settle within a second' }
  if (settled.kind === 'threw') return { needs: thrownReason(settled.error) }
  return { answer: settled.answer }
}

/** Run `work` with every outgoing connection in the process refused, and noted against the rule that opened it. */
export async function withoutConnections<T>(work: () => Promise<T>): Promise<T> {
  const connect = Socket.prototype.connect
  Socket.prototype.connect = function (this: Socket) {
    const attempt = attempts.getStore()
    if (attempt) attempt.reached ??= 'opens a connection'
    process.nextTick(() => this.destroy(new Error('opensaas graph access opens no connection')))
    return this
  }
  try {
    return await work()
  } finally {
    Socket.prototype.connect = connect
  }
}
