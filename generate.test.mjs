import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { generate } from './generate.mjs'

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
  assert.ok(html.includes('data-from="A%26B" d="M120,0 L480,0"'))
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
  assert.ok(html.includes('data-from="2" d="M1480,-442'))
  assert.ok(html.includes('L0,-442" class="back"'))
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
  assert.ok(html.includes('d="M0,442 L0,638"'))
  assert.ok(html.includes('d="M-215,1080 L-320,1080 Q-370,1080 -370,1030'))
  assert.ok(html.includes('L-215,0"'))
})
