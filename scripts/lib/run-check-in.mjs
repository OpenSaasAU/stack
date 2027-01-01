import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptsDir = path.resolve(fileURLToPath(import.meta.url), '../..')

export function runCheckIn(script, files) {
  const repository = mkdtempSync(path.join(tmpdir(), 'check-script-'))
  try {
    for (const [file, content] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(repository, file)), { recursive: true })
      writeFileSync(path.join(repository, file), content)
    }
    spawnSync('git', ['init', '--quiet'], { cwd: repository })
    const copy = path.join(repository, 'scripts', script)
    mkdirSync(path.dirname(copy), { recursive: true })
    cpSync(path.join(scriptsDir, script), copy)
    const { status, stdout, stderr } = spawnSync(process.execPath, [copy], { encoding: 'utf8' })
    return { status, output: stdout + stderr }
  } finally {
    rmSync(repository, { recursive: true, force: true })
  }
}
