import type { PatternReport, Violation } from './pattern.js'

/** One pattern's results as `opensaas graph publish` sends them. */
export interface GraphPublishPattern {
  name: string
  description: string
  exemplars: string[]
  violations: Violation[]
}

/** The JSON body `opensaas graph publish` posts to the results store. */
export interface GraphPublishPayload {
  repository: string
  commit: string
  patterns: GraphPublishPattern[]
}

/** Build the publish payload from pattern reports, leaving out each module's local path. */
export function buildPublishPayload(
  repository: string,
  commit: string,
  reports: PatternReport[],
): GraphPublishPayload {
  return {
    repository,
    commit,
    patterns: reports.map((report) => ({
      name: report.name,
      description: report.description,
      exemplars: report.exemplars,
      violations: report.violations.map((v) => ({
        file: v.file,
        chain: v.chain,
        reason: v.reason,
      })),
    })),
  }
}

const HEADER_SAFE_TOKEN = /^[\x21-\x7e]+$/
const ERROR_CODE = /^[A-Z][A-Z0-9_]*$/

function errorCode(cause: unknown): string | null {
  if (!(cause instanceof Error) || !('code' in cause)) return null
  const { code } = cause
  return typeof code === 'string' && ERROR_CODE.test(code) ? code : null
}

/** POST the payload with a bearer token, throwing on a failed request or a non-2xx answer. */
export async function postPublishPayload(
  url: string,
  token: string,
  payload: GraphPublishPayload,
): Promise<void> {
  if (!HEADER_SAFE_TOKEN.test(token)) {
    throw new Error('The publish token contains a character not allowed in an HTTP header')
  }
  let response: Response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    })
  } catch (error) {
    const code = errorCode(error instanceof Error ? error.cause : undefined)
    throw new Error(
      code
        ? `Publish request failed: ${code}`
        : 'Publish request failed: the request could not be sent to the publish URL',
    )
  }
  if (!response.ok) {
    const body = await response.text()
    throw new Error(`Publish failed: ${response.status} ${response.statusText}\n${body}`)
  }
}
