// Round each turn without changing the direction at either end.
function route(points) {
  function towards([x, y], [tx, ty]) {
    const radius = Math.min(50, Math.hypot(tx - x, ty - y) / 2)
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
  const { width, height } = config.screenSize ?? { width: 390, height: 844 }
  const { horizontal, vertical } = config.spacing ?? { horizontal: 350, vertical: 236 }
  const step = width + horizontal
  const row = height + vertical
  const side = width / 2 + 20
  const end = height / 2 + 20
  const centres = new Map()
  for (const lane of config.layout) {
    lane.screens.forEach((id, i) => {
      if (id === null) return
      if (!Object.hasOwn(config.screens, id)) throw new Error('Unknown screen: ' + id)
      if (centres.has(String(id))) throw new Error('Duplicate position for screen: ' + id)
      centres.set(String(id), [(lane.col + i) * step, lane.row * row])
    })
  }

  function anchor([x, y], edge) {
    switch (edge) {
      case 'top':
        return [x, y - end]
      case 'bottom':
        return [x, y + end]
      case 'left':
        return [x - side, y]
      case 'right':
        return [x + side, y]
      default:
        throw new Error('Unknown edge: ' + edge)
    }
  }

  const paths = []
  function connect(from, to, options = {}) {
    const start = centres.get(String(from))
    const target = centres.get(String(to))
    if (!start || !target) throw new Error('Missing layout for screen: ' + (!start ? from : to))
    if (!images.has(String(from)) || !images.has(String(to))) return

    const [x, y] = start
    const [tx, ty] = target
    const { via, viaRow } = options
    const above = options.route === 'above' || (!via && tx < x)
    let exit = 'right'
    let enter = 'left'
    const corners = []
    if (via) {
      exit = options.exit ?? exit
      enter = options.enter ?? enter
      for (const [col, line] of via) corners.push([col * step, line * row])
    } else if (above) {
      exit = enter = 'top'
      const top = Math.min(y, ty) - row * 0.55
      corners.push([x, top], [tx, top])
    } else if (tx === x) {
      exit = ty > y ? 'bottom' : 'top'
      enter = ty > y ? 'top' : 'bottom'
    } else {
      // Branches from the same screen share a horizontal stem.
      const split = x + step / 2
      const join = tx - step / 2
      if (viaRow !== undefined) {
        corners.push([split, y], [split, viaRow * row], [join, viaRow * row], [join, ty])
      } else if (y !== ty) {
        corners.push([split, y], [split, ty])
      }
    }
    const d = route([anchor(start, exit), ...corners, anchor(target, enter)])
    const kind = above || tx < x ? 'back' : 'forward'
    paths.push(`<path data-from="${encodeURIComponent(from)}" d="${d}" class="${kind}"/>`)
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
  for (const [id, [x, y]] of centres) {
    if (!images.has(id)) continue
    const label = config.label?.(id) ?? id
    screens.push(`<g data-screen="${encodeURIComponent(id)}" transform="translate(${x - width / 2} ${y - height / 2})">
      <text y="-26">${escapeText(label)}</text>
      <image href="${images.get(id)}" width="${width}" height="${height}"/>
    </g>`)
  }
  return `<g class="links">${paths.join('\n')}</g>\n${screens.join('\n')}`
}
