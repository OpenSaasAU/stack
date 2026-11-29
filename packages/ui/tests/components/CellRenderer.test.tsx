import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { CellRenderer } from '../../src/components/cells/CellRenderer.js'
import {
  registerCellComponent,
  type CellComponentProps,
} from '../../src/components/cells/registry.js'
import type { SerializableFieldConfig } from '../../src/lib/serializeFieldConfig.js'

/**
 * The cell registry must resolve a Cell through the SAME priority chain as the
 * form-field registry: per-field override → custom type registry → field-type
 * registry → plain-text fallback.
 */
describe('CellRenderer resolution priority', () => {
  function OverrideCell({ value }: CellComponentProps) {
    return <span>override:{String(value)}</span>
  }

  function CustomTypeCell({ value }: CellComponentProps) {
    return <span>custom-type:{String(value)}</span>
  }

  // Register a Cell for a made-up custom type used via `ui.fieldType`.
  registerCellComponent('cellTestCustom', CustomTypeCell)

  it('1. per-field override (ui.cell) wins over every registry', () => {
    const field: SerializableFieldConfig = {
      // Even though `select` and the custom type both resolve, the override wins.
      type: 'select',
      ui: { cell: OverrideCell, fieldType: 'cellTestCustom' },
    }
    render(<CellRenderer value="X" field={field} fieldName="f" />)
    expect(screen.getByText('override:X')).toBeInTheDocument()
  })

  it('2. custom type registry (ui.fieldType) resolves next', () => {
    const field: SerializableFieldConfig = {
      type: 'select',
      ui: { fieldType: 'cellTestCustom' },
    }
    render(<CellRenderer value="Y" field={field} fieldName="f" />)
    expect(screen.getByText('custom-type:Y')).toBeInTheDocument()
  })

  it('falls back from an unregistered ui.fieldType to the field type', () => {
    const field: SerializableFieldConfig = { type: 'json', ui: { fieldType: 'jsonEditor' } }
    render(<CellRenderer value={{ a: 1 }} field={field} fieldName="f" />)
    expect(screen.getByText('Object (1 key)')).toBeInTheDocument()
  })

  it('renders image and file values without "Unsupported value"', () => {
    const meta = { url: '/u/a.png', filename: 'gen.png', originalFilename: 'a.png' }
    render(<CellRenderer value={meta} field={{ type: 'image' }} fieldName="i" />)
    expect(screen.getByRole('img')).toHaveAttribute('src', '/u/a.png')
    render(<CellRenderer value={meta} field={{ type: 'file' }} fieldName="f" />)
    expect(screen.queryByText('Unsupported value')).toBeNull()
  })

  it('3. field-type registry resolves the default Cell', () => {
    const field: SerializableFieldConfig = {
      type: 'select',
      options: [{ label: 'Published', value: 'published' }],
    }
    render(<CellRenderer value="published" field={field} fieldName="status" />)
    // The select default Cell renders a Badge showing the option label.
    const badge = screen.getByText('Published')
    expect(badge).toBeInTheDocument()
    expect(badge).toHaveAttribute('data-slot', 'cell-select')
  })

  it('per-field override wins for a to-many relationship count column too (issue #732)', () => {
    const field: SerializableFieldConfig = {
      type: 'relationship',
      ref: 'Post.author',
      many: true,
      ui: { cell: OverrideCell },
    }
    // Without the override this would render the default count Cell; the
    // per-field override still takes precedence.
    render(<CellRenderer value={7} field={field} fieldName="posts" />)
    expect(screen.getByText('override:7')).toBeInTheDocument()
  })

  it('a to-many relationship with no override renders the default count Cell', () => {
    const field: SerializableFieldConfig = { type: 'relationship', ref: 'Post.author', many: true }
    const { container } = render(<CellRenderer value={3} field={field} fieldName="posts" />)
    const cell = container.querySelector('[data-slot="cell-relationship-count"]')
    expect(cell).toHaveTextContent('3')
  })

  it('resolves a password-typed field to the masked Cell, ignoring the raw value', () => {
    const field: SerializableFieldConfig = { type: 'password' }
    render(<CellRenderer value="raw-hash-value" field={field} fieldName="password" />)
    expect(screen.getByText('••••••••')).toBeInTheDocument()
    expect(screen.queryByText('raw-hash-value')).not.toBeInTheDocument()
  })

  it('4. unknown / third-party types without a registered Cell fall back to plain text', () => {
    const field: SerializableFieldConfig = { type: 'someUnregisteredThirdPartyType' }
    render(<CellRenderer value="raw value" field={field} fieldName="f" />)
    const cell = screen.getByText('raw value')
    expect(cell).toBeInTheDocument()
    expect(cell).toHaveAttribute('data-slot', 'cell-text')
  })
})
