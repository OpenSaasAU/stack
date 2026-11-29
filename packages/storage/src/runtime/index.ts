import type { OpenSaasConfig } from '@opensaas/stack-core'
import type { StorageUtils } from '@opensaas/stack-core/internal'
import type {
  StorageProvider,
  FileMetadata,
  ImageMetadata,
  ImageTransformationConfig,
  ImageTransformationResult,
} from '../config/types.js'
import {
  validateFile,
  checkFileSize,
  resolveStoredMimeType,
  withEffectiveExtension,
  isFileValidationOptions,
  DEFAULT_MAX_IMAGE_PIXELS,
  type FileValidationOptions,
} from '../utils/upload.js'
import {
  deleteQuietly,
  detectImage,
  processImageTransformations,
  variantFilename,
} from '../utils/image.js'
import { randomBytes } from 'node:crypto'
import { registerStaged, stableNameOf, stagingName } from '../utils/staged.js'
import { getStorageProviderFactory } from './registry.js'

/**
 * Creates a storage provider instance from config.
 *
 * The provider `type` is resolved through the provider registry (see
 * {@link registerStorageProvider}) rather than a closed `switch`. `'local'` is
 * registered as a built-in default, so it works with no registration step.
 * Optional providers (`@opensaas/stack-storage-s3`,
 * `@opensaas/stack-storage-vercel`) and custom providers must be registered by
 * the host before they can be constructed.
 *
 * @throws If the named provider is not present in `config.storage`.
 * @throws If no provider factory has been registered for the config's `type`.
 */
export function createStorageProvider(
  config: OpenSaasConfig,
  providerName: string,
): StorageProvider {
  if (!config.storage || !config.storage[providerName]) {
    throw new Error(`Storage provider '${providerName}' not found in config`)
  }

  const providerConfig = config.storage[providerName]

  const factory = getStorageProviderFactory(providerConfig.type)
  if (!factory) {
    throw new Error(
      `Unknown storage provider type: ${providerConfig.type}. ` +
        `Register it with registerStorageProvider('${providerConfig.type}', ...) from ` +
        `'@opensaas/stack-storage/runtime' before use.`,
    )
  }

  return factory(providerConfig)
}

/**
 * Options for uploading a file
 */
export interface UploadFileOptions {
  /** Validation options */
  validation?: FileValidationOptions
  /** Custom metadata */
  metadata?: Record<string, string>
  /**
   * Called with the key a `generateUniqueFilenames: false` provider will write
   * to, before anything is written. Throw to refuse the upload.
   */
  claimStableKey?: (key: string) => Promise<void>
  /**
   * With `generateUniqueFilenames: false`, write under a staging key and
   * leave the stable key untouched until the caller settles the upload through
   * the field's `afterTransaction`. Ignored by a provider without `move`.
   */
  stageStable?: boolean
}

/**
 * Options for uploading an image with transformations
 */
export interface UploadImageOptions extends UploadFileOptions {
  /** Image transformations to apply */
  transformations?: Record<string, ImageTransformationConfig>
}

async function claimStableKey(
  config: OpenSaasConfig,
  storageProviderName: string,
  storedName: string,
  options: UploadFileOptions | undefined,
): Promise<void> {
  if (!options?.claimStableKey) return
  if (config.storage?.[storageProviderName]?.generateUniqueFilenames !== false) return
  const key = storedName.replace(/\0/g, '').split(/[/\\]/).pop() ?? ''
  await options.claimStableKey(key)
}

function stagingFor(
  config: OpenSaasConfig,
  storageProviderName: string,
  provider: StorageProvider,
  options: UploadFileOptions | undefined,
): boolean {
  return (
    options?.stageStable === true &&
    provider.move !== undefined &&
    config.storage?.[storageProviderName]?.generateUniqueFilenames === false
  )
}

function basenameOf(name: string): string {
  return name.replace(/\0/g, '').split(/[/\\]/).pop() ?? ''
}

/**
 * Uploads a file to the specified storage provider
 *
 * @example
 * ```typescript
 * const metadata = await uploadFile(config, 'documents', {
 *   file,
 *   buffer,
 *   validation: {
 *     maxFileSize: 10 * 1024 * 1024, // 10MB
 *     acceptedMimeTypes: ['application/pdf']
 *   }
 * })
 * ```
 */
export async function uploadFile(
  config: OpenSaasConfig,
  storageProviderName: string,
  data: {
    file: File
    buffer: Buffer
  },
  options?: UploadFileOptions,
): Promise<FileMetadata> {
  const { file, buffer } = data

  // Validated (and, by default, refused for active content) against the
  // EFFECTIVE type — the declared type, or the type looked up from the
  // filename when none is declared — never the client's raw `type` alone.
  // This runs even with no `validation` config, so an active type is
  // refused for a `file()` field with no config at all (issue #1625).
  const declaredSizeError = checkFileSize(file.size, options?.validation?.maxFileSize)
  if (declaredSizeError) {
    throw new Error(declaredSizeError.error)
  }

  const contentType = resolveStoredMimeType(file, options?.validation)
  const validation = validateFile(
    { size: buffer.byteLength, name: file.name, type: contentType },
    options?.validation,
  )
  if (!validation.valid) {
    throw new Error(validation.error)
  }

  const storedName = withEffectiveExtension(file.name, contentType)

  await claimStableKey(config, storageProviderName, storedName, options)

  const provider = createStorageProvider(config, storageProviderName)
  const staging = stagingFor(config, storageProviderName, provider, options)
  const stableName = basenameOf(storedName)

  const result = await provider.upload(
    buffer,
    staging ? stagingName(randomBytes(16).toString('hex'), stableName) : storedName,
    {
      contentType,
      metadata: options?.metadata,
    },
  )

  const metadata: FileMetadata = {
    filename: staging ? stableNameOf(result.filename) : result.filename,
    originalFilename: file.name,
    url: staging ? provider.getUrl(stableNameOf(result.filename)) : result.url,
    mimeType: contentType,
    size: result.size,
    uploadedAt: new Date().toISOString(),
    storageProvider: storageProviderName,
    metadata: result.metadata,
  }
  if (staging) registerStaged(metadata, provider, [[result.filename, metadata.filename]])
  return metadata
}

/**
 * Uploads an image with optional transformations
 *
 * @example
 * ```typescript
 * const metadata = await uploadImage(config, 'avatars', {
 *   file,
 *   buffer,
 *   validation: {
 *     maxFileSize: 5 * 1024 * 1024, // 5MB
 *     acceptedMimeTypes: ['image/jpeg', 'image/png', 'image/webp']
 *   },
 *   transformations: {
 *     thumbnail: { width: 100, height: 100, fit: 'cover' },
 *     profile: { width: 400, height: 400, fit: 'cover' }
 *   }
 * })
 * ```
 */
export async function uploadImage(
  config: OpenSaasConfig,
  storageProviderName: string,
  data: {
    file: File
    buffer: Buffer
  },
  options?: UploadImageOptions,
): Promise<ImageMetadata> {
  const { file, buffer } = data

  // Checked before sharp ever touches the buffer: the size limit exists to
  // bound the cost of processing an upload at all, and a large or malicious
  // (e.g. deeply nested SVG) file that fails it shouldn't pay for decoding
  // first.
  const sizeError =
    checkFileSize(file.size, options?.validation?.maxFileSize) ??
    checkFileSize(buffer.byteLength, options?.validation?.maxFileSize)
  if (sizeError) {
    throw new Error(sizeError.error)
  }

  // The effective type for an image is the format sharp actually decodes
  // from the bytes, never the client's declared type — a PNG declared as
  // `image/jpeg` is still detected and stored as PNG, and bytes that aren't
  // a readable image at all (a `.png` that isn't one) are refused outright
  // rather than trusted (issue #1625).
  const detected = await detectImage(buffer)
  if (detected === null) {
    throw new Error(`File '${file.name}' is not a recognized image format`)
  }

  const validation = validateFile(
    { size: buffer.byteLength, name: file.name, type: detected.mimeType },
    options?.validation,
  )
  if (!validation.valid) {
    throw new Error(validation.error)
  }

  const contentType = detected.mimeType
  const storedName = withEffectiveExtension(file.name, contentType)

  const maxPixels = options?.validation?.maxPixels ?? DEFAULT_MAX_IMAGE_PIXELS
  if (detected.width * detected.height > maxPixels) {
    throw new Error(
      `Image dimensions ${detected.width}x${detected.height} exceed the maximum of ${maxPixels} pixels`,
    )
  }

  await claimStableKey(config, storageProviderName, storedName, options)
  for (const [name, transformation] of Object.entries(options?.transformations ?? {})) {
    await claimStableKey(
      config,
      storageProviderName,
      variantFilename(storedName, name, transformation, contentType),
      options,
    )
  }

  const provider = createStorageProvider(config, storageProviderName)
  const staging = stagingFor(config, storageProviderName, provider, options)
  const uploadName = staging
    ? stagingName(randomBytes(16).toString('hex'), basenameOf(storedName))
    : storedName

  const result = await provider.upload(buffer, uploadName, {
    contentType,
    metadata: options?.metadata,
  })

  let transformations: Record<string, ImageTransformationResult> | undefined
  if (options?.transformations) {
    try {
      transformations = await processImageTransformations(
        buffer,
        uploadName,
        options.transformations,
        provider,
        contentType,
      )
    } catch (error) {
      await deleteQuietly(provider, result.filename)
      throw error
    }
  }

  const metadata: ImageMetadata = {
    filename: staging ? stableNameOf(result.filename) : result.filename,
    originalFilename: file.name,
    url: staging ? provider.getUrl(stableNameOf(result.filename)) : result.url,
    mimeType: contentType,
    size: result.size,
    width: detected.width,
    height: detected.height,
    uploadedAt: new Date().toISOString(),
    storageProvider: storageProviderName,
    metadata: result.metadata,
    transformations: staging
      ? Object.fromEntries(
          Object.entries(transformations ?? {}).map(([name, variant]) => [
            name,
            {
              ...variant,
              filename: variant.filename && stableNameOf(variant.filename),
              url: variant.filename ? provider.getUrl(stableNameOf(variant.filename)) : variant.url,
            },
          ]),
        )
      : transformations,
  }
  if (staging) {
    const pairs: Array<[string, string]> = [[result.filename, metadata.filename]]
    for (const variant of Object.values(transformations ?? {})) {
      if (variant.filename) pairs.push([variant.filename, stableNameOf(variant.filename)])
    }
    registerStaged(metadata, provider, pairs)
  }
  return metadata
}

export async function deleteFile(
  config: OpenSaasConfig,
  storageProviderName: string,
  filename: string,
): Promise<void> {
  const provider = createStorageProvider(config, storageProviderName)
  await provider.delete(filename)
}

export async function deleteImage(config: OpenSaasConfig, metadata: ImageMetadata): Promise<void> {
  const provider = createStorageProvider(config, metadata.storageProvider)

  await provider.delete(metadata.filename)

  if (metadata.transformations) {
    for (const transformationResult of Object.values(metadata.transformations)) {
      // Prefer the key the provider's own upload recorded (issue #1619) — a
      // row written before `filename` existed on this shape falls back to
      // parsing `url`, same as before. The fallback is not itself a
      // containment boundary: `LocalStorageProvider.delete` (and any other
      // provider) is what refuses a name that resolves outside its root.
      const filename = transformationResult.filename ?? transformationResult.url.split('/').pop()
      if (filename) {
        await provider.delete(filename)
      }
    }
  }
}

/**
 * Builds the storage surface a `file()`/`image()` field writes through.
 *
 * `StorageUtils` types its option and metadata arguments as `unknown` because
 * core cannot name this package's types — core is this package's dependency,
 * not the other way round. This factory is the one place that re-narrows them,
 * so a consumer needing the surface (a test on `@opensaas/stack-core/testing`,
 * a custom context) does not have to write that conversion itself.
 *
 * @example
 * ```typescript
 * import { createStorageUtils } from '@opensaas/stack-storage/runtime'
 * import { createTestContext } from '@opensaas/stack-core/testing'
 *
 * // A config carrying plugins is a Promise, so resolve it once.
 * const resolved = await config
 *
 * const harness = await createTestContext(resolved, null, {
 *   storage: createStorageUtils(resolved),
 * })
 * ```
 */
export function createStorageUtils(config: OpenSaasConfig): StorageUtils {
  return {
    // `async` here isn't incidental: it turns a throw from `uploadFileOptions`
    // narrowing bad options into the same rejected promise validation and
    // upload failures already produce, rather than a synchronous throw at
    // call time that a caller awaiting the result would not catch.
    uploadFile: async (providerName, file, buffer, options) =>
      uploadFile(config, providerName, { file, buffer }, uploadFileOptions(options)),
    uploadImage: async (providerName, file, buffer, options) =>
      uploadImage(config, providerName, { file, buffer }, uploadImageOptions(options)),
    deleteFile: (providerName, filename) => deleteFile(config, providerName, filename),
    // Resolving on an unrecognised shape would make this surface *quieter*
    // than an application: the generated context always calls `deleteImage`,
    // so a test would pass over a value that throws in production. Refuse it
    // here, where the message can name the shape.
    deleteImage: async (metadata) => {
      if (!isImageMetadata(metadata)) {
        throw new Error(
          `deleteImage expected ImageMetadata, received ${describeMetadata(metadata)}`,
        )
      }
      return deleteImage(config, metadata)
    },
  }
}

function describeMetadata(value: unknown): string {
  if (value === null) return 'null'
  if (!isRecord(value)) return typeof value
  const keys = Object.keys(value)
  return keys.length === 0 ? 'an empty object' : `an object with keys: ${keys.join(', ')}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/**
 * Checks every member of {@link FileValidationOptions}, not just that
 * `validation` is an object.
 *
 * `isRecord(validation)` narrowed `unknown` to `FileValidationOptions` while
 * checking zero of its members: `{ maxFileSize: 'one megabyte' }` passed the
 * old check and reached `validateFile` as a real `FileValidationOptions`,
 * where `file.size > 'one megabyte'` is always `false` — validation silently
 * disabled rather than refused.
 */
function uploadFileOptions(options: unknown): UploadFileOptions | undefined {
  if (!isRecord(options)) return undefined
  const result: UploadFileOptions = {}
  const { validation, metadata } = options
  if (validation !== undefined) {
    if (!isFileValidationOptions(validation)) {
      throw new Error(
        `uploadFile validation options must be { maxFileSize?: number, maxPixels?: number, acceptedMimeTypes?: string[], acceptedExtensions?: string[] }, received ${describeMetadata(validation)}`,
      )
    }
    result.validation = validation
  }
  if (isRecord(metadata)) result.metadata = stringRecord(metadata)
  if (options.stageStable === true) result.stageStable = true
  const { claimStableKey: claim } = options
  if (typeof claim === 'function') {
    result.claimStableKey = async (key) => {
      await claim(key)
    }
  }
  return result
}

const IMAGE_TRANSFORMATION_FITS = ['cover', 'contain', 'fill', 'inside', 'outside']
const IMAGE_TRANSFORMATION_FORMATS = ['jpeg', 'png', 'webp', 'avif']
const IMAGE_TRANSFORMATION_CONFIG_KEYS = ['width', 'height', 'fit', 'format', 'quality']

/**
 * Same defect class as {@link isFileValidationOptions}, and the same fix:
 * every member checked, an unrecognised key or an array refused rather than
 * vacuously accepted, and `Number.isFinite` rather than bare `typeof` so a
 * `NaN` doesn't reach `transformImage`'s own `transformation.width ||
 * transformation.height` and `quality || 80` fallbacks as a false "unset".
 */
function isImageTransformationConfig(value: unknown): value is ImageTransformationConfig {
  return (
    isRecord(value) &&
    !Array.isArray(value) &&
    Object.keys(value).every((key) => IMAGE_TRANSFORMATION_CONFIG_KEYS.includes(key)) &&
    (value.width === undefined || isFiniteNumber(value.width)) &&
    (value.height === undefined || isFiniteNumber(value.height)) &&
    (value.fit === undefined ||
      (typeof value.fit === 'string' && IMAGE_TRANSFORMATION_FITS.includes(value.fit))) &&
    (value.format === undefined ||
      (typeof value.format === 'string' && IMAGE_TRANSFORMATION_FORMATS.includes(value.format))) &&
    (value.quality === undefined || isFiniteNumber(value.quality))
  )
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function uploadImageOptions(options: unknown): UploadImageOptions | undefined {
  const base = uploadFileOptions(options)
  if (!isRecord(options)) return base
  const { transformations } = options
  if (transformations === undefined) return base
  if (!isRecord(transformations)) {
    throw new Error(
      `uploadImage transformations must be a map of transformation name to { width?, height?, fit?, format?, quality? }, received ${describeMetadata(transformations)}`,
    )
  }
  const result: UploadImageOptions = { ...base, transformations: {} }
  for (const [name, transformation] of Object.entries(transformations)) {
    if (!isImageTransformationConfig(transformation)) {
      throw new Error(
        `uploadImage transformation '${name}' must be { width?: number, height?: number, fit?: 'cover' | 'contain' | 'fill' | 'inside' | 'outside', format?: 'jpeg' | 'png' | 'webp' | 'avif', quality?: number }, received ${describeMetadata(transformation)}`,
      )
    }
    result.transformations = { ...result.transformations, [name]: transformation }
  }
  return result
}

function stringRecord(value: Record<string, unknown>): Record<string, string> {
  const result: Record<string, string> = {}
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === 'string') result[key] = entry
  }
  return result
}

/**
 * Checks every required member of {@link ImageMetadata}, not just the ones
 * {@link deleteImage} happens to read.
 *
 * A `value is T` predicate is taken on trust by the compiler, so a partial
 * check hands the rest of the program a type it never established: checking
 * only `filename` and `url` let a value through with no `storageProvider`,
 * which `deleteImage` dereferences first and which surfaced as
 * `Storage provider 'undefined' not found in config` from deep inside the
 * provider registry.
 */
function isImageMetadata(value: unknown): value is ImageMetadata {
  return (
    isRecord(value) &&
    typeof value.filename === 'string' &&
    typeof value.originalFilename === 'string' &&
    typeof value.url === 'string' &&
    typeof value.mimeType === 'string' &&
    typeof value.size === 'number' &&
    typeof value.uploadedAt === 'string' &&
    typeof value.storageProvider === 'string' &&
    typeof value.width === 'number' &&
    typeof value.height === 'number' &&
    (value.metadata === undefined || isRecord(value.metadata)) &&
    (value.transformations === undefined ||
      (isRecord(value.transformations) &&
        Object.values(value.transformations).every(isImageTransformationResult)))
  )
}

function isImageTransformationResult(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.url === 'string' &&
    typeof value.width === 'number' &&
    typeof value.height === 'number' &&
    typeof value.size === 'number'
  )
}

export { parseFileFromFormData } from '../utils/upload.js'

// Provider registration API: hosts register optional/custom providers so
// createStorageProvider can construct them (see registry.ts).
export {
  registerStorageProvider,
  getStorageProviderFactory,
  hasStorageProvider,
  resetStorageProviderRegistry,
  type StorageProviderFactory,
} from './registry.js'
