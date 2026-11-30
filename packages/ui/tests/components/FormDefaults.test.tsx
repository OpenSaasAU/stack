import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as React from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { checkbox, integer } from '@opensaas/stack-core/fields'
import type { FieldConfig } from '@opensaas/stack-core'
import { ItemFormClient } from '../../src/components/ItemFormClient.js'
import { projectFieldConfigs } from '../../src/lib/serializeFieldConfig.js'

vi.mock('next/navigation.js', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))

const declared: Record<string, FieldConfig> = {
  qty: integer({ db: { isNullable: false }, defaultValue: 1 }),
  active: checkbox({ defaultValue: true }),
}

describe('form defaults', () => {
  const serverAction = vi.fn()
  beforeEach(() => serverAction.mockReset().mockResolvedValue({ success: true, data: {} }))

  it('shows the defaults on a create form', () => {
    render(
      <ItemFormClient
        listKey="Item"
        urlKey="item"
        mode="create"
        fields={projectFieldConfigs(declared)}
        basePath="/admin"
        serverAction={serverAction}
      />,
    )
    expect(screen.getByLabelText(/^Qty/)).toHaveValue(1)
    expect(screen.getByRole('checkbox')).toBeChecked()
  })

  it('refuses an emptied non-nullable number on update with a field error', async () => {
    const user = userEvent.setup()
    render(
      <ItemFormClient
        listKey="Item"
        urlKey="item"
        mode="edit"
        itemId="i1"
        fields={projectFieldConfigs(declared)}
        initialData={{ qty: 3, active: true }}
        basePath="/admin"
        serverAction={serverAction}
      />,
    )
    await user.clear(screen.getByLabelText(/^Qty/))
    await user.click(screen.getByRole('button', { name: /^save$/i }))
    expect(serverAction).not.toHaveBeenCalled()
    expect(await screen.findByText('Qty is required')).toBeInTheDocument()
  })
})
