type KeySet = Pick<ReadonlyMap<string, unknown>, 'has' | 'keys'>

export function lazyRecord<T>(keys: KeySet, build: (key: string) => T): Record<string, T> {
  const built: Record<string, T> = {}
  const settle = (key: string | symbol): void => {
    if (typeof key !== 'string' || Object.hasOwn(built, key) || !keys.has(key)) return
    built[key] = build(key)
  }
  return new Proxy(built, {
    get(target, key) {
      settle(key)
      return Reflect.get(target, key)
    },
    has: (target, key) => (typeof key === 'string' && keys.has(key)) || Reflect.has(target, key),
    ownKeys: (target) => [...new Set([...keys.keys(), ...Reflect.ownKeys(target)])],
    getOwnPropertyDescriptor(target, key) {
      settle(key)
      return Reflect.getOwnPropertyDescriptor(target, key)
    },
  })
}
