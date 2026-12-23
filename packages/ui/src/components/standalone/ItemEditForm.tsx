'use client'

import * as React from 'react'
import { FieldRenderer } from '../fields/FieldRenderer.js'
import { LoadingSpinner } from '../LoadingSpinner.js'
import { Button } from '../../primitives/button.js'
import type { SerializableFieldConfig } from '../../lib/serializeFieldConfig.js'
import { useItemForm } from '../../lib/useItemForm.js'
import { FieldValidityContext } from '../../lib/fieldValidity.js'
import { cn } from '../../lib/utils.js'
import type { ItemFormClassNames } from './form-classnames.js'
import { submitOrUnreachable } from './form-submit.js'
import { FormNotice } from './FormNotice.js'

export interface ItemEditFormProps<
  TData extends Record<string, unknown> = Record<string, unknown>,
> {
  /**
   * The list's field configs from `serializeFieldConfigs(context, listKey, 'update')`
   * on `@opensaas/stack-ui/server`, which withholds what the session can never
   * read and marks what it can never write.
   */
  fields: Record<string, SerializableFieldConfig>
  /**
   * The record's values from `serializeItemForForm(context, listKey, id)` on the
   * server, which reads the row itself through the session's secured surface.
   */
  initialData: TData
  onSubmit: (data: TData) => Promise<{ success: boolean; error?: string }>
  onCancel?: () => void
  /**
   * Runs instead of `onSubmit` when Save is pressed with nothing changed, so no
   * update is issued. The form says "No changes to save." either way.
   */
  onUnchanged?: () => void
  relationshipData?: Record<string, Array<{ id: string; label: string }>>
  submitLabel?: string
  cancelLabel?: string
  className?: string
  /** Structured per-part class overrides; each merges onto its `data-slot` part. */
  classNames?: ItemFormClassNames
  basePath?: string
}

/**
 * @example
 * ```tsx
 * <ItemEditForm
 *   fields={fields} // await serializeFieldConfigs(context, 'Post', 'update') on the server
 *   initialData={initialData} // await serializeItemForForm(context, 'Post', postId) on the server
 *   onSubmit={async (data) => {
 *     const result = await updatePost(postId, data);
 *     return { success: !!result };
 *   }}
 *   onCancel={() => router.back()}
 * />
 * ```
 */
export function ItemEditForm<TData extends Record<string, unknown> = Record<string, unknown>>({
  fields,
  initialData,
  onSubmit,
  onCancel,
  onUnchanged,
  relationshipData = {},
  submitLabel = 'Save',
  cancelLabel = 'Cancel',
  className,
  classNames,
  basePath = '/admin',
}: ItemEditFormProps<TData>) {
  const [notice, setNotice] = React.useState<string | null>(null)
  const {
    formData,
    errors,
    generalError,
    isPending,
    editableFields,
    handleFieldChange,
    handleSubmit,
    validity,
    formRef,
    errorBannerRef,
  } = useItemForm({
    fields,
    initialData,
    mode: 'update',
    errorFallback: 'Failed to update item',
    onUnchanged: () => {
      setNotice('No changes to save.')
      onUnchanged?.()
    },
    onSubmit: async (data) => {
      const result = await submitOrUnreachable(
        () => onSubmit(data as TData),
        'Failed to update item',
      )
      if (result.success) setNotice('Saved.')
      return result
    },
  })

  return (
    <form
      ref={formRef}
      noValidate
      data-slot="item-edit-form"
      onSubmit={handleSubmit}
      className={cn(className, classNames?.root)}
    >
      {generalError && (
        <div
          ref={errorBannerRef}
          role="alert"
          tabIndex={-1}
          data-slot="form-error"
          className={cn(
            'bg-destructive/10 border border-destructive text-destructive-on-tint rounded-lg p-4 mb-6 outline-none',
            classNames?.error,
          )}
        >
          <p className="text-sm font-medium">{generalError}</p>
        </div>
      )}

      <div data-slot="form-fields" className={cn('space-y-6', classNames?.fields)}>
        <FieldValidityContext value={validity}>
          {editableFields.map(([fieldName, fieldConfig]) => (
            <FieldRenderer
              key={fieldName}
              fieldName={fieldName}
              fieldConfig={fieldConfig}
              value={(formData as Record<string, unknown>)[fieldName]}
              onChange={(value) => {
                setNotice(null)
                handleFieldChange(fieldName, value)
              }}
              error={errors[fieldName]}
              disabled={isPending}
              mode="edit"
              relationshipItems={relationshipData[fieldName] || []}
              relationshipLoading={false}
              basePath={basePath}
            />
          ))}
        </FieldValidityContext>
      </div>

      <div
        data-slot="form-actions"
        className={cn('flex gap-3 pt-6 mt-6 border-t border-border', classNames?.actions)}
      >
        <Button type="submit" disabled={isPending} className={cn('gap-2', classNames?.submit)}>
          {isPending && (
            <LoadingSpinner size="sm" className="border-primary-foreground border-t-transparent" />
          )}
          {isPending ? 'Saving…' : submitLabel}
        </Button>
        {onCancel && (
          <Button
            type="button"
            variant="secondary"
            onClick={onCancel}
            disabled={isPending}
            className={classNames?.cancel}
          >
            {cancelLabel}
          </Button>
        )}
        <FormNotice message={notice} className={classNames?.notice} />
      </div>
    </form>
  )
}
