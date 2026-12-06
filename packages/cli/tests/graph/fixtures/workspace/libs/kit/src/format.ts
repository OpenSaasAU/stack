import { readFileSync } from 'node:fs'

export function format(value: string): string {
  return readFileSync(value, 'utf8')
}
