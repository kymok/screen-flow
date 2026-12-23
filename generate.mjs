import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, relative, resolve, sep } from 'node:path'
import { diagram } from './diagram.mjs'

export function generate(config, baseDir = process.cwd()) {
  const output = resolve(baseDir, config.output ?? 'index.html')
  const images = new Map()
  for (const [id, file] of Object.entries(config.screens)) {
    const path = resolve(baseDir, file)
    if (existsSync(path)) {
      images.set(id, relative(dirname(output), path).split(sep).map(encodeURIComponent).join('/'))
    }
  }
  const svg = diagram(config, images)
  const template = readFileSync(new URL('./viewer.html', import.meta.url), 'utf8')
  mkdirSync(dirname(output), { recursive: true })
  writeFileSync(
    output,
    template.replace('<!-- diagram -->', () => svg),
  )
  return output
}
