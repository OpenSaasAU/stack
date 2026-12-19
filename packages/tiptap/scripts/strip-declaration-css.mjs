import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const cssImport = /^import ['"][^'"]+\.css['"];?\r?\n/gm

function declarations(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(directory, entry.name)
    if (entry.isDirectory()) return declarations(full)
    return entry.name.endsWith('.d.ts') ? [full] : []
  })
}

for (const file of declarations(path.resolve(process.argv[2] ?? 'dist'))) {
  const source = readFileSync(file, 'utf8')
  const stripped = source.replace(cssImport, '')
  if (stripped !== source) writeFileSync(file, stripped)
}
