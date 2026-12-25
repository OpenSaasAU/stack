const HEADER_SAFE_TOKEN = /^[\x21-\x7e]+$/
const ERROR_CODE = /^[A-Z][A-Z0-9_]*$/

export function isHeaderSafe(token: string): boolean {
  return HEADER_SAFE_TOKEN.test(token)
}

/** The system error code behind a failed `fetch`, such as `ECONNREFUSED`, if it has one. */
export function fetchErrorCode(error: unknown): string | null {
  const cause = error instanceof Error ? error.cause : undefined
  if (!(cause instanceof Error) || !('code' in cause)) return null
  const { code } = cause
  return typeof code === 'string' && ERROR_CODE.test(code) ? code : null
}
