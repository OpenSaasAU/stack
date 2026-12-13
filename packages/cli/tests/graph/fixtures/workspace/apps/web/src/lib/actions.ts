'use server'

import { slug } from './slug.js'

export async function save(value: string): Promise<string> {
  return slug(value)
}
