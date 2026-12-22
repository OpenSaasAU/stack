const FENCE = /^```(\S+) title="([^"]+)"\n([\s\S]*?)^```$/gm

export function recipeBlocks(markdown) {
  return Array.from(markdown.matchAll(FENCE), ([, language, file, content]) => ({
    kind: language === 'diff' ? 'diff' : 'file',
    file,
    content,
  }))
}
