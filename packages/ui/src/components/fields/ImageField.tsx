'use client'

import React, { useCallback, useEffect, useState } from 'react'
import type { ImageMetadata } from '@opensaas/stack-core/internal'
import { Button } from '../../primitives/button.js'
import { Input } from '../../primitives/input.js'
import { Upload, X, Eye, ImageIcon } from 'lucide-react'
import {
  FieldRoot,
  FieldLabel,
  FieldHelp,
  FieldError,
  describeField,
  fieldErrorId,
  fieldHelpId,
} from './field-shell.js'
import { validateFile, type FileConstraints } from './fileValidation.js'
import { FileReplaceInput } from './FileField.js'
import Image from 'next/image.js'

export interface ImageFieldProps extends FileConstraints {
  name: string
  /** The control's DOM id. `FieldRenderer` supplies one unique to the form. Defaults to `name`. */
  id?: string
  value: File | ImageMetadata | null
  onChange: (value: File | ImageMetadata | null) => void
  label?: string
  error?: string
  disabled?: boolean
  required?: boolean
  mode?: 'read' | 'edit'
  helpText?: string
  placeholder?: string
  showPreview?: boolean
  previewSize?: number
}

/**
 * Stores File objects in form state with a client-side preview — the actual
 * upload happens server-side during form submission via field hooks.
 */
export function ImageField({
  name,
  id = name,
  value,
  onChange,
  label,
  error,
  disabled,
  required,
  mode = 'edit',
  helpText,
  maxFileSize,
  acceptedMimeTypes,
  acceptedExtensions,
  placeholder = 'Choose an image or drag and drop',
  showPreview = true,
  previewSize = 200,
}: ImageFieldProps) {
  const [isDragOver, setIsDragOver] = useState(false)
  const [clientError, setClientError] = useState<string | null>(null)
  const shownError = clientError ?? error
  // Choosing or removing an image swaps the focused input for another.
  const [focusInput, setFocusInput] = useState(false)
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null)
  const pendingFile = isPendingFile(value) ? value : null

  useEffect(() => {
    if (!pendingFile || !showPreview) return
    let cancelled = false
    const reader = new FileReader()
    reader.onload = () => {
      if (!cancelled && typeof reader.result === 'string') {
        setPreview({ file: pendingFile, url: reader.result })
      }
    }
    reader.readAsDataURL(pendingFile)
    return () => {
      cancelled = true
    }
  }, [pendingFile, showPreview])

  const previewUrl = showPreview && preview && preview.file === pendingFile ? preview.url : null

  const handleFileSelect = useCallback(
    (file: File) => {
      if (!file.type.startsWith('image/')) {
        setClientError(`${file.name} is not an image`)
        return
      }
      const problem = validateFile(file, { maxFileSize, acceptedMimeTypes, acceptedExtensions })
      setClientError(problem)
      if (problem === null) onChange(file)
    },
    [onChange, maxFileSize, acceptedMimeTypes, acceptedExtensions],
  )

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragOver(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragOver(false)
  }, [])

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setIsDragOver(false)

      if (disabled || mode === 'read') return

      const files = Array.from(e.dataTransfer.files)
      if (files.length > 0) {
        handleFileSelect(files[0])
      }
    },
    [disabled, mode, handleFileSelect],
  )

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files || [])
      if (files.length > 0) {
        setFocusInput(true)
        handleFileSelect(files[0])
        e.target.value = ''
      }
    },
    [handleFileSelect],
  )

  const handleRemove = useCallback(() => {
    setFocusInput(true)
    setClientError(null)
    onChange(null)
  }, [onChange])

  const isFile = pendingFile !== null
  const isImageMetadata = value && !isFile && typeof value === 'object' && 'url' in value

  if (mode === 'read') {
    return (
      <FieldRoot mode="read">
        {label && <FieldLabel required={required}>{label}</FieldLabel>}
        {isImageMetadata ? (
          <div className="space-y-2">
            <div className="relative inline-block">
              <Image
                src={(value as ImageMetadata).url}
                alt={(value as ImageMetadata).originalFilename}
                width={previewSize}
                height={previewSize}
                className="rounded-md object-cover border"
                style={{
                  maxWidth: `${previewSize}px`,
                  maxHeight: `${previewSize}px`,
                }}
              />
            </div>
            <div className="text-xs text-muted-foreground">
              {(value as ImageMetadata).width} × {(value as ImageMetadata).height}px •{' '}
              {formatFileSize((value as ImageMetadata).size)}
            </div>
            {(value as ImageMetadata).transformations &&
              Object.keys((value as ImageMetadata).transformations!).length > 0 && (
                <div className="space-y-1">
                  <p className="text-xs font-medium">Transformations:</p>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries((value as ImageMetadata).transformations!).map(
                      ([name, transform]) => {
                        const t = transform as {
                          url: string
                          width: number
                          height: number
                          size: number
                        }
                        return (
                          <Button
                            key={name}
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => window.open(t.url, '_blank', 'noopener,noreferrer')}
                          >
                            {name} ({t.width}×{t.height})
                          </Button>
                        )
                      },
                    )}
                  </div>
                </div>
              )}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No image uploaded</p>
        )}
      </FieldRoot>
    )
  }

  return (
    <FieldRoot>
      {label && (
        <FieldLabel htmlFor={id} required={required}>
          {label}
        </FieldLabel>
      )}

      {isFile || isImageMetadata ? (
        <div className="space-y-2">
          <div className="relative inline-block group">
            {(previewUrl || isImageMetadata) && (
              <Image
                src={previewUrl || (value as ImageMetadata).url}
                alt={isImageMetadata ? (value as ImageMetadata).originalFilename : 'Preview'}
                width={previewSize}
                height={previewSize}
                className="rounded-md object-cover border"
                style={{
                  maxWidth: `${previewSize}px`,
                  maxHeight: `${previewSize}px`,
                }}
              />
            )}
            <div
              className={
                previewUrl || isImageMetadata
                  ? 'absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity'
                  : 'flex gap-1'
              }
            >
              {isImageMetadata && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  aria-label={`View ${label ?? 'image'}`}
                  onClick={() =>
                    window.open((value as ImageMetadata).url, '_blank', 'noopener,noreferrer')
                  }
                >
                  <Eye aria-hidden="true" className="h-3 w-3" />
                </Button>
              )}
              <Button
                type="button"
                variant="destructive"
                size="sm"
                aria-label={`Remove ${label ?? 'image'}`}
                onClick={handleRemove}
                disabled={disabled}
              >
                <X aria-hidden="true" className="h-3 w-3" />
              </Button>
            </div>
          </div>

          <div>
            <FileReplaceInput
              id={id}
              label={label}
              accept="image/*"
              autoFocus={focusInput}
              disabled={disabled}
              onChange={handleInputChange}
              {...describeField(id, { error: shownError, helpText })}
            />
          </div>

          {isFile && (
            <div className="text-xs text-muted-foreground">
              {(value as File).name} • {formatFileSize((value as File).size)} • Will upload on save
            </div>
          )}

          {isImageMetadata && (
            <>
              <div className="text-xs text-muted-foreground">
                {(value as ImageMetadata).originalFilename} • {(value as ImageMetadata).width} ×{' '}
                {(value as ImageMetadata).height}px •{' '}
                {formatFileSize((value as ImageMetadata).size)}
              </div>

              {(value as ImageMetadata).transformations &&
                Object.keys((value as ImageMetadata).transformations!).length > 0 && (
                  <div className="space-y-1">
                    <p className="text-xs font-medium">Transformations:</p>
                    <div className="flex flex-wrap gap-2">
                      {Object.entries((value as ImageMetadata).transformations!).map(
                        ([name, transform]) => {
                          const t = transform as {
                            url: string
                            width: number
                            height: number
                            size: number
                          }
                          return (
                            <Button
                              key={name}
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => window.open(t.url, '_blank', 'noopener,noreferrer')}
                            >
                              {name} ({t.width}×{t.height})
                            </Button>
                          )
                        },
                      )}
                    </div>
                  </div>
                )}
            </>
          )}
        </div>
      ) : (
        <>
          <div
            className={`
              relative border-2 border-dashed rounded-md p-6
              transition-colors cursor-pointer focus-within:ring-2 focus-within:ring-ring
              ${isDragOver ? 'border-primary bg-primary/5' : 'border-muted-foreground/25'}
              ${disabled ? 'opacity-50 cursor-not-allowed' : 'hover:border-primary hover:bg-primary/5'}
            `}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            <Input
              id={id}
              type="file"
              accept="image/*"
              aria-label={label ? undefined : placeholder}
              autoFocus={focusInput}
              onChange={handleInputChange}
              disabled={disabled}
              {...describeField(id, { error: shownError, helpText })}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />

            <div className="flex flex-col items-center gap-2 text-center">
              {showPreview ? (
                <ImageIcon className="h-8 w-8 text-muted-foreground" />
              ) : (
                <Upload className="h-8 w-8 text-muted-foreground" />
              )}
              <p className="text-sm font-medium">{placeholder}</p>
            </div>
          </div>
        </>
      )}

      {helpText && <FieldHelp id={fieldHelpId(id)}>{helpText}</FieldHelp>}
      {shownError && <FieldError id={fieldErrorId(id)}>{shownError}</FieldError>}
    </FieldRoot>
  )
}

function isPendingFile(value: unknown): value is File {
  return (
    typeof value === 'object' &&
    value !== null &&
    'arrayBuffer' in value &&
    typeof value.arrayBuffer === 'function' &&
    'name' in value &&
    'size' in value
  )
}

function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes'
  const k = 1024
  const sizes = ['Bytes', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${Math.round((bytes / Math.pow(k, i)) * 100) / 100} ${sizes[i]}`
}
