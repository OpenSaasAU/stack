import { describe, it, expect, vi } from 'vitest'
import { useState } from 'react'
import { render, waitFor, act } from '@testing-library/react'
import type { Editor, JSONContent } from '@tiptap/react'
import { TiptapField } from '../src/components/TiptapField.js'

/**
 * These cover the two ways this component can corrupt a form it is only
 * supposed to report on: emitting an edit nobody made, and resetting the
 * document out from under someone typing into it. Neither is visible to
 * `tsc`, to the schema-level suite next door, or to `next build` — both
 * shipped once because nothing rendered the component.
 */

// Tiptap hangs the editor off the ProseMirror DOM node, which is how a test
// drives real transactions rather than simulating keystrokes happy-dom would
// not deliver to ProseMirror anyway.
function editorFrom(container: HTMLElement): Editor {
  const dom = container.querySelector('.tiptap')
  if (!dom) throw new Error('editor did not mount')
  const editor = (dom as HTMLElement & { editor?: Editor }).editor
  if (!editor) throw new Error('editor instance not attached to the ProseMirror node')
  return editor
}

async function mounted(container: HTMLElement): Promise<Editor> {
  await waitFor(() => {
    expect(container.querySelector('.tiptap')).not.toBeNull()
  })
  return editorFrom(container)
}

const paragraph = (text: string): JSONContent => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
})

/** The admin form's shape: state in, `onChange` back out, re-render. */
function ControlledField({
  initial,
  onChange,
  mode,
}: {
  initial: JSONContent | null
  onChange?: (value: JSONContent) => void
  mode?: 'read' | 'edit'
}) {
  const [value, setValue] = useState<JSONContent | null>(initial)
  return (
    <TiptapField
      name="content"
      label="Content"
      mode={mode}
      value={value}
      onChange={(next) => {
        setValue(next)
        onChange?.(next)
      }}
    />
  )
}

function hasOnlyPlainObjects(value: unknown): boolean {
  if (Array.isArray(value)) return value.every(hasOnlyPlainObjects)
  if (value === null || typeof value !== 'object') return true
  return (
    Object.getPrototypeOf(value) === Object.prototype &&
    Object.values(value).every(hasOnlyPlainObjects)
  )
}

describe('TiptapField', () => {
  describe('does not emit an edit nobody made', () => {
    it('emits nothing on mount with a null value', async () => {
      const onChange = vi.fn()
      const { container } = render(
        <TiptapField name="content" value={null} onChange={onChange} label="Content" />,
      )
      await mounted(container)

      expect(onChange).not.toHaveBeenCalled()
    })

    it('emits nothing on mount with an existing document', async () => {
      const onChange = vi.fn()
      const { container } = render(
        <TiptapField
          name="content"
          value={paragraph('already saved')}
          onChange={onChange}
          label="Content"
        />,
      )
      await mounted(container)

      expect(onChange).not.toHaveBeenCalled()
    })

    it('emits nothing on mount in read mode', async () => {
      const onChange = vi.fn()
      const { container } = render(
        <TiptapField name="content" value={null} onChange={onChange} label="Content" mode="read" />,
      )
      await mounted(container)

      expect(onChange).not.toHaveBeenCalled()
    })

    it('leaves an untouched optional field null rather than an empty document', async () => {
      const onChange = vi.fn()
      const { container } = render(
        <ControlledField initial={null} onChange={onChange} />, // the form's own state
      )
      await mounted(container)

      // Nothing was typed, so the form still holds `null` — not
      // `{"type":"doc","content":[{"type":"paragraph"}]}`, which is what a
      // required field would have been silently satisfied by.
      expect(onChange).not.toHaveBeenCalled()
    })

    it('emits nothing when editability changes', async () => {
      const onChange = vi.fn()
      const { container, rerender } = render(
        <TiptapField name="content" value={null} onChange={onChange} label="Content" />,
      )
      await mounted(container)

      rerender(
        <TiptapField name="content" value={null} onChange={onChange} label="Content" disabled />,
      )
      await waitFor(() => {
        expect(editorFrom(container).isEditable).toBe(false)
      })

      expect(onChange).not.toHaveBeenCalled()
    })
  })

  describe('does not reset the document while it is being edited', () => {
    it('keeps every character across the controlled round trip', async () => {
      const onChange = vi.fn()
      const { container } = render(<ControlledField initial={null} onChange={onChange} />)
      const editor = await mounted(container)

      // One transaction per character, each echoed back through React as a new
      // `value` prop — the loop that made the old identity check reset the
      // document and drop the selection on every keystroke.
      for (const char of 'hello world') {
        await act(async () => {
          editor.commands.insertContent(char)
        })
      }

      expect(editor.getText()).toBe('hello world')
      expect(onChange).toHaveBeenCalledTimes('hello world'.length)
    })

    it('dispatches no transaction of its own for the echo of a keystroke', async () => {
      const { container } = render(<ControlledField initial={null} />)
      const editor = await mounted(container)

      // A `setContent` the guard should have skipped is still a dispatched
      // transaction, so counting them separates "the document happens to end
      // up right" from "the component left it alone". Typing is one
      // transaction per character; a redundant re-set doubles the count.
      let transactions = 0
      const count = () => {
        transactions += 1
      }
      editor.on('transaction', count)

      const typed = 'hello world'
      for (const char of typed) {
        await act(async () => {
          editor.commands.insertContent(char)
        })
      }
      editor.off('transaction', count)

      expect(transactions).toBe(typed.length)
    })

    it('keeps the selection at the caret rather than resetting it to the start', async () => {
      const { container } = render(<ControlledField initial={paragraph('abc')} />)
      const editor = await mounted(container)

      await act(async () => {
        editor.commands.focus('end')
        editor.commands.insertContent('d')
      })

      expect(editor.getText()).toBe('abcd')
      // A `setContent` reset would put the head back at the document start.
      expect(editor.state.selection.head).toBe(editor.state.doc.content.size - 1)
    })

    it('still applies a genuinely external change', async () => {
      const onChange = vi.fn()
      const { container, rerender } = render(
        <TiptapField
          name="content"
          value={paragraph('from the server')}
          onChange={onChange}
          label="Content"
        />,
      )
      const editor = await mounted(container)
      expect(editor.getText()).toBe('from the server')

      rerender(
        <TiptapField
          name="content"
          value={paragraph('reloaded row')}
          onChange={onChange}
          label="Content"
        />,
      )

      await waitFor(() => {
        expect(editor.getText()).toBe('reloaded row')
      })
      // Applying it must not be reported back as if the user had typed it.
      expect(onChange).not.toHaveBeenCalled()
    })

    it('clears the document when the form resets the field to null', async () => {
      const onChange = vi.fn()
      const { container, rerender } = render(
        <TiptapField
          name="content"
          value={paragraph('draft')}
          onChange={onChange}
          label="Content"
        />,
      )
      const editor = await mounted(container)

      rerender(<TiptapField name="content" value={null} onChange={onChange} label="Content" />)

      await waitFor(() => {
        expect(editor.getText()).toBe('')
      })
      expect(onChange).not.toHaveBeenCalled()
    })
  })
})

describe('TiptapField feature set', () => {
  const noop = () => undefined
  const buttons = (container: HTMLElement) =>
    Array.from(container.querySelectorAll('.tiptap-toolbar button')).map((b) => b.textContent)

  it('shows the default toolbar and none of the disabled features', async () => {
    const { container } = render(<TiptapField name="c" label="C" value={null} onChange={noop} />)
    await mounted(container)
    const labels = buttons(container)
    expect(labels).toEqual(
      expect.arrayContaining(['Bold', 'Italic', 'Strike', 'H1', 'H2', 'H3', 'Quote', 'Line Break']),
    )
    for (const absent of ['Link', 'Underline', 'Code', 'Code Block', 'Rule']) {
      expect(labels).not.toContain(absent)
    }
  })

  it('builds the toolbar from the declared set', async () => {
    const { container } = render(
      <TiptapField
        name="c"
        label="C"
        value={null}
        onChange={noop}
        features={{ underline: true, code: true, codeBlock: true, horizontalRule: true, link: {} }}
      />,
    )
    await mounted(container)
    expect(buttons(container)).toEqual(['Underline', 'Code', 'Link', 'Code Block', 'Rule'])
  })

  it('refuses a javascript: link and applies an allowed one', async () => {
    const { container, getByText, getByLabelText, queryByText } = render(
      <TiptapField
        name="c"
        label="C"
        value={paragraph('hi')}
        onChange={noop}
        features={{ link: {} }}
      />,
    )
    const editor = await mounted(container)
    editor.commands.selectAll()
    await act(async () => getByText('Link').click())
    const input = getByLabelText('Link URL') as HTMLInputElement
    const setValue = async (value: string) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      await act(async () => {
        setter?.call(input, value)
        input.dispatchEvent(new Event('input', { bubbles: true }))
      })
    }
    await setValue('javascript:alert(1)')
    await act(async () => getByText('Apply link').click())
    expect(queryByText('This link is not allowed')).not.toBeNull()
    expect(JSON.stringify(editor.getJSON())).not.toContain('javascript')

    await setValue('https://a.test')
    await act(async () => getByText('Apply link').click())
    expect(JSON.stringify(editor.getJSON())).toContain('https://a.test')
  })

  it('applies on Enter and cancels on Escape without submitting the form', async () => {
    const onSubmit = vi.fn((event: Event) => event.preventDefault())
    const { container, getByText, getByLabelText, queryByLabelText } = render(
      <form onSubmit={onSubmit as never}>
        <TiptapField
          name="body"
          id="f-body"
          label="Body"
          value={paragraph('hi')}
          onChange={noop}
          features={{ link: {} }}
        />
      </form>,
    )
    const editor = await mounted(container)
    editor.commands.selectAll()
    await act(async () => getByText('Link').click())
    const input = getByLabelText('Link URL') as HTMLInputElement
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      setter?.call(input, 'https://enter.test')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => {
      input.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
      )
    })
    expect(JSON.stringify(editor.getJSON())).toContain('https://enter.test')
    expect(queryByLabelText('Link URL')).toBeNull()

    await act(async () => getByText('Link').click())
    const again = getByLabelText('Link URL')
    await act(async () => {
      again.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
      )
    })
    expect(queryByLabelText('Link URL')).toBeNull()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('keeps the input open with an error when Enter is pressed on a disallowed href', async () => {
    const { container, getByText, getByLabelText, queryByText } = render(
      <TiptapField
        name="body"
        id="f-body"
        label="Body"
        value={paragraph('hi')}
        onChange={noop}
        features={{ link: {} }}
      />,
    )
    const editor = await mounted(container)
    editor.commands.selectAll()
    await act(async () => getByText('Link').click())
    const input = getByLabelText('Link URL') as HTMLInputElement
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      setter?.call(input, 'javascript:alert(1)')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => {
      input.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
      )
    })
    expect(queryByText('This link is not allowed')).not.toBeNull()
    expect(getByLabelText('Link URL')).toBe(input)
  })
})

describe('TiptapField accessibility', () => {
  it('names the editor by its label', async () => {
    const { container, getByRole } = render(
      <TiptapField name="body" id="f-body" value={null} onChange={() => {}} label="Body" />,
    )
    await mounted(container)

    await waitFor(() => expect(getByRole('textbox', { name: 'Body' })).toBeTruthy())
    expect(getByRole('textbox', { name: 'Body' }).getAttribute('aria-multiline')).toBe('true')
  })

  it('names a read-only editor by its label too, and says it is read-only', async () => {
    const { container, getByRole } = render(
      <TiptapField name="body" mode="read" value={null} onChange={() => {}} label="Body" />,
    )
    await mounted(container)

    await waitFor(() => expect(getByRole('textbox', { name: 'Body' })).toBeTruthy())
    expect(getByRole('textbox', { name: 'Body' }).getAttribute('aria-readonly')).toBe('true')
  })

  it('marks the editor invalid and ties it to the error while there is one', async () => {
    const props = { name: 'body', value: null, onChange: () => {}, label: 'Body' }
    const { container, getByRole, rerender } = render(<TiptapField {...props} error="Required" />)
    await mounted(container)

    await waitFor(() => expect(getByRole('textbox').getAttribute('aria-invalid')).toBe('true'))
    const describedBy = getByRole('textbox').getAttribute('aria-describedby')
    expect(describedBy && document.getElementById(describedBy)?.textContent).toBe('Required')

    rerender(<TiptapField {...props} />)
    await waitFor(() => expect(getByRole('textbox').hasAttribute('aria-invalid')).toBe(false))
  })

  it('emits plain-prototype objects so a server action can serialise attrs', async () => {
    const onChange = vi.fn()
    const { container } = render(
      <TiptapField
        name="content"
        label="Content"
        value={null}
        onChange={onChange}
        features={{ heading: { levels: [2] }, link: {} }}
      />,
    )
    const editor = await mounted(container)

    act(() => {
      editor
        .chain()
        .setContent(
          {
            type: 'doc',
            content: [
              {
                type: 'heading',
                attrs: { level: 2 },
                content: [{ type: 'text', text: 'title' }],
              },
              {
                type: 'paragraph',
                content: [
                  {
                    type: 'text',
                    text: 'link',
                    marks: [{ type: 'link', attrs: { href: 'https://example.com' } }],
                  },
                ],
              },
            ],
          },
          { emitUpdate: true },
        )
        .run()
    })

    await waitFor(() => expect(onChange).toHaveBeenCalled())
    const emitted: JSONContent = onChange.mock.calls[onChange.mock.calls.length - 1][0]
    const heading = emitted.content?.[0]
    expect(heading?.type).toBe('heading')
    expect(Object.getPrototypeOf(heading?.attrs)).toBe(Object.prototype)
    expect(heading?.attrs).toEqual({ level: 2 })
    expect(hasOnlyPlainObjects(emitted)).toBe(true)
  })
})
