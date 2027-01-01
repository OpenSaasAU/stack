const MARKER = /\bHolds for stack (\S+)/g
const MINOR = /^\d+\.\d+$/
const MARKDOWN_LINK = /\[([^\]]*)\]\([^)]*\)/g

export interface OutdatedMarker {
  where: string
  text: string
  version: string
}

function plainText(text: string): string {
  return text
    .replace(MARKDOWN_LINK, '$1')
    .replace(/^[\s|]+/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * The "Holds for stack X.Y" markers in a file that name another minor version than the installed
 * one. Throws when the file has none, or when one names no major and minor version.
 */
export function markersToReview(
  file: string,
  content: string,
  installed: string,
): OutdatedMarker[] {
  const markers = content.split('\n').flatMap((line, index) => {
    let textStart = 0
    return [...line.matchAll(MARKER)].map((match) => {
      const where = `${file} line ${index + 1}`
      const version = match[1].replace(/[.,;]$/, '')
      if (!MINOR.test(version)) {
        throw new Error(
          `${where}: "Holds for stack ${match[1]}" must name a major and minor version, such as 0.50`,
        )
      }
      const text = plainText(line.slice(textStart, match.index))
      textStart = match.index + match[0].length
      return { where, text, version }
    })
  })
  if (markers.length === 0) throw new Error(`${file} has no "Holds for stack" marker`)
  return markers.filter(({ version }) => version !== installed)
}
