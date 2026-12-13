'use client'

import { format } from '@demo/kit'
import { upper } from '@demo/kit/browser-safe'
import type { Shape } from '@demo/kit'
import { type Shape as Other } from '@demo/kit/browser-safe'
import { clamp } from 'utils/math'
import { slug } from '#lib/slug'
import { z } from 'zod'
import { gone } from './missing.js'
import { thing } from '~/nowhere'

export const parts: unknown[] = [format, upper, clamp, slug, z, gone, thing]
export type Both = Shape | Other
