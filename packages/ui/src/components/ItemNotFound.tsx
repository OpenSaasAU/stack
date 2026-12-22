import * as React from 'react'
import Link from 'next/link.js'
import { getUrlKey, type OpenSaasConfig } from '@opensaas/stack-core'
import { formatListPlural } from '../lib/utils.js'

export interface ItemNotFoundProps {
  config: OpenSaasConfig
  listKey: string
  basePath: string
}

export function ItemNotFound({ config, listKey, basePath }: ItemNotFoundProps) {
  return (
    <div className="p-4 md:p-8">
      <div className="bg-destructive/10 border border-destructive text-destructive-on-tint rounded-lg p-6">
        <h1 className="text-lg font-semibold mb-2">Item not found</h1>
        <p>
          The item you&apos;re trying to edit doesn&apos;t exist or you don&apos;t have access to
          it.
        </p>
        <Link
          href={`${basePath}/${getUrlKey(listKey)}`}
          className="inline-block mt-4 text-primary hover:underline"
        >
          ← Back to {formatListPlural(listKey, config.lists[listKey]?.ui?.plural)}
        </Link>
      </div>
    </div>
  )
}
