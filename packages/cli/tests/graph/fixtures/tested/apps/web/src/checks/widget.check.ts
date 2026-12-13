import { join } from 'node:path'
import { z } from 'zod'
import { parts } from '../main.js'
import { slug } from '../lib/slug.js'
import { clamp } from 'utils/math'

export const checked: unknown[] = [join, z, parts, slug, clamp]
