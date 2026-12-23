import { layoutScreens } from './layout.mjs'

const cornerRadius = 50
const screenGap = 8

// Rank whole screens so wide and tall outliers count toward the same 10% allowance.
export function focusScale(sizes, target, viewportWidth, viewportHeight) {
  const ratio = ({ width, height }) => Math.max(width / viewportWidth, height / viewportHeight)
  const ratios = sizes.map(ratio).sort((a, b) => a - b)
  const p90 = ratios[Math.ceil(ratios.length * 0.9) - 1]
  return 0.8 / Math.max(p90, ratio(target))
}

// Points are sampled at equal distances along the path in viewport coordinates.
export function targetsTip(points, pointer, width, height) {
  const visible = ({ x, y }) => x >= 0 && x <= width && y >= 0 && y <= height
  const tailVisible = visible(points[0])
  const tipVisible = visible(points.at(-1))
  if (tailVisible !== tipVisible) return tailVisible

  // When both ends are outside, count only the fraction of each segment inside the viewport.
  function interval(start, delta, limit) {
    if (delta === 0) return start >= 0 && start <= limit ? [0, 1] : [1, 0]
    const a = -start / delta
    const b = (limit - start) / delta
    return [Math.min(a, b), Math.max(a, b)]
  }

  let total = 0
  let position = 0
  let nearest = Infinity
  for (let i = 1; i < points.length; i++) {
    const { x, y } = points[i - 1]
    const dx = points[i].x - x
    const dy = points[i].y - y
    let start = 0
    let end = 1
    if (!tailVisible) {
      const [left, right] = interval(x, dx, width)
      const [top, bottom] = interval(y, dy, height)
      start = Math.max(0, left, top)
      end = Math.min(1, right, bottom)
      if (end <= start) continue
    }
    const px = pointer.x - x
    const py = pointer.y - y
    const t = Math.max(start, Math.min(end, (px * dx + py * dy) / (dx * dx + dy * dy || 1)))
    const distance = Math.hypot(px - t * dx, py - t * dy)
    if (distance < nearest) {
      nearest = distance
      position = total + (t - start)
    }
    total += end - start
  }
  return position >= total / 2
}

// Round each turn without changing the direction at either end.
export function route(points, radiusLimit) {
  function towards([x, y], [tx, ty]) {
    const radius = Math.min(radiusLimit, Math.hypot(tx - x, ty - y) / 2)
    return [x + Math.sign(tx - x) * radius, y + Math.sign(ty - y) * radius]
  }
  let path = 'M' + points[0]
  for (let i = 1; i < points.length - 1; i++) {
    const corner = points[i]
    path += ' L' + towards(corner, points[i - 1]) + ' Q' + corner + ' ' + towards(corner, points[i + 1])
  }
  return path + ' L' + points.at(-1)
}

function escapeText(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

export function diagram(config, images) {
  const { horizontal = 350, vertical = 236 } = config.spacing ?? {}
  const { boxes, unitX, unitY } = layoutScreens(config, images, horizontal, vertical)
  const insetX = Math.min(screenGap, horizontal / 4)
  const insetY = Math.min(screenGap, vertical / 4)

  // Nested rows can share a top edge. Count only screenshots present in the diagram.
  const heightsByRow = new Map()
  for (const [id, { y, height }] of boxes) {
    if (!images.has(id)) continue
    if (!heightsByRow.has(y)) heightsByRow.set(y, [])
    heightsByRow.get(y).push(height)
  }
  const rowHeights = new Map()
  for (const [y, heights] of heightsByRow) {
    heights.sort((a, b) => a - b)
    rowHeights.set(y, heights[Math.ceil(heights.length * 0.25) - 1])
  }

  function anchor({ x, y, width, height }, edge, sideY) {
    switch (edge) {
      case 'top':
        return [x + width / 2, y - insetY]
      case 'bottom':
        return [x + width / 2, y + height + insetY]
      case 'left':
        return [x - insetX, sideY]
      case 'right':
        return [x + width + insetX, sideY]
      default:
        throw new Error('Unknown edge: ' + edge)
    }
  }

  const paths = []
  function connect(from, to, options = {}) {
    const start = boxes.get(String(from))
    const target = boxes.get(String(to))
    if (!start || !target) throw new Error('Missing layout for screen: ' + (!start ? from : to))
    if (!images.has(String(from)) || !images.has(String(to))) return

    const x = start.x + start.width / 2
    const tx = target.x + target.width / 2
    const { via, viaRow } = options
    const above = options.route === 'above' || (!via && target.x + target.width <= start.x)
    const align = !via && viaRow === undefined && !above && start.y === target.y
    const referenceHeight = align ? rowHeights.get(start.y) : Infinity
    const y = start.y + Math.min(start.height, referenceHeight) / 2
    const ty = target.y + Math.min(target.height, referenceHeight) / 2
    let exit = 'right'
    let enter = 'left'
    const corners = []
    let curve = false
    if (via) {
      exit = options.exit ?? exit
      enter = options.enter ?? enter
      for (const [col, line] of via) corners.push([col * unitX, line * unitY])
    } else if (above) {
      exit = enter = 'top'
      const clearance = Array.isArray(config.layout) ? unitY * 0.55 - start.height / 2 : 0
      // Each corner can use at most half the vertical segment after the anchor inset.
      const top = Math.min(start.y, target.y) - Math.max(clearance, insetY + 2 * cornerRadius)
      corners.push([x, top], [tx, top])
    } else if (target.x < start.x + start.width) {
      exit = ty > y ? 'bottom' : 'top'
      enter = ty > y ? 'top' : 'bottom'
      if (x !== tx) {
        const mid =
          ty > y ? (start.y + start.height + target.y) / 2 : (target.y + target.height + start.y) / 2
        corners.push([x, mid], [tx, mid])
      }
    } else {
      // Branches from the same screen share a horizontal stem.
      const split = start.x + start.width + horizontal / 2
      const join = target.x - horizontal / 2
      if (viaRow !== undefined) {
        corners.push([split, y], [split, viaRow * unitY], [join, viaRow * unitY], [join, ty])
      } else if (y !== ty) {
        if (Math.abs(ty - y) < 2 * cornerRadius) curve = true
        else corners.push([split, y], [split, ty])
      }
    }
    const first = anchor(start, exit, y)
    const last = anchor(target, enter, ty)
    const points = [first, ...corners, last]
    let d
    if (curve) {
      // A single S curve keeps both tangents horizontal when two turns won't fit.
      const mid = (first[0] + last[0]) / 2
      d = `M${first} C${mid},${y} ${mid},${ty} ${last}`
    } else {
      d = route(points, cornerRadius)
    }
    const kind = above || (via && tx < x) ? 'back' : 'forward'
    // Keep the original geometry for the viewer, which knows the rendered title bounds.
    let metadata = ''
    if (exit === 'top' || enter === 'top') {
      const top = { points, start: exit === 'top', end: enter === 'top', radius: cornerRadius }
      if (!via && corners.length) top.bend = above ? 'above' : 'between'
      metadata = ` data-top='${JSON.stringify(top)}'`
    }
    const id = 'arrow-' + paths.length
    paths.push(
      `<g class="arrow">
        <path data-from="${encodeURIComponent(from)}" d="${d}" class="${kind}" data-to="${encodeURIComponent(to)}"${metadata} id="${id}"/>
        <use href="#${id}" class="hit"/>
      </g>`,
    )
  }

  for (const connection of config.connections ?? []) {
    const { chain, from, to } = connection
    if (chain) {
      for (let i = 1; i < chain.length; i++) connect(chain[i - 1], chain[i])
    } else {
      connect(from, to, connection)
    }
  }

  const screens = []
  for (const [id, { x, y, width, height }] of boxes) {
    if (!images.has(id)) continue
    const label = config.label?.(id) ?? id
    screens.push(`<g data-screen="${encodeURIComponent(id)}" transform="translate(${x} ${y})">
      <text y="-26">${escapeText(label)}</text>
      <image href="${images.get(id).href}" width="${width}" height="${height}"/>
    </g>`)
  }
  return `<g class="links">${paths.join('\n')}</g>\n${screens.join('\n')}`
}
