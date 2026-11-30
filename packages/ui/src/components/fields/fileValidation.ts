export interface FileConstraints {
  maxFileSize?: number
  acceptedMimeTypes?: string[]
  acceptedExtensions?: string[]
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 Bytes'
  const k = 1024
  const sizes = ['Bytes', 'KB', 'MB', 'GB']
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1)
  return `${Math.round((bytes / Math.pow(k, i)) * 100) / 100} ${sizes[i]}`
}

export function validateFile(file: File, constraints: FileConstraints): string | null {
  const { maxFileSize, acceptedMimeTypes, acceptedExtensions } = constraints
  if (maxFileSize !== undefined && file.size > maxFileSize) {
    return `File is too large (${formatBytes(file.size)}). The maximum size is ${formatBytes(maxFileSize)}.`
  }
  if (
    acceptedMimeTypes &&
    acceptedMimeTypes.length > 0 &&
    !acceptedMimeTypes.some((accepted) => mimeMatches(accepted, file.type))
  ) {
    return `File type ${file.type || 'unknown'} is not accepted. Accepted types: ${acceptedMimeTypes.join(', ')}.`
  }
  if (acceptedExtensions && acceptedExtensions.length > 0) {
    const lower = file.name.toLowerCase()
    if (!acceptedExtensions.some((ext) => lower.endsWith(ext.toLowerCase()))) {
      return `File extension is not accepted. Accepted extensions: ${acceptedExtensions.join(', ')}.`
    }
  }
  return null
}

function mimeMatches(accepted: string, actual: string): boolean {
  const pattern = accepted.toLowerCase()
  const type = actual.toLowerCase()
  return pattern.endsWith('/*') ? type.startsWith(pattern.slice(0, -1)) : pattern === type
}
