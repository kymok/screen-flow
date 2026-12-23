import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { diagram, focusScale, targetsTip } from './diagram.mjs'
import { generate, column, row, space } from './generate.mjs'

function render(t, config, files = Object.values(config.screens)) {
  const dir = mkdtempSync(join(tmpdir(), 'screen-flow-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const file of files) writeFileSync(join(dir, file), '')
  return readFileSync(generate(config, dir), 'utf8')
}

test('relative image URLs, string IDs, custom dimensions and a gap', (t) => {
  const html = render(t, {
    output: 'out/index.html',
    screens: { 'A&B': 'a #1.png', next: 'next.png' },
    layout: [{ row: 0, col: 0, screens: ['A&B', null, 'next'] }],
    screenSize: { width: 200, height: 400 },
    spacing: { horizontal: 100, vertical: 120 },
    connections: [{ chain: ['A&B', 'next'] }],
  })
  assert.ok(html.includes('data-screen="A%26B"'))
  assert.ok(html.includes('>A&amp;B</text>'))
  assert.ok(html.includes('href="../a%20%231.png" width="200" height="400"'))
  assert.ok(html.includes('data-screen="next" transform="translate(500 -200)"'))
  assert.ok(html.includes('data-from="A%26B" d="M108,0 L492,0"'))
})

test('missing files leave gaps and remove only incident links', (t) => {
  const html = render(
    t,
    {
      screens: { 0: '0.png', 1: '1.png', 2: '2.png' },
      layout: [{ row: 0, col: 0, screens: [0, 1, 2] }],
      connections: [{ chain: [0, 1, 2] }, { from: 2, to: 0, route: 'above' }],
    },
    ['0.png', '2.png'],
  )
  assert.ok(!html.includes('data-screen="1"'))
  assert.ok(html.includes('data-screen="2" transform="translate(1285 -422)"'))
  assert.equal(html.match(/<path data-from=/g).length, 1)
  assert.ok(html.includes('data-from="2" d="M1480,-430'))
  assert.ok(html.includes('L0,-430" class="back"'))
})

test('explicit turns and vertical connections use the requested screen edges', (t) => {
  const html = render(t, {
    screens: { a: 'a.png', b: 'b.png' },
    layout: [
      { row: 0, col: 0, screens: ['a'] },
      { row: 1, col: 0, screens: ['b'] },
    ],
    connections: [
      { from: 'a', to: 'b' },
      {
        from: 'b',
        to: 'a',
        exit: 'left',
        enter: 'left',
        via: [
          [-0.5, 1],
          [-0.5, 0],
        ],
      },
    ],
  })
  assert.ok(html.includes('d="M0,430 L0,650"'))
  assert.ok(html.includes('d="M-203,1080 L-320,1080 Q-370,1080 -370,1030'))
  assert.ok(html.includes('L-203,0"'))
})

test('the viewer embeds Inter and both endpoints of each themed arrow', (t) => {
  const config = {
    screens: { home: 'home.png', 'A&B': 'detail.png' },
    layout: [{ row: 0, col: 0, screens: ['home', 'A&B'] }],
    connections: [{ from: 'home', to: 'A&B' }],
  }
  const html = render(t, config)
  assert.match(html, /data-from="home"[^>]+data-to="A%26B"/)
  assert.ok(html.includes('--theme: #3E63DD;'))
  assert.ok(html.includes('data:font/woff2;base64,d09GMg'))
  assert.ok(html.includes('SIL OPEN FONT LICENSE'))
  assert.ok(!html.includes('url(./files/'))
  assert.ok(render(t, { ...config, themeColor: '#aa0033' }).includes('--theme: #aa0033;'))
  assert.throws(() => render(t, { ...config, themeColor: 'invalid' }), /themeColor/)
})

function mixed(t, vertical = 120) {
  const dir = mkdtempSync(join(tmpdir(), 'screen-flow-stack-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const [name, w, h] of [
    ['a', 400, 800],
    ['b', 640, 360],
    ['c', 180, 220],
    ['d', 500, 300],
  ]) {
    const header = Buffer.from('89504e470d0a1a0a0000000d494844520000000000000000', 'hex')
    header.writeUInt32BE(w, 16)
    header.writeUInt32BE(h, 20)
    writeFileSync(join(dir, name + '.png'), header)
  }
  return (layout, connections = []) =>
    readFileSync(
      generate(
        {
          screens: {
            missing: 'missing.png',
            a: 'a.png',
            b: 'b.png',
            c: { src: 'c.png', scale: 1 },
            d: 'd.png',
          },
          scale: 0.5,
          spacing: { horizontal: 100, vertical },
          layout,
          connections,
        },
        dir,
      ),
      'utf8',
    )
}

test('a branch aligns the left edges, uses actual PNG sizes and anchors at the edges', (t) => {
  const html = mixed(t)(row('a', column('b', 'c'), 'd'), [
    { from: 'a', to: 'b' },
    { from: 'a', to: 'c' },
    { from: 'b', to: 'c' },
  ])
  assert.ok(html.includes('data-screen="a" transform="translate(0 0)"'))
  assert.ok(html.includes('data-screen="b" transform="translate(300 0)"'))
  assert.ok(html.includes('data-screen="c" transform="translate(300 300)"'))
  assert.ok(html.includes('data-screen="d" transform="translate(720 0)"'))
  assert.ok(html.includes('href="b.png" width="320" height="180"'))
  assert.ok(html.includes('href="c.png" width="180" height="220"'))
  assert.ok(html.includes('M208,75 L292,75"'))
  assert.match(html, /M208,200 [^"]*L292,410"/)
  assert.match(html, /M460,188 [^"]*L390,292"/)
})

test('nested rows use the tallest child and space adds only its own size', (t) => {
  const html = mixed(t)(column(row('a', space(25), 'b'), space(60), row('c', 'd')))
  assert.ok(html.includes('data-screen="b" transform="translate(325 0)"'))
  assert.ok(html.includes('data-screen="c" transform="translate(0 580)"'))
  assert.ok(html.includes('data-screen="d" transform="translate(280 580)"'))
})

test('a missing PNG reserves its fallback size and an invalid PNG is reported', (t) => {
  const html = mixed(t)(row('missing', 'b'), [{ from: 'missing', to: 'b' }])
  assert.ok(html.includes('data-screen="b" transform="translate(490 0)"'))
  assert.ok(!html.includes('<path data-from='))
  assert.throws(() => render(t, { screens: { a: 'a.png' }, layout: row('a') }), /Invalid PNG header/)
})

test('short vertical offsets use a single cubic with horizontal end tangents', (t) => {
  const path = (dy, options = {}) => {
    const html = render(t, {
      screens: { a: 'a.png', b: 'b.png' },
      screenSize: { width: 200, height: 200 },
      spacing: { horizontal: 140, vertical: 200 },
      layout: [
        { row: 0, col: 0, screens: ['a'] },
        { row: dy / 400, col: 1, screens: ['b'] },
      ],
      connections: [{ from: 'a', to: 'b', ...options }],
    })
    return html.match(/data-from="a" d="([^"]+)"/)[1]
  }
  assert.equal(path(0), 'M108,0 L232,0')
  assert.equal(path(2), 'M108,0 C170,0 170,2 232,2')
  assert.equal(path(-99), 'M108,0 C170,0 170,-99 232,-99')
  assert.match(path(100), / Q/)
  assert.match(path(-101), / Q/)
  assert.match(path(20, { viaRow: 0.5 }), / Q/)
  assert.match(path(20, { via: [[0.5, 0], [0.5, 0.05]] }), / Q/)
})

test('return paths leave two full radii above both top anchors', (t) => {
  const html = mixed(t, 800)(row('a', 'b'), [{ from: 'b', to: 'a', route: 'above' }])
  assert.ok(html.includes('M460,-8 L460,-58 Q460,-108 410,-108 L150,-108 Q100,-108 100,-58 L100,-8'))
})

test('only links touching the top of a screen carry geometry for title clearance', (t) => {
  const html = mixed(t)(row(column('a', 'b'), 'c'), [
    { from: 'a', to: 'b' },
    { from: 'b', to: 'a' },
    { from: 'a', to: 'c' },
    { from: 'c', to: 'a', route: 'above' },
  ])
  const links = [...html.matchAll(/data-top='([^']+)'/g)].map((match) => JSON.parse(match[1]))
  assert.deepEqual(links.map(({ start, end }) => [start, end]), [
    [false, true],
    [true, false],
    [true, true],
  ])
  assert.equal(links[0].bend, 'between')
  assert.equal(links[2].bend, 'above')
  assert.match(html, /function route\(points, radiusLimit\)/)
})

test('each arrow has a pointer target linked to its rendered path', (t) => {
  const html = mixed(t)(row('a', 'b', 'c'), [{ chain: ['a', 'b', 'c'] }])
  const ids = [...html.matchAll(/<path data-from="[^"]+"[^>]* id="([^"]+)"/g)].map((match) => match[1])
  assert.equal(new Set(ids).size, 2)
  for (const id of ids) assert.ok(html.includes(`<use href="#${id}" class="hit"/>`))
})

test('focus uses one scale for the first 18 of 20 screens and fits both kinds of outlier', () => {
  const small = { width: 200, height: 300 }
  const regular = { width: 400, height: 500 }
  const tall = { width: 400, height: 1000 }
  const wide = { width: 2000, height: 500 }
  const sizes = [wide, regular, tall, ...Array(17).fill(small)]
  const zoom = (target) => focusScale(sizes, target, 1000, 1000)
  assert.equal(zoom(small), 1.6)
  assert.equal(zoom(regular), 1.6)
  assert.equal(zoom(tall), 0.8)
  assert.equal(zoom(wide), 0.4)
})

test('focus rounds up the rank and adapts to the viewport aspect ratio', () => {
  const small = { width: 100, height: 100 }
  const wide = { width: 400, height: 200 }
  const sizes = [small, wide]
  assert.equal(focusScale(sizes, small, 500, 1000), 1)
  assert.equal(focusScale(sizes, small, 1000, 500), 2)
  assert.equal(focusScale([small], small, 500, 500), 4)
})

test('one off-screen endpoint takes precedence even near the visible end', () => {
  const inside = { x: 20, y: 20 }
  for (const outside of [{ x: -1, y: 20 }, { x: 20, y: 101 }]) {
    assert.equal(targetsTip([inside, outside], inside, 100, 100), true)
    assert.equal(targetsTip([outside, inside], inside, 100, 100), false)
  }
})

test('two off-screen ends split at the visible midpoint, including partial segments', () => {
  const points = [{ x: -300, y: 20 }, { x: 110, y: 20 }]
  assert.equal(targetsTip(points, { x: 49, y: 20 }, 100, 100), false)
  assert.equal(targetsTip(points, { x: 51, y: 20 }, 100, 100), true)
})

test('a bent arrow excludes the gap between two visible sections', () => {
  // Visible lengths are 40 and 100. The midpoint is 30 px into the second section.
  const points = [
    { x: -80, y: 20 },
    { x: 20, y: 20 },
    { x: 20, y: -80 },
    { x: 120, y: -80 },
    { x: 120, y: 20 },
    { x: 120, y: 120 },
  ]
  assert.equal(targetsTip(points, { x: 120, y: 29 }, 150, 100), false)
  assert.equal(targetsTip(points, { x: 120, y: 31 }, 150, 100), true)
})

test('same-row arrows use the lower quartile and adjust only the shorter endpoint', () => {
  // The second shortest of five visible heights is 400. The missing placeholder is excluded.
  const heights = [600, 800, 400, 300, 700]
  const images = new Map(
    heights.map((height, i) => [String(i), { href: i + '.png', width: 100, height }]),
  )
  const config = {
    screens: { ...Object.fromEntries(images), missing: 'missing.png' },
    screenSize: { width: 100, height: 100 },
    spacing: { horizontal: 100 },
    layout: row(0, 1, row(2, 3), 4, 'missing'),
    connections: [{ chain: [0, 1, 2, 3, 4] }],
  }
  const svg = diagram(config, images)
  assert.ok(svg.includes('M108,200 L192,200"'))
  assert.ok(svg.includes('M308,200 L392,200"'))
  assert.ok(svg.includes('M508,200 C550,200 550,150 592,150"'))
  assert.ok(svg.includes('M708,150 C750,150 750,200 792,200"'))
})
