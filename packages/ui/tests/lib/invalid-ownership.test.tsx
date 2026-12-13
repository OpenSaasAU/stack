import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { list } from '@opensaas/stack-core'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import { relationship } from '@opensaas/stack-core/fields'
import { FieldRenderer } from '../../src/components/fields/FieldRenderer.js'
import {
  markUnwritableRelationships,
  projectFieldConfigs,
} from '../../src/lib/serializeFieldConfig.js'

describe('a relationship with invalid foreign-key ownership', () => {
  it('renders a configuration error, not a disabled control', () => {
    const cfg: OpenSaasConfig = {
      db: { provider: 'postgresql' },
      lists: {
        Alpha: list({
          fields: { beta: relationship({ ref: 'Beta.alpha', db: { foreignKey: true } }) },
        }),
        Beta: list({
          fields: { alpha: relationship({ ref: 'Alpha.beta', db: { foreignKey: true } }) },
        }),
      },
    }
    const fields = cfg.lists.Alpha.fields
    const serialized = projectFieldConfigs(fields)
    markUnwritableRelationships(serialized, 'Alpha', fields, cfg)

    render(
      <FieldRenderer
        fieldName="beta"
        fieldConfig={serialized.beta}
        value={null}
        onChange={vi.fn()}
      />,
    )

    expect(screen.getByRole('alert')).toHaveTextContent('Alpha.beta')
    expect(screen.getByRole('alert')).toHaveTextContent('Only one side can store')
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(document.querySelector('[disabled]')).toBeNull()
  })
})
