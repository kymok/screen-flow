export const row = (...children) => ({ type: 'row', children })
export const column = (...children) => ({ type: 'column', children })
export const space = (size) => ({ type: 'space', size })

export function layoutScreens(config, images, horizontal, vertical) {
  const boxes = new Map()
  const fallback = config.screenSize ?? { width: 390, height: 844 }

  function add(id, x, y, { width, height }) {
    if (!Object.hasOwn(config.screens, id)) throw new Error('Unknown screen: ' + id)
    if (boxes.has(String(id))) throw new Error('Duplicate position for screen: ' + id)
    boxes.set(String(id), { x, y, width, height })
  }

  // With top and left alignment we can place each child as soon as its origin is known.
  function place(node, x, y) {
    if (typeof node === 'string' || typeof node === 'number') {
      const size = images.get(String(node)) ?? fallback
      add(node, x, y, size)
      return size
    }
    if (node?.type !== 'row' && node?.type !== 'column')
      throw new Error('Expected a row, column or screen ID')
    const across = node.type === 'row'
    let width = 0
    let height = 0
    let needsGap = false
    for (const child of node.children) {
      if (child?.type === 'space') {
        if (!Number.isFinite(child.size) || child.size < 0)
          throw new Error('Expected a non-negative space')
        if (across) width += child.size
        else height += child.size
        continue
      }
      if (needsGap) {
        if (across) width += horizontal
        else height += vertical
      }
      const size = place(child, across ? x + width : x, across ? y : y + height)
      width = across ? width + size.width : Math.max(width, size.width)
      height = across ? Math.max(height, size.height) : height + size.height
      needsGap = true
    }
    return { width, height }
  }

  if (!Array.isArray(config.layout)) {
    place(config.layout, 0, 0)
    return { boxes, unitX: 1, unitY: 1 }
  }

  // Fixed-grid coordinates and waypoints are measured in cells centered on the images.
  const { width, height } = fallback
  const unitX = width + horizontal
  const unitY = height + vertical
  for (const lane of config.layout) {
    lane.screens.forEach((id, i) => {
      if (id !== null)
        add(id, (lane.col + i) * unitX - width / 2, lane.row * unitY - height / 2, fallback)
    })
  }
  return { boxes, unitX, unitY }
}
