export function signedOAuthQuery(search: string): string {
  const params = new URLSearchParams(search)
  const signedNames = new Set(params.getAll('ba_param'))
  const signed = new URLSearchParams()
  for (const [key, value] of params.entries()) {
    if (key === 'sig' || key === 'ba_param' || signedNames.has(key)) signed.append(key, value)
  }
  return signed.toString()
}
