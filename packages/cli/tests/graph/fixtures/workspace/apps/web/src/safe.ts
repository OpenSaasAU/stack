'use client'

import { upper } from '@demo/kit/browser-safe'
import { clamp } from './utils/math.js'

export const run = () => upper(String(clamp(1)))
