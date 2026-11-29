import mime from 'mime-types'

/**
 * MIME types that browsers or servers can execute as script or render as
 * active markup. Refused by default (issue #1625) unless a field's own
 * `acceptedMimeTypes` names the exact type — an `.html` upload declared as
 * `application/pdf` must not be stored as `text/html` and served same-origin.
 */
export const ACTIVE_MIME_TYPES: ReadonlySet<string> = new Set([
  'text/html',
  'application/xhtml+xml',
  'image/svg+xml',
  'text/xml',
  'application/xml',
  'text/xsl',
  'application/ecmascript',
  'application/javascript',
  'application/x-ecmascript',
  'application/x-javascript',
  'text/ecmascript',
  'text/javascript',
  'text/javascript1.0',
  'text/javascript1.1',
  'text/javascript1.2',
  'text/javascript1.3',
  'text/javascript1.4',
  'text/javascript1.5',
  'text/jscript',
  'text/livescript',
  'text/x-ecmascript',
  'text/x-javascript',
])

/**
 * An empty type declares nothing, so it is not active; the pipeline looks it up
 * from the filename. Any other type that is not a usable essence counts as
 * active, and the pipeline stores it as `application/octet-stream` instead.
 */
export function isActiveMimeType(type: string): boolean {
  if (type === '') return false
  const essence = mimeEssence(type)
  return essence === null || ACTIVE_MIME_TYPES.has(essence) || essence.endsWith('+xml')
}

const SERVER_EXECUTABLE_MIME_TYPES: ReadonlySet<string> = new Set([
  'application/x-httpd-php',
  'application/x-sh',
  'application/x-csh',
  'application/x-perl',
  'application/x-python-code',
  'application/x-ruby',
  'application/x-msdos-program',
  'application/x-msdownload',
  'application/x-msi',
  'application/x-executable',
  'application/x-dosexec',
  'application/java-archive',
  'application/x-shockwave-flash',
  'text/x-component',
  'text/x-php',
  'text/x-sh',
  'text/x-perl',
  'text/x-python',
])

export function isServerExecutableMimeType(type: string): boolean {
  const essence = mimeEssence(type)
  return essence !== null && SERVER_EXECUTABLE_MIME_TYPES.has(essence)
}

/**
 * The type an upload is stored under: its effective type, except that a
 * server-executable one becomes `application/octet-stream` (stored as `.bin`)
 * unless the field's `acceptedMimeTypes` or `acceptedExtensions` opts in.
 */
export function resolveStoredMimeType(
  file: { name: string; type: string },
  options?: FileValidationOptions,
): string {
  const declared = resolveEffectiveMimeType(file)
  const effective =
    declared === 'application/octet-stream' && file.type !== '' ? getMimeType(file.name) : declared
  const optedIn =
    (options?.acceptedMimeTypes?.length ?? 0) > 0 || (options?.acceptedExtensions?.length ?? 0) > 0
  return !optedIn && isServerExecutableMimeType(effective) ? 'application/octet-stream' : declared
}

export interface FileValidationOptions {
  /** Maximum file size in bytes */
  maxFileSize?: number
  /**
   * Maximum pixel count (width × height) of an uploaded image; ignored by `file()`. Defaults to {@link DEFAULT_MAX_IMAGE_PIXELS}.
   */
  maxPixels?: number
  /** Accepted MIME types (e.g., ['image/jpeg', 'image/png']) */
  acceptedMimeTypes?: string[]
  /** Accepted file extensions (e.g., ['.jpg', '.png']) */
  acceptedExtensions?: string[]
}

export interface FileValidationResult {
  valid: boolean
  error?: string
}

export const DEFAULT_MAX_IMAGE_PIXELS = 50_000_000

const FILE_VALIDATION_OPTION_KEYS = [
  'maxFileSize',
  'maxPixels',
  'acceptedMimeTypes',
  'acceptedExtensions',
]

/**
 * Checks every member {@link FileValidationOptions} declares, not just the
 * ones a caller happened to set.
 *
 * Every clause below is `key === undefined || <right type>`, which is
 * vacuously true when a key is absent — so this also rejects an unrecognised
 * key (a typo'd `maxFilesize`) and an array, both of which would otherwise
 * satisfy every clause while carrying none of the caller's intent. And
 * `typeof` alone accepts `NaN`, which `validateFile`'s `options.maxFileSize &&
 * …` then treats as falsy and skips — the same silent-disable failure mode
 * reached through a different value.
 */
export function isFileValidationOptions(value: unknown): value is FileValidationOptions {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const candidate = value as Partial<Record<keyof FileValidationOptions, unknown>>
  return (
    Object.keys(candidate).every((key) => FILE_VALIDATION_OPTION_KEYS.includes(key)) &&
    (candidate.maxFileSize === undefined || isFiniteNumber(candidate.maxFileSize)) &&
    (candidate.maxPixels === undefined ||
      (isFiniteNumber(candidate.maxPixels) && candidate.maxPixels > 0)) &&
    (candidate.acceptedMimeTypes === undefined ||
      (Array.isArray(candidate.acceptedMimeTypes) &&
        candidate.acceptedMimeTypes.every((entry) => typeof entry === 'string'))) &&
    (candidate.acceptedExtensions === undefined ||
      (Array.isArray(candidate.acceptedExtensions) &&
        candidate.acceptedExtensions.every((entry) => typeof entry === 'string')))
  )
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

const HTTP_TOKEN = "[A-Za-z0-9!#$%&'*+.^_`|~-]+"
// Keep this anchored at `^`: the input is an attacker-controlled part header,
// and an unanchored whitespace run goes quadratic on it (PR #2198).
const STRICT_ESSENCE = new RegExp(`^[\\t\\n\\r ]*(${HTTP_TOKEN}/${HTTP_TOKEN})[\\t\\n\\r ]*(?:;|$)`)

// A browser treats these as no type at all and sniffs the bytes, so no opt-in
// can make them safe: https://mimesniff.spec.whatwg.org/#mime-type-sniffing-algorithm
const SNIFFED_ESSENCES: ReadonlySet<string> = new Set([
  'unknown/unknown',
  'application/unknown',
  '*/*',
])

/**
 * The lowercased `token/token` essence of a MIME type, or `null` for anything
 * else, including an essence a browser would sniff past. Every reader of a type
 * goes through this: `mime.extension` cuts at whitespace and `;` and would call
 * `text/html x` html, while a browser reads `text/html,x` as html too.
 */
function mimeEssence(type: string): string | null {
  const essence = STRICT_ESSENCE.exec(type)?.[1]?.toLowerCase()
  return essence === undefined || SNIFFED_ESSENCES.has(essence) ? null : essence
}

/**
 * The MIME type an upload is validated and stored under: the bare essence of
 * the client's declared `type`, `application/octet-stream` when that is not a
 * usable essence, or the type looked up from the filename when none is declared. Never
 * the sniffed bytes — that is `image()`'s own job, since only an image has
 * bytes sharp can read back a format from.
 */
export function resolveEffectiveMimeType(file: { name: string; type: string }): string {
  if (!file.type) return getMimeType(file.name)
  return mimeEssence(file.type) ?? 'application/octet-stream'
}

/**
 * The file-size check alone, shared with a caller that must reject an
 * oversized upload before doing any other work on it — `uploadImage` calls
 * this before decoding the buffer with sharp, since a size limit exists
 * precisely to bound the cost of processing an upload at all.
 */
export function checkFileSize(size: number, maxFileSize?: number): FileValidationResult | null {
  if (maxFileSize !== undefined && size > maxFileSize) {
    return {
      valid: false,
      error: `File size exceeds maximum allowed size of ${formatFileSize(maxFileSize)}`,
    }
  }
  return null
}

export function validateFile(
  file: { size: number; name: string; type: string },
  options?: FileValidationOptions,
): FileValidationResult {
  const sizeError = checkFileSize(file.size, options?.maxFileSize)
  if (sizeError) return sizeError

  const effectiveType = resolveEffectiveMimeType(file)
  const acceptedMimeTypes = options?.acceptedMimeTypes

  if (acceptedMimeTypes && acceptedMimeTypes.length > 0) {
    if (!acceptedMimeTypes.includes(effectiveType)) {
      return {
        valid: false,
        error: `File type '${effectiveType}' is not allowed. Accepted types: ${acceptedMimeTypes.join(', ')}`,
      }
    }
  } else if (isActiveMimeType(effectiveType)) {
    // No accept-list was configured to opt in explicitly, so an active type is
    // refused even for a field with no `validation` at all (issue #1625).
    return {
      valid: false,
      error: `File type '${effectiveType}' is active content (can execute as script or markup) and is refused by default. Add it to acceptedMimeTypes to allow it explicitly.`,
    }
  }

  if (options?.acceptedExtensions && options.acceptedExtensions.length > 0) {
    if (effectiveType === 'application/octet-stream') {
      return {
        valid: false,
        error: `File type 'application/octet-stream' is generic and is not allowed under acceptedExtensions, even one naming '.bin'. Accepted extensions: ${options.acceptedExtensions.join(', ')}`,
      }
    }
    const storedExtensions = (mime.extensions[effectiveType] ?? []).map((e) => `.${e}`)
    const accepted = options.acceptedExtensions.map((e) => {
      const lower = e.toLowerCase()
      return lower.startsWith('.') ? lower : `.${lower}`
    })
    if (!storedExtensions.some((e) => accepted.includes(e))) {
      return {
        valid: false,
        error: `File extension '${storedExtensions[0] ?? '(none)'}' (stored for type '${effectiveType}') is not allowed. Accepted extensions: ${options.acceptedExtensions.join(', ')}`,
      }
    }
  }

  return { valid: true }
}

export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes'

  const k = 1024
  const sizes = ['Bytes', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))

  return `${Math.round((bytes / Math.pow(k, i)) * 100) / 100} ${sizes[i]}`
}

export function getMimeType(filename: string): string {
  return mime.lookup(filename) || 'application/octet-stream'
}

/**
 * The extension a MIME type is stored under (with leading dot), reversing
 * {@link getMimeType}. Never the client's own extension — the stored name
 * must reflect the validated type, not what the upload was named.
 */
export function extensionForMimeType(mimeType: string): string | undefined {
  const essence = mimeEssence(mimeType)
  const ext = essence === null ? false : mime.extension(essence)
  return ext ? `.${ext}` : undefined
}

/**
 * Renames an upload to the extension its effective MIME type owns, keeping
 * the client's base name for readability. The stored name is never derived
 * from the client's own extension (issue #1625) — an `x.html` declared as
 * `application/pdf` is renamed to `x.pdf`, and a type with no known
 * extension is stored with no extension at all (remaining dots in the client name become underscores).
 */
export function withEffectiveExtension(originalName: string, effectiveMimeType: string): string {
  const ext = extensionForMimeType(effectiveMimeType)
  const stem = originalName.replace(/^\.+/, '')
  const lastDot = stem.lastIndexOf('.')
  const core = lastDot > 0 ? stem.slice(0, lastDot) : stem
  const base = core.replaceAll('.', '_') || 'file'
  return ext ? `${base}${ext}` : base
}

export interface FileInfo {
  name: string
  size: number
  type: string
  lastModified?: number
}

export async function fileToBuffer(file: Blob | File): Promise<Buffer> {
  const arrayBuffer = await file.arrayBuffer()
  return Buffer.from(arrayBuffer)
}

/** Utility for developers to use in their own upload routes. */
export async function parseFileFromFormData(
  formData: FormData,
  fieldName: string = 'file',
): Promise<{ file: File; buffer: Buffer } | null> {
  const file = formData.get(fieldName)

  if (!file || !(file instanceof File)) {
    return null
  }

  const buffer = await fileToBuffer(file)

  return { file, buffer }
}
