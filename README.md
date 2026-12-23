# screen-flow

Generate interactive screen flow diagrams from screenshots.

Define the layout and connections between screens in a JavaScript configuration file. `screen-flow` generates an HTML file that you can open directly in your browser.

![Twenty screens in a reading app with incoming and outgoing arrows highlighted for the book screen](docs/example.png)

The [Folio example](examples/folio/flow.config.mjs) connects 20 screens with a common width of 390 px and a minimum height of 844 px. Select `book` to see two ways to reach it, from the library or search results, and two ways to continue, to the reader or a preview.

To explore the example locally, run this command from the repository root and open the printed URL.

```sh
node cli.mjs examples/folio/flow.config.mjs
```

## Features

- Arrange screenshots of different sizes in nested rows and columns
- Define transitions, branches, and return paths
- Customize arrow routing with intermediate waypoints
- Pan and zoom across the diagram
- Highlight incoming and outgoing transitions by clicking a screen
- Regenerate diagrams without recapturing screenshots
- Zero runtime dependencies

## Installation

```sh
npm install --save-dev git+ssh://git@github.com/kymok/screen-flow.git
```

Requires Node.js and SSH access to the repository.

## Quick start

Save your PNGs in `screenshots/` using the screen IDs as filenames, such as `home.png` and `library.png`. Create `flow.config.mjs` alongside that directory. The [sample PNGs](examples/folio/screenshots) use the IDs below.

```js
// flow.config.mjs
import { row, column } from 'screen-flow'

const reading = ['home', 'library', 'book', 'reader', 'highlights', 'note', 'saved']
const discovery = ['explore', 'search', 'results', 'preview', 'shelves', 'create', 'added']
const settings = ['profile', 'activity', 'goals', 'target', 'reminders', 'time']
const ids = [...reading, ...discovery, ...settings]

export default {
  output: 'flow/index.html',
  screens: Object.fromEntries(ids.map((id) => [id, `screenshots/${id}.png`])),
  spacing: { horizontal: 800, vertical: 1600 },
  layout: column(row(...reading), row(...discovery), row(...settings)),
  connections: [
    { chain: reading },
    { chain: discovery },
    { chain: settings },
    { chain: ['home', 'explore', 'profile'] },
    { from: 'library', to: 'search' },
    { from: 'results', to: 'book' },
    { from: 'book', to: 'preview' },
    { from: 'saved', to: 'highlights', route: 'above' },
  ],
}
```

The three rows show reading, discovery, and settings. Each row aligns its screens at the top. The next row begins 1600 px below the tallest screen in the previous row. The arrows connect screens within and across rows.

Generate the diagram.

```sh
npx screen-flow
```

Open the printed `file://` URL in your browser.

## Usage

### CLI

```sh
npx screen-flow [config-file]
```

The default configuration file is `flow.config.mjs` in the current working directory.

You can also add a script to your `package.json`.

```json
{
  "scripts": {
    "flow": "screen-flow"
  }
}
```

### JavaScript API

Use `generate()` to integrate diagram generation into an existing screenshot capture workflow.

```js
import { generate } from 'screen-flow'
import config from './flow.config.mjs'

const output = generate(config)
console.log(output)
```

`generate(config, baseDir)` returns the absolute path to the generated HTML file. `baseDir` defaults to the current working directory.

## Configuration

| Property | Required | Default | Description |
|---|---|---|---|
| `screens` | Yes | | Screenshot paths keyed by screen ID |
| `layout` | Yes | | A screen ID, nested rows and columns, or a fixed grid |
| `connections` | No | `[]` | Transitions between screens |
| `output` | No | `index.html` | Output HTML path |
| `scale` | No | `1` | PNG dimension multiplier for rows and columns |
| `screenSize` | No | `{ width: 390, height: 844 }` | Fixed grid cell image size and placeholder size for missing PNGs |
| `spacing` | No | `{ horizontal: 350, vertical: 236 }` | Space between screenshots |
| `themeColor` | No | `#3E63DD` | Accent color in `#RRGGBB` format |
| `label` | No | Screen ID | Function that returns a display label |

The CLI resolves all paths relative to the configuration file.

### Screens

Each screen has a unique ID and a path to a PNG file.

```js
screens: {
  home: 'screenshots/home.png',
  settings: { src: 'screenshots/settings.png', scale: 0.5 },
}
```

Numeric IDs are also supported.

```js
screens: {
  1: 'screenshots/01.png',
  2: 'screenshots/02.png',
},

label: (id) => String(id).padStart(2, '0'),
```

For rows and columns, the renderer reads each PNG's width and height and multiplies both by `scale`. A screen's own `scale` overrides the global value. For example, a 780 × 1688 image at `scale: 0.5` occupies 390 × 844 display pixels.

Missing screenshots and their transitions are skipped. Each missing screenshot reserves `screenSize` until its PNG becomes available.

### Layout

Import `row`, `column`, and `space` from `screen-flow`. Use each screen ID at most once. Layout controls placement. Define arrows separately in `connections`.

- `row(a, b)` places children from left to right, aligned at the top.
- `column(a, b)` places children from top to bottom, aligned on the left.
- `space(n)` adds n display pixels along the parent axis, in addition to the normal gap.

For example, each branch below has its own horizontal spacing. If B is wider than C, D starts farther right than E.

```js
layout: row('A', column(
  row('B', 'D'),
  row('C', 'E'),
))
```

To align D and E on the left as well, put them in a second column. This example adds 80 px between the columns.

```js
layout: row('A', column('B', 'C'), space(80), column('D', 'E'))
```

Each row is as tall as its tallest child. Each column is as wide as its widest child. The horizontal and vertical gaps are measured between the edges of adjacent children, including nested groups.

#### Fixed grid

For equal image boxes, supply an array of lanes. The grid uses `screenSize` for every image and ignores `scale`. Rows and columns start at zero and can be fractional. Use `null` to leave a cell empty.

```js
layout: [
  { row: 0, col: 0, screens: [1, 2, 3, 4] },
  { row: 1, col: 0, screens: [5, null, 6] },
]
```

### Connections

Forward arrows within a row use a shared height. Screens with the same top edge form a row, even inside nested groups. The viewer sorts the available screenshot heights and takes the 25th percentile (nearest rank). Arrows attach halfway down that height. If a screenshot is shorter, only its end of the arrow moves to its own center. Explicit waypoints and connections across rows keep their original routing.

#### Single transition

```js
{ from: 1, to: 2 }
```

```text
[01] ───→ [02]
```

#### Sequential transitions

```js
{ chain: [1, 2, 3, 4] }
```

```text
[01] ───→ [02] ───→ [03] ───→ [04]
```

#### Branches

```js
{ from: 1, to: 2 },
{ from: 1, to: 3 },
```

```text
[01] ───┬──→ [02]
        └──→ [03]
```

#### Return paths

Route an arrow above the screens.

```js
{ from: 4, to: 1, route: 'above' }
```

#### Routing through a specific row

Set `viaRow` to the vertical coordinate of a horizontal gap. Use display pixels for nested layouts or row units for a fixed grid. This example uses the fixed grid.

```js
{ from: 1, to: 4, viaRow: 1.5 }
```

#### Custom routing

Specify the exit edge, entry edge, and intermediate waypoints for more complex transitions. The example below uses the fixed grid.

```js
{
  from: 4,
  to: 1,
  exit: 'top',
  enter: 'left',
  via: [
    [3, -0.8],
    [-0.5, -0.8],
    [-0.5, 0],
  ],
}
```

For rows and columns, waypoints use `[x, y]` in display pixels from the top-left corner of the layout. In a fixed grid, use `[column, row]` in grid units, with integer positions at cell centers.

Available edges are `top`, `bottom`, `left`, and `right`.

## Viewer controls

| Action | Control |
|---|---|
| Pan | Drag |
| Zoom | Mouse wheel or pinch |
| Highlight incoming and outgoing transitions | Click a screen |
| Preview the arrow and destination title | Hover over it |
| Select and focus a connected screen | Click an arrow |
| Clear selection | Click empty space |
| Focus on a screen | Double-click a screen |
| Fit the entire diagram | Click the diagonal arrow button at the bottom left, double-click empty space, or press `0` |
| Zoom in | `+` |
| Zoom out | `-` |

Click a screen to highlight its title and connected arrows in the theme color.

Hover over an arrow to outline the destination screenshot in the theme color and highlight its title. The title also appears beside the end you will navigate to. The label appears at the tail when going back to the source and at the tip when following the arrow. Click the arrow or double-click a screenshot to smoothly zoom in on the selected screen. Returning to the full diagram also animates the view. Drag or zoom to interrupt a transition. The viewer skips the animation when your device requests reduced motion.

Hover and click use the same rule, regardless of the selected screen.

- **One end off screen** — Click anywhere on the arrow to go to the off-screen end.
- **Both ends off screen** — The midpoint divides the visible length of the arrow. The first half leads to the source and the second half to the destination. Hidden sections do not count.
- **Both ends visible** — The midpoint follows the full length of the arrow, including bends.

Screen focus uses a shared zoom level. The viewer ranks each screenshot by the larger of its width and height relative to the browser window. It fits the 90th percentile (rounded up to a whole screen) inside the central 80% of the window. Smaller screens keep that zoom level. Larger screens zoom out just enough to fit. With 20 screens, at least 18 share one zoom level.

When an arrow would overlap a screen title at its top edge, the viewer shortens that end of the arrow. Zooming in restores the original endpoint once the title fits beside the line.

Disable wheel zoom using the checkbox in the bottom-left corner to scroll vertically with the mouse wheel and horizontally with Shift + wheel.

The viewer remembers the current position and zoom level when reloading the page.

## Screenshot capture

`screen-flow` works with existing PNG files. You can capture them using Playwright, Puppeteer, device simulators, or any other tool.

Screenshot capture and diagram generation can run independently. Changes to the layout or connections only require regenerating the HTML file.

## Output

The generated HTML contains the SVG diagram, styles, viewer controls, and Inter Regular for screen titles. The bundled [Inter](https://github.com/rsms/inter) fonts come from Fontsource and include the [SIL Open Font License](inter/LICENSE). Screenshots are referenced using relative paths.

When sharing or moving the diagram, preserve the relative directory structure of the HTML and PNG files.

## Limitations

- Screen positions are defined manually.
- Arrow routing does not automatically avoid overlapping screens or crossing other arrows.

## Development

```sh
npm test
```

Tests use the built-in Node.js test runner.

## License

screen-flow is licensed under the [MIT License](LICENSE). The bundled Inter fonts are licensed under the [SIL Open Font License 1.1](inter/LICENSE).
