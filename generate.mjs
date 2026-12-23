import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  writeFileSync,
} from 'node:fs'
import { dirname, relative, resolve, sep } from 'node:path'
import { diagram, focusScale, route, targetsTip } from './diagram.mjs'

export { row, column, space } from './layout.mjs'

function pngSize(path, scale) {
  if (!Number.isFinite(scale) || scale <= 0) throw new Error('Expected a positive scale for ' + path)
  // The first 24 bytes contain the PNG signature and the IHDR dimensions.
  const header = Buffer.alloc(24)
  const fd = openSync(path, 'r')
  try {
    readSync(fd, header)
  } finally {
    closeSync(fd)
  }
  const width = header.readUInt32BE(16)
  const height = header.readUInt32BE(20)
  if (header.toString('hex', 0, 16) !== '89504e470d0a1a0a0000000d49484452' || !width || !height) {
    throw new Error('Invalid PNG header: ' + path)
  }
  return { width: width * scale, height: height * scale }
}

const inter = new URL('./inter/', import.meta.url)
function fontStyles() {
  const license = readFileSync(new URL('LICENSE', inter), 'utf8')
  const css = readFileSync(new URL('index.css', inter), 'utf8')
  return (
    `/* ${license} */\n` +
    css.replace(/url\(([^)]+)\)/g, (_, file) => {
      const data = readFileSync(new URL(file, inter), 'base64')
      return `url(data:font/woff2;base64,${data})`
    })
  )
}

export function generate(config, baseDir = process.cwd()) {
  const output = resolve(baseDir, config.output ?? 'index.html')
  const images = new Map()
  for (const [id, file] of Object.entries(config.screens)) {
    const { src, scale = config.scale ?? 1 } = typeof file === 'string' ? { src: file } : file
    const path = resolve(baseDir, src)
    if (existsSync(path)) {
      const href = relative(dirname(output), path).split(sep).map(encodeURIComponent).join('/')
      const size = Array.isArray(config.layout) ? config.screenSize : pngSize(path, scale)
      images.set(id, { href, ...size })
    }
  }
  const themeColor = config.themeColor ?? '#3E63DD'
  if (!/^#[0-9a-f]{6}$/i.test(themeColor)) throw new Error('Expected themeColor in #RRGGBB format')
  const svg = diagram(config, images)
  const template = readFileSync(new URL('./viewer.html', import.meta.url), 'utf8')
  mkdirSync(dirname(output), { recursive: true })
  writeFileSync(
    output,
    template
      .replace('/* inter */', fontStyles)
      .replace('/* theme */', themeColor)
      .replace('/* route */', () => route.toString())
      .replace('/* focusScale */', () => focusScale.toString())
      .replace('/* targetsTip */', () => targetsTip.toString())
      .replace('<!-- diagram -->', () => svg),
  )
  return output
}
