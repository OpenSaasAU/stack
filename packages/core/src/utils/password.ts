import bcrypt from 'bcryptjs'

const DEFAULT_COST_FACTOR = 10

export async function hashPassword(
  plainPassword: string,
  costFactor: number = DEFAULT_COST_FACTOR,
): Promise<string> {
  if (typeof plainPassword !== 'string' || plainPassword.length === 0) {
    throw new Error('Password must be a non-empty string')
  }

  return bcrypt.hash(plainPassword, costFactor)
}

export async function comparePassword(
  plainPassword: string,
  hashedPassword: string,
): Promise<boolean> {
  if (typeof plainPassword !== 'string' || typeof hashedPassword !== 'string') {
    return false
  }

  if (plainPassword.length === 0 || hashedPassword.length === 0) {
    return false
  }

  try {
    return await bcrypt.compare(plainPassword, hashedPassword)
  } catch (error) {
    console.error('Password comparison failed:', error)
    return false
  }
}

export function isHashedPassword(value: string): boolean {
  if (typeof value !== 'string') return false

  return /^\$2[aby]\$\d{2}\$.{53}$/.test(value)
}

export class HashedPassword {
  readonly #hash: string

  constructor(hash: string) {
    if (!hash || typeof hash !== 'string') {
      throw new Error('HashedPassword requires a non-empty hash string')
    }
    this.#hash = hash
  }

  async compare(plainPassword: string): Promise<boolean> {
    return comparePassword(plainPassword, this.#hash)
  }

  toString(): string {
    return this.#hash
  }

  [Symbol.toPrimitive](hint: string): string {
    if (hint === 'string' || hint === 'default') {
      return this.#hash
    }
    return this.#hash
  }

  toJSON(): { isSet: boolean } {
    return { isSet: !!this.#hash }
  }

  [Symbol.for('nodejs.util.inspect.custom')](): string {
    return `HashedPassword { isSet: ${this.toJSON().isSet} }`
  }

  valueOf(): string {
    return this.#hash
  }
}
