import { describe, it, expect, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import {
  diffEdgeSelections,
  transformItemFormData,
  getEditableFields,
  PARTIAL_SAVE_PREFIX,
  UnwritableRelationshipError,
  useItemForm,
} from '../../src/lib/useItemForm.js'
import type { SerializableFieldConfig } from '../../src/lib/serializeFieldConfig.js'

const text = (): SerializableFieldConfig => ({ type: 'text' })
const singleRel = (): SerializableFieldConfig => ({ type: 'relationship', many: false })
const manyRel = (): SerializableFieldConfig => ({ type: 'relationship', many: true })
const readOnlyManyRel = (): SerializableFieldConfig => ({
  type: 'relationship',
  many: true,
  readOnly: true,
  readOnlyReason: 'Not editable here — the related record holds this link.',
})
const password = (): SerializableFieldConfig => ({ type: 'password' })
const virtual = (): SerializableFieldConfig => ({ type: 'virtual', virtual: true })

describe('transformItemFormData', () => {
  it('passes scalar fields through unchanged', () => {
    const fields = { title: text(), views: text() }
    const out = transformItemFormData(fields, { title: 'Hi', views: 3 })
    expect(out).toEqual({ title: 'Hi', views: 3 })
  })

  it('converts a single relationship to connect shape', () => {
    const fields = { author: singleRel() }
    expect(transformItemFormData(fields, { author: 'u1' })).toEqual({
      author: { connect: { id: 'u1' } },
    })
  })

  it('omits an empty single relationship', () => {
    const fields = { author: singleRel() }
    expect(transformItemFormData(fields, { author: '' })).toEqual({})
    expect(transformItemFormData(fields, { author: null })).toEqual({})
  })

  it('sends nothing for a relationship the form rendered read-only', () => {
    const fields = { tags: readOnlyManyRel() }
    expect(transformItemFormData(fields, { tags: ['a', 'b'] })).toEqual({})
  })

  it('refuses a to-many selection rather than discarding it when no control marked it read-only', () => {
    const fields = { title: text(), tags: manyRel() }
    expect(() => transformItemFormData(fields, { title: 'Hi', tags: ['a', 'b'] })).toThrow(
      UnwritableRelationshipError,
    )
    expect(() => transformItemFormData(fields, { title: 'Hi', tags: ['a', 'b'] })).toThrow(/"tags"/)
  })

  it('omits an empty many relationship', () => {
    const fields = { tags: manyRel() }
    expect(transformItemFormData(fields, { tags: [] })).toEqual({})
  })

  it('skips password fields carrying an { isSet } sentinel', () => {
    const fields = { password: password() }
    expect(transformItemFormData(fields, { password: { isSet: true } })).toEqual({})
  })

  it('submits a password when a new plaintext value is provided', () => {
    const fields = { password: password() }
    expect(transformItemFormData(fields, { password: 'secret' })).toEqual({ password: 'secret' })
  })

  it('drops a key with no corresponding field config (e.g. a synthetic `_count`)', () => {
    const fields = { title: text() }
    expect(transformItemFormData(fields, { title: 'Hi', _count: { comments: 3 } })).toEqual({
      title: 'Hi',
    })
  })

  it('drops a virtual field key even when a value for it is present (defence-in-depth)', () => {
    const fields = { title: text(), fullName: virtual() }
    expect(transformItemFormData(fields, { title: 'Hi', fullName: 'Ada Lovelace' })).toEqual({
      title: 'Hi',
    })
  })

  it('handles a mixed payload end-to-end', () => {
    const fields = {
      title: text(),
      author: singleRel(),
      tags: readOnlyManyRel(),
      password: password(),
    }
    const out = transformItemFormData(fields, {
      title: 'Post',
      author: 'u1',
      tags: ['t1'],
      password: { isSet: true },
    })
    expect(out).toEqual({
      title: 'Post',
      author: { connect: { id: 'u1' } },
    })
  })
})

describe('getEditableFields', () => {
  it('drops id, keeps declared createdAt/updatedAt, and preserves declaration order', () => {
    const fields = {
      id: text(),
      title: text(),
      createdAt: text(),
      body: text(),
      updatedAt: text(),
    }
    expect(getEditableFields(fields).map(([k]) => k)).toEqual([
      'title',
      'createdAt',
      'body',
      'updatedAt',
    ])
  })

  it('keeps virtual fields by default (update mode) so they render read-only', () => {
    const fields = { title: text(), fullName: virtual() }
    expect(getEditableFields(fields).map(([k]) => k)).toEqual(['title', 'fullName'])
  })

  it('keeps virtual fields for update mode explicitly', () => {
    const fields = { title: text(), fullName: virtual() }
    expect(getEditableFields(fields, 'update').map(([k]) => k)).toEqual(['title', 'fullName'])
  })

  it('drops virtual fields for create mode — there is no item yet to compute a value from', () => {
    const fields = { title: text(), fullName: virtual() }
    expect(getEditableFields(fields, 'create').map(([k]) => k)).toEqual(['title'])
  })

  it('keeps a read-only field in both modes, so the form can show why it is not editable', () => {
    const fields = { title: text(), tags: readOnlyManyRel() }
    expect(getEditableFields(fields, 'create').map(([k]) => k)).toEqual(['title', 'tags'])
    expect(getEditableFields(fields, 'update').map(([k]) => k)).toEqual(['title', 'tags'])
  })
})

describe('useItemForm handleFieldChange', () => {
  const submitted: Array<Record<string, unknown>> = []
  const onSubmit = async (data: Record<string, unknown>) => {
    submitted.push(data)
    return { success: true } as const
  }

  it('ignores a change for a read-only field, so a rogue control cannot stage a lost value', async () => {
    submitted.length = 0
    const fields = { title: text(), tags: readOnlyManyRel() }
    const { result } = renderHook(() =>
      useItemForm({ fields, initialData: { tags: ['stored'] }, mode: 'update', onSubmit }),
    )

    act(() => {
      result.current.handleFieldChange('title', 'Hi')
      result.current.handleFieldChange('tags', ['a', 'b'])
    })

    expect(result.current.formData).toEqual({ title: 'Hi', tags: ['stored'] })

    await act(async () => {
      result.current.handleSubmit({ preventDefault: () => {}, stopPropagation: () => {} })
    })

    expect(submitted).toEqual([{ title: 'Hi' }])
  })

  it('ignores a change for a virtual field', () => {
    const fields = { title: text(), fullName: virtual() }
    const { result } = renderHook(() =>
      useItemForm({ fields, initialData: { fullName: 'Ada Lovelace' }, mode: 'update', onSubmit }),
    )

    act(() => {
      result.current.handleFieldChange('fullName', 'Grace Hopper')
    })

    expect(result.current.formData).toEqual({ fullName: 'Ada Lovelace' })
  })

  it('accepts a change for a writable field', () => {
    const fields = { title: text(), author: singleRel() }
    const { result } = renderHook(() => useItemForm({ fields, mode: 'create', onSubmit }))

    act(() => {
      result.current.handleFieldChange('author', 'u1')
    })

    expect(result.current.formData).toEqual({ author: 'u1' })
  })
})

describe('diffEdgeSelections', () => {
  const fields = {
    posts: {
      type: 'relationship',
      many: true,
      edgeWrite: { relatedListKey: 'Post', backReferenceField: 'author' },
    } satisfies SerializableFieldConfig,
  }

  it('keeps a still-selected row a custom control hands back as a number', () => {
    const changes = diffEdgeSelections(fields, { posts: ['1'] }, { posts: [1, 2] })

    expect(changes).toHaveLength(1)
    expect(changes[0].removed).toEqual([])
    expect(changes[0].added).toEqual(['2'])
  })
})

describe('edge writes that only partly land', () => {
  it('sends only the edges still outstanding on the next save', async () => {
    const fields: Record<string, SerializableFieldConfig> = {
      posts: {
        type: 'relationship',
        many: true,
        edgeWrite: { relatedListKey: 'Post', backReferenceField: 'author' },
      },
    }
    const onEdgeWrites = vi
      .fn()
      .mockResolvedValueOnce({ persisted: { posts: ['p1'] }, errors: ['p2 was refused'] })
      .mockResolvedValueOnce({ persisted: { posts: ['p1', 'p2'] }, errors: [] })
    const { result } = renderHook(() =>
      useItemForm({
        fields,
        initialData: { posts: [] },
        mode: 'update',
        onSubmit: vi.fn(async () => ({ success: true as const })),
        onEdgeWrites,
      }),
    )
    const submit = () =>
      act(async () => {
        result.current.handleSubmit({ preventDefault: vi.fn(), stopPropagation: vi.fn() })
      })

    act(() => result.current.handleFieldChange('posts', ['p1', 'p2']))
    await submit()
    expect(result.current.formData.posts).toEqual(['p1'])

    act(() => result.current.handleFieldChange('posts', ['p1', 'p2']))
    await submit()

    expect(onEdgeWrites.mock.calls[1]?.[0]).toEqual([
      expect.objectContaining({ added: ['p2'], removed: [] }),
    ])
  })
})

describe('a record update that fails after its edges landed', () => {
  const edgeWriting = (): SerializableFieldConfig => ({
    type: 'relationship',
    many: true,
    edgeWrite: { relatedListKey: 'Post', backReferenceField: 'author' },
  })

  const fields = { title: text(), posts: edgeWriting() }

  it('says the save was partial rather than reporting a plain failure', async () => {
    const onEdgeWrites = async () => ({ persisted: { posts: ['p1'] }, errors: [] })
    const { result } = renderHook(() =>
      useItemForm({
        fields,
        initialData: { posts: [] },
        mode: 'update',
        onEdgeWrites,
        onSubmit: async () => ({ success: false, error: 'Access denied' }) as const,
      }),
    )

    act(() => {
      result.current.handleFieldChange('posts', ['p1'])
    })
    act(() => {
      result.current.handleFieldChange('title', 'Hi')
    })
    await act(async () => {
      result.current.handleSubmit({ preventDefault: () => {}, stopPropagation: () => {} })
    })

    expect(result.current.generalError).toBe(`${PARTIAL_SAVE_PREFIX} Access denied`)
  })

  it('reports a plain failure when there were no edges to commit', async () => {
    const { result } = renderHook(() =>
      useItemForm({
        fields,
        initialData: { posts: [] },
        mode: 'update',
        onEdgeWrites: async () => ({ persisted: {}, errors: [] }),
        onSubmit: async () => ({ success: false, error: 'Access denied' }) as const,
      }),
    )

    act(() => {
      result.current.handleFieldChange('title', 'Hi')
    })
    await act(async () => {
      result.current.handleSubmit({ preventDefault: () => {}, stopPropagation: () => {} })
    })

    expect(result.current.generalError).toBe('Access denied')
  })

  it('says the same when the update throws', async () => {
    const { result } = renderHook(() =>
      useItemForm({
        fields,
        initialData: { posts: [] },
        mode: 'update',
        onEdgeWrites: async () => ({ persisted: { posts: ['p1'] }, errors: [] }),
        onSubmit: async () => {
          throw new Error('Network down')
        },
      }),
    )

    act(() => {
      result.current.handleFieldChange('posts', ['p1'])
    })
    act(() => {
      result.current.handleFieldChange('title', 'Hi')
    })
    await act(async () => {
      result.current.handleSubmit({ preventDefault: () => {}, stopPropagation: () => {} })
    })

    expect(result.current.generalError).toBe(`${PARTIAL_SAVE_PREFIX} Network down`)
  })
})

describe('useItemForm update sends only changed fields', () => {
  it('sends null when a to-one relationship is cleared', async () => {
    const onSubmit = vi.fn(async () => ({ success: true }) as const)
    const { result } = renderHook(() =>
      useItemForm({
        fields: { title: text(), author: singleRel() },
        initialData: { title: 'Hi', author: 'u1' },
        mode: 'update',
        onSubmit,
      }),
    )
    act(() => result.current.handleFieldChange('author', ''))
    await act(async () => {
      result.current.handleSubmit({ preventDefault: () => {}, stopPropagation: () => {} })
    })
    expect(onSubmit).toHaveBeenCalledWith({ author: null }, 'update', { author: 'u1' })
  })

  it('writes edges without a scalar update when only edges changed', async () => {
    const edgeFields: Record<string, SerializableFieldConfig> = {
      title: text(),
      posts: {
        type: 'relationship',
        many: true,
        edgeWrite: { relatedListKey: 'Post', backReferenceField: 'author' },
      },
    }
    const onSubmit = vi.fn(async () => ({ success: true }) as const)
    const onUnchanged = vi.fn()
    const onEdgeWrites = vi.fn(async () => ({ persisted: { posts: ['p1'] }, errors: [] }))
    const { result } = renderHook(() =>
      useItemForm({
        fields: edgeFields,
        initialData: { title: 'Hi', posts: [] },
        mode: 'update',
        onSubmit,
        onUnchanged,
        onEdgeWrites,
      }),
    )
    act(() => result.current.handleFieldChange('posts', ['p1']))
    await act(async () => {
      result.current.handleSubmit({ preventDefault: () => {}, stopPropagation: () => {} })
    })
    expect(onEdgeWrites).toHaveBeenCalledTimes(1)
    expect(onSubmit).not.toHaveBeenCalled()
    expect(onUnchanged).toHaveBeenCalledTimes(1)
  })

  const json = (): SerializableFieldConfig => ({ type: 'json' })
  const fields = { title: text(), version: text(), meta: json(), author: singleRel() }
  const initialData = {
    title: 'Hello',
    version: '3',
    meta: { a: { b: 1 }, list: [1, 2] },
    author: 'u1',
  }
  const submit = (result: { current: ReturnType<typeof useItemForm> }) =>
    act(async () => {
      result.current.handleSubmit({ preventDefault: () => {}, stopPropagation: () => {} })
    })

  it('sends exactly the edited field', async () => {
    const onSubmit = vi.fn(async () => ({ success: true }) as const)
    const { result } = renderHook(() =>
      useItemForm({ fields, initialData, mode: 'update', onSubmit }),
    )
    act(() => result.current.handleFieldChange('title', 'Changed'))
    await submit(result)
    expect(onSubmit).toHaveBeenCalledWith({ title: 'Changed' }, 'update', expect.anything())
  })

  it('marks a nested JSON change dirty but not an equal reformatted value', async () => {
    const onSubmit = vi.fn(async () => ({ success: true }) as const)
    const { result } = renderHook(() =>
      useItemForm({ fields, initialData, mode: 'update', onSubmit }),
    )
    act(() => result.current.handleFieldChange('meta', { list: [1, 2], a: { b: 1 } }))
    await submit(result)
    expect(onSubmit).not.toHaveBeenCalled()

    act(() => result.current.handleFieldChange('meta', { a: { b: 2 }, list: [1, 2] }))
    await submit(result)
    expect(onSubmit).toHaveBeenCalledWith(
      { meta: { a: { b: 2 }, list: [1, 2] } },
      'update',
      expect.anything(),
    )
  })

  it('does not send a field changed and reverted, and calls onUnchanged when nothing changed', async () => {
    const onSubmit = vi.fn(async () => ({ success: true }) as const)
    const onUnchanged = vi.fn()
    const { result } = renderHook(() =>
      useItemForm({ fields, initialData, mode: 'update', onSubmit, onUnchanged }),
    )
    act(() => result.current.handleFieldChange('title', 'Changed'))
    act(() => result.current.handleFieldChange('title', 'Hello'))
    await submit(result)
    expect(onSubmit).not.toHaveBeenCalled()
    expect(onUnchanged).toHaveBeenCalledTimes(1)
  })

  it('diffs a second save against what the first persisted', async () => {
    const onSubmit = vi.fn(async () => ({ success: true }) as const)
    const { result } = renderHook(() =>
      useItemForm({ fields, initialData, mode: 'update', onSubmit }),
    )
    act(() => result.current.handleFieldChange('title', 'One'))
    await submit(result)
    act(() => result.current.handleFieldChange('version', '4'))
    await submit(result)
    expect(onSubmit).toHaveBeenNthCalledWith(1, { title: 'One' }, 'update', expect.anything())
    expect(onSubmit).toHaveBeenNthCalledWith(2, { version: '4' }, 'update', expect.anything())
  })

  it('sends a changed to-one as connect and every entered field on create', async () => {
    const onSubmit = vi.fn(async () => ({ success: true }) as const)
    const { result } = renderHook(() =>
      useItemForm({ fields, initialData, mode: 'update', onSubmit }),
    )
    act(() => result.current.handleFieldChange('author', 'u2'))
    await submit(result)
    expect(onSubmit).toHaveBeenCalledWith(
      { author: { connect: { id: 'u2' } } },
      'update',
      expect.anything(),
    )

    const create = vi.fn(async () => ({ success: true }) as const)
    const created = renderHook(() =>
      useItemForm({ fields, initialData, mode: 'create', onSubmit: create }),
    )
    act(() => created.result.current.handleFieldChange('title', 'T'))
    act(() => created.result.current.handleFieldChange('version', '1'))
    await submit(created.result)
    expect(create).toHaveBeenCalledWith(
      { title: 'T', version: '1', meta: initialData.meta, author: { connect: { id: 'u1' } } },
      'create',
      {},
    )
  })
})

describe('useItemForm with an invalid field', () => {
  const submit = { preventDefault: () => {}, stopPropagation: () => {} }
  const focusTarget = () => ({ current: { focus: vi.fn() } })
  const noop = () => {}

  it('writes neither edges nor the record, and leaves server errors standing', async () => {
    const onSubmit = vi.fn(async () => ({
      success: false as const,
      error: 'Taken',
      fieldErrors: { title: 'Taken' },
    }))
    const onEdgeWrites = vi.fn(async () => ({ persisted: { posts: [] }, errors: [] }))
    const onUnchanged = vi.fn()
    const { result } = renderHook(() =>
      useItemForm({
        fields: {
          title: text(),
          posts: {
            ...manyRel(),
            edgeWrite: { relatedListKey: 'Post', backReferenceField: 'author' },
          },
        },
        initialData: { title: 'Hi', posts: [] },
        mode: 'update',
        onSubmit,
        onEdgeWrites,
        onUnchanged,
      }),
    )

    act(() => {
      result.current.handleFieldChange('title', 'Taken')
      result.current.handleFieldChange('posts', ['p1'])
    })
    await act(async () => result.current.handleSubmit(submit))
    expect(result.current.errors).toEqual({ title: 'Taken' })
    onSubmit.mockClear()
    onEdgeWrites.mockClear()

    const target = focusTarget()
    act(() => void result.current.validity.markInvalid('posts', target, noop))
    await act(async () => result.current.handleSubmit(submit))

    expect(onEdgeWrites).not.toHaveBeenCalled()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(onUnchanged).not.toHaveBeenCalled()
    expect(target.current.focus).toHaveBeenCalledTimes(1)
    expect(result.current.errors).toEqual({ title: 'Taken' })
  })

  it('refuses for a name outside its fields rather than ignoring the report', async () => {
    const onSubmit = vi.fn(async () => ({ success: true as const }))
    const { result } = renderHook(() =>
      useItemForm({ fields: { title: text() }, mode: 'create', onSubmit }),
    )

    const target = focusTarget()
    act(() => void result.current.validity.markInvalid('elsewhere', target, noop))
    await act(async () => result.current.handleSubmit(submit))

    expect(onSubmit).not.toHaveBeenCalled()
    expect(target.current.focus).toHaveBeenCalledTimes(1)
  })

  it('submits once the mark is cleared', async () => {
    const onSubmit = vi.fn(async () => ({ success: true as const }))
    const { result } = renderHook(() =>
      useItemForm({ fields: { title: text() }, mode: 'create', onSubmit }),
    )

    let clearMark = noop
    act(() => {
      clearMark = result.current.validity.markInvalid('title', focusTarget(), noop)
    })
    await act(async () => result.current.handleSubmit(submit))
    expect(onSubmit).not.toHaveBeenCalled()

    act(() => clearMark())
    await act(async () => result.current.handleSubmit(submit))

    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it('keeps refusing while another mark under the same name stands', async () => {
    const onSubmit = vi.fn(async () => ({ success: true as const }))
    const { result } = renderHook(() =>
      useItemForm({ fields: { title: text() }, mode: 'create', onSubmit }),
    )

    const target = { current: { focus: vi.fn() } }
    let clearSecond = noop
    let clearFirst = noop
    act(() => {
      clearFirst = result.current.validity.markInvalid('title', target, noop)
      clearSecond = result.current.validity.markInvalid('title', target, noop)
    })

    act(() => clearSecond())
    await act(async () => result.current.handleSubmit(submit))
    expect(onSubmit).not.toHaveBeenCalled()

    act(() => clearFirst())
    await act(async () => result.current.handleSubmit(submit))
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it('tells only the marks standing at the refusal', async () => {
    const { result } = renderHook(() =>
      useItemForm({
        fields: { title: text(), body: text() },
        mode: 'create',
        onSubmit: async () => ({ success: true as const }),
      }),
    )

    const clearedFirst = vi.fn()
    const standing = vi.fn()
    const alsoStanding = vi.fn()
    act(() => {
      result.current.validity.markInvalid('title', focusTarget(), clearedFirst)()
      result.current.validity.markInvalid('title', focusTarget(), standing)
      result.current.validity.markInvalid('body', focusTarget(), alsoStanding)
    })
    await act(async () => result.current.handleSubmit(submit))

    expect(standing).toHaveBeenCalledTimes(1)
    expect(alsoStanding).toHaveBeenCalledTimes(1)
    expect(clearedFirst).not.toHaveBeenCalled()
  })
})

describe('a submit that ends in a Next redirect', () => {
  it('lets the redirect through instead of reporting it as a form error', async () => {
    const { redirect } = await import('next/navigation.js')
    const onSubmit = vi.fn(async () => {
      redirect('/admin/post')
    })
    const { result } = renderHook(() =>
      useItemForm({ fields: { title: text() }, mode: 'create', onSubmit }),
    )

    await expect(
      act(async () => {
        result.current.handleSubmit({ preventDefault: () => {}, stopPropagation: () => {} })
      }),
    ).rejects.toMatchObject({ digest: expect.stringContaining('NEXT_REDIRECT') })
    expect(result.current.generalError).toBeNull()
  })
})

describe('useItemForm submit payload', () => {
  it('hands onSubmit plain objects when a field emits null-prototype values', async () => {
    const onSubmit = vi.fn(async () => ({ success: true }) as const)
    const { result } = renderHook(() =>
      useItemForm({ fields: { body: { type: 'json' } }, mode: 'create', onSubmit }),
    )
    const inner = Object.assign(Object.create(null), { text: 'hi' })
    const doc = Object.assign(Object.create(null), { type: 'doc', content: [inner] })
    act(() => result.current.handleFieldChange('body', doc))
    await act(async () => {
      result.current.handleSubmit({ preventDefault: () => {}, stopPropagation: () => {} })
    })
    const sent = onSubmit.mock.calls[0] as unknown as [{ body: { content: unknown[] } }, string]
    expect(Object.getPrototypeOf(sent[0].body)).toBe(Object.prototype)
    expect(Object.getPrototypeOf(sent[0].body.content[0])).toBe(Object.prototype)
    expect(sent[0].body).toEqual({ type: 'doc', content: [{ text: 'hi' }] })
  })

  it('keeps an own __proto__ key from a parsed JSON value', async () => {
    const onSubmit = vi.fn(async () => ({ success: true }) as const)
    const { result } = renderHook(() =>
      useItemForm({ fields: { body: { type: 'json' } }, mode: 'create', onSubmit }),
    )
    const doc: unknown = JSON.parse('{"__proto__":{"label":"kept"},"text":"hi"}')
    act(() => result.current.handleFieldChange('body', doc))
    await act(async () => {
      result.current.handleSubmit({ preventDefault: () => {}, stopPropagation: () => {} })
    })
    const sent = onSubmit.mock.calls[0] as unknown as [{ body: object }, string]
    expect(Object.getPrototypeOf(sent[0].body)).toBe(Object.prototype)
    expect(Object.keys(sent[0].body)).toEqual(['__proto__', 'text'])
  })
})
