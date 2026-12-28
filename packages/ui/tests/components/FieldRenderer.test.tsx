import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { FieldRenderer } from '../../src/components/fields/FieldRenderer.js'
import type { SerializableFieldConfig } from '../../src/lib/serializeFieldConfig.js'

const findHelp = (container: HTMLElement): Element | null =>
  container.querySelector('[data-slot="field-help"]')

describe('FieldRenderer helpText wiring', () => {
  it('renders ui.description as help text via the field shell', () => {
    const fieldConfig: SerializableFieldConfig = {
      type: 'text',
      label: 'Slug',
      ui: { description: 'URL-friendly identifier, lowercase only.' },
    }

    const { container } = render(
      <FieldRenderer fieldName="slug" fieldConfig={fieldConfig} value="" onChange={vi.fn()} />,
    )

    const help = findHelp(container)
    expect(help).not.toBeNull()
    expect(help).toHaveTextContent('URL-friendly identifier, lowercase only.')
    expect(screen.getByText('URL-friendly identifier, lowercase only.')).toBeInTheDocument()
  })

  it('renders no help text when the field config has no description', () => {
    const fieldConfig: SerializableFieldConfig = {
      type: 'text',
      label: 'Slug',
    }

    const { container } = render(
      <FieldRenderer fieldName="slug" fieldConfig={fieldConfig} value="" onChange={vi.fn()} />,
    )

    expect(findHelp(container)).toBeNull()
  })
})

describe('FieldRenderer virtual fields', () => {
  const fieldConfig: SerializableFieldConfig = {
    type: 'virtual',
    label: 'Full Name',
    virtual: true,
  }

  it('renders the resolved value and label in read mode without the unsupported-type placeholder', () => {
    render(
      <FieldRenderer
        fieldName="fullName"
        fieldConfig={fieldConfig}
        value="Ada Lovelace"
        onChange={vi.fn()}
        mode="read"
      />,
    )

    expect(screen.getByText('Full Name')).toBeInTheDocument()
    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument()
    expect(screen.queryByText(/Unsupported field type/)).not.toBeInTheDocument()
  })

  it('does not warn about a missing registered component', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

    render(
      <FieldRenderer
        fieldName="fullName"
        fieldConfig={fieldConfig}
        value="Ada Lovelace"
        onChange={vi.fn()}
        mode="read"
      />,
    )

    expect(warnSpy).not.toHaveBeenCalled()
    warnSpy.mockRestore()
  })

  it('renders read-only (no editable input) even when asked for edit mode', () => {
    render(
      <FieldRenderer
        fieldName="fullName"
        fieldConfig={fieldConfig}
        value="Ada Lovelace"
        onChange={vi.fn()}
        mode="edit"
      />,
    )

    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('lets a per-field ui.component override still take priority over the default virtual renderer', () => {
    function CustomVirtual({ value }: { value: unknown }) {
      return <div data-testid="custom-virtual">custom: {String(value)}</div>
    }

    render(
      <FieldRenderer
        fieldName="fullName"
        fieldConfig={{ ...fieldConfig, ui: { component: CustomVirtual } }}
        value="Ada Lovelace"
        onChange={vi.fn()}
        mode="read"
      />,
    )

    expect(screen.getByTestId('custom-virtual')).toHaveTextContent('custom: Ada Lovelace')
  })
})

describe('FieldRenderer read-only fields', () => {
  const reason = 'Not editable here — the related record holds this link.'
  const tags: SerializableFieldConfig = {
    type: 'relationship',
    label: 'Tags',
    ref: 'Tag.posts',
    many: true,
    readOnly: true,
    readOnlyReason: reason,
  }

  it('offers no control to change the selection, and states the reason, even in edit mode', () => {
    const { container } = render(
      <FieldRenderer
        fieldName="tags"
        fieldConfig={tags}
        value={['t1']}
        onChange={vi.fn()}
        mode="edit"
        relationshipItems={[
          { id: 't1', label: 'engineering' },
          { id: 't2', label: 'design' },
        ]}
      />,
    )

    expect(screen.getByText('engineering')).toBeInTheDocument()
    expect(screen.queryByText('Connect Existing')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Remove/ })).not.toBeInTheDocument()
    expect(findHelp(container)).toHaveTextContent(reason)
  })

  it('renders the editable control when the same field is not marked read-only', () => {
    const editable: SerializableFieldConfig = {
      ...tags,
      readOnly: undefined,
      readOnlyReason: undefined,
    }

    render(
      <FieldRenderer
        fieldName="tags"
        fieldConfig={editable}
        value={['t1']}
        onChange={vi.fn()}
        mode="edit"
        relationshipItems={[{ id: 't1', label: 'engineering' }]}
      />,
    )

    expect(screen.getByText('Connect Existing')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Remove/ })).toBeInTheDocument()
  })
})

describe('FieldRenderer control ids', () => {
  it('labels each control when two forms on a page share a field name', () => {
    const fieldConfig: SerializableFieldConfig = { type: 'text', label: 'Title' }

    render(
      <>
        <FieldRenderer fieldName="title" fieldConfig={fieldConfig} value="a" onChange={vi.fn()} />
        <FieldRenderer fieldName="title" fieldConfig={fieldConfig} value="b" onChange={vi.fn()} />
      </>,
    )

    const inputs = screen.getAllByLabelText('Title')
    expect(inputs).toHaveLength(2)
    expect(inputs[0].id).not.toBe(inputs[1].id)
  })
})
