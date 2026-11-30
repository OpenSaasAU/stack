'use client'

import React, { useCallback, useState } from 'react'
import type { FileMetadata } from '@opensaas/stack-core/internal'
import { Button } from '../../primitives/button.js'
import { Input } from '../../primitives/input.js'
import { Upload, X, File, Check } from 'lucide-react'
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

export interface FileFieldProps extends FileConstraints {
  name: string
  /** The control's DOM id. `FieldRenderer` supplies one unique to the form. Defaults to `name`. */
  id?: string
  value: File | FileMetadata | null
  onChange: (value: File | FileMetadata | null) => void
  label?: string
  error?: string
  disabled?: boolean
  required?: boolean
  mode?: 'read' | 'edit'
  helpText?: string
  placeholder?: string
}

export interface FileReplaceInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string
}

/**
 * The file input a field shows once it holds a file. It carries the field's id,
 * so its label and any error have a real control to land on, rather than Remove.
 */
export function FileReplaceInput({ label, ...props }: FileReplaceInputProps) {
  return (
    <div className="relative inline-block shrink-0 rounded-md focus-within:ring-2 focus-within:ring-ring">
      <span className="inline-flex h-9 items-center rounded-md border border-input bg-background px-3 text-sm">
        Replace
      </span>
      <Input
        type="file"
        aria-label={label ? undefined : 'Replace file'}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        {...props}
      />
    </div>
  )
}

/**
 * Stores File objects in form state — the actual upload happens server-side
 * during form submission via field hooks.
 */
export function FileField({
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
  placeholder = 'Choose a file or drag and drop',
}: FileFieldProps) {
  const [isDragOver, setIsDragOver] = useState(false)
  const [clientError, setClientError] = useState<string | null>(null)
  const shownError = clientError ?? error
  // Choosing or removing a file swaps the focused input for another.
  const [focusInput, setFocusInput] = useState(false)

  const handleFileSelect = useCallback(
    (file: File) => {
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

  // Use duck typing instead of instanceof to support SSR
  const isFile =
    value &&
    typeof value === 'object' &&
    'arrayBuffer' in value &&
    typeof (value as { arrayBuffer?: unknown }).arrayBuffer === 'function'
  const isFileMetadata = value && !isFile && typeof value === 'object' && 'url' in value

  if (mode === 'read') {
    return (
      <FieldRoot mode="read">
        {label && <FieldLabel required={required}>{label}</FieldLabel>}
        {isFileMetadata ? (
          <div className="flex items-center gap-2 p-3 border rounded-md bg-muted">
            <File className="h-4 w-4" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">
                {(value as FileMetadata).originalFilename}
              </p>
              <p className="text-xs text-muted-foreground">
                {formatFileSize((value as FileMetadata).size)}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                window.open((value as FileMetadata).url, '_blank', 'noopener,noreferrer')
              }
            >
              Download
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No file uploaded</p>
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

      {isFile || isFileMetadata ? (
        <div className="flex items-center gap-2 p-3 border rounded-md">
          <Check className="h-4 w-4 text-success" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate">
              {isFile ? (value as File).name : (value as FileMetadata).originalFilename}
            </p>
            <p className="text-xs text-muted-foreground">
              {formatFileSize(isFile ? (value as File).size : (value as FileMetadata).size)}
              {isFileMetadata && ` • ${(value as FileMetadata).mimeType}`}
              {isFile && ' • Will upload on save'}
            </p>
          </div>
          {isFileMetadata && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                window.open((value as FileMetadata).url, '_blank', 'noopener,noreferrer')
              }
            >
              View
            </Button>
          )}
          <FileReplaceInput
            id={id}
            label={label}
            autoFocus={focusInput}
            disabled={disabled}
            onChange={handleInputChange}
            {...describeField(id, { error: shownError, helpText })}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Remove ${label ?? 'file'}`}
            onClick={handleRemove}
            disabled={disabled}
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </Button>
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
              aria-label={label ? undefined : placeholder}
              autoFocus={focusInput}
              onChange={handleInputChange}
              disabled={disabled}
              {...describeField(id, { error: shownError, helpText })}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />

            <div className="flex flex-col items-center gap-2 text-center">
              <Upload className="h-8 w-8 text-muted-foreground" />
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

function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes'
  const k = 1024
  const sizes = ['Bytes', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${Math.round((bytes / Math.pow(k, i)) * 100) / 100} ${sizes[i]}`
}
