import { describe, expect, it, vi } from 'vitest'
import * as React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { bigInt } from '@opensaas/stack-core/fields'
import { SelectField } from '../../src/components/fields/SelectField.js'
import { ImageField } from '../../src/components/fields/ImageField.js'
import { PasswordField } from '../../src/components/fields/PasswordField.js'
import { projectFieldConfig } from '../../src/lib/serializeFieldConfig.js'
import { plainBannerMessage, transformItemFormData } from '../../src/lib/useItemForm.js'

describe('SelectField radio', () => {
  it('renders every option as a radio and reports the choice', async () => {
    const onChange = vi.fn()
    render(
      <SelectField
        name="status"
        value="draft"
        onChange={onChange}
        label="Status"
        displayMode="radio"
        options={[
          { label: 'Draft', value: 'draft' },
          { label: 'Live', value: 'live' },
        ]}
      />,
    )
    expect(screen.getByRole('radio', { name: 'Draft' })).toBeChecked()
    await userEvent.setup().click(screen.getByRole('radio', { name: 'Live' }))
    expect(onChange).toHaveBeenCalledWith('live')
  })
})

describe('SelectField segmented-control', () => {
  it('still renders the dropdown the examples and e2e suites drive', () => {
    render(
      <SelectField
        name="status"
        value={null}
        onChange={vi.fn()}
        label="Status"
        displayMode="segmented-control"
        options={[{ label: 'Draft', value: 'draft' }]}
      />,
    )
    expect(screen.getByRole('combobox')).toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  })
})

describe('ImageField', () => {
  it('says so when a non-image is dropped', () => {
    const { container } = render(
      <ImageField name="photo" value={null} onChange={vi.fn()} label="Photo" />,
    )
    const file = new File(['x'], 'notes.txt', { type: 'text/plain' })
    const zone = container.querySelector('[class*="border-dashed"]') ?? container.firstElementChild
    if (zone === null) throw new Error('no drop zone rendered')
    fireEvent.drop(zone, { dataTransfer: { files: [file] } })
    expect(screen.getByText('notes.txt is not an image')).toBeInTheDocument()
  })
})

describe('PasswordField', () => {
  it('marks a required unset password before it is opened', () => {
    render(
      <PasswordField
        name="password"
        value={{ isSet: false }}
        onChange={vi.fn()}
        label="Password"
        required
      />,
    )
    expect(screen.getByText('Password').parentElement?.textContent).toContain('*')
  })

  it('never commits an empty password when both boxes are cleared', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<PasswordField name="password" value="" onChange={onChange} label="Password" />)

    await user.type(screen.getByLabelText('Password'), 'a')
    await user.type(screen.getByLabelText('Confirm Password'), 'a')
    expect(onChange).toHaveBeenLastCalledWith('a')

    await user.clear(screen.getByLabelText('Password'))
    await user.clear(screen.getByLabelText('Confirm Password'))

    expect(onChange).not.toHaveBeenCalledWith('')
    expect(onChange).toHaveBeenLastCalledWith(undefined)
  })

  it('shows the confirmed password it holds after a remount, so Save sends what the boxes show', () => {
    render(<PasswordField name="password" value="hunter22" onChange={vi.fn()} label="Password" />)

    expect(screen.getByLabelText('Password')).toHaveValue('hunter22')
    expect(screen.getByLabelText('Confirm Password')).toHaveValue('hunter22')
  })

  it('sends no password when a remounted field is cleared', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<PasswordField name="password" value="hunter22" onChange={onChange} label="Password" />)

    await user.clear(screen.getByLabelText('Password'))
    await user.clear(screen.getByLabelText('Confirm Password'))

    const cleared: unknown = onChange.mock.lastCall?.[0]
    const submitted = transformItemFormData(
      { password: { type: 'password' } },
      { password: cleared },
    )
    expect(submitted).not.toHaveProperty('password')
  })
})

describe('plainBannerMessage', () => {
  it('drops the prefix and the repeat of field errors', () => {
    expect(
      plainBannerMessage('Validation failed: Qty is required', { qty: 'Qty is required' }),
    ).toBe('Fix the highlighted fields and try again.')
  })

  it('keeps a message that says more than the field errors', () => {
    expect(plainBannerMessage('Validation failed: Title cannot contain spam')).toBe(
      'Title cannot contain spam',
    )
  })
})

describe('bigInt defaults', () => {
  it('serializes as text for the create form', () => {
    expect(projectFieldConfig(bigInt({ defaultValue: 10n })).defaultValue).toBe('10')
  })
})
