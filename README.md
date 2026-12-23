# screen-flow

Generate interactive screen flow diagrams from screenshots.

Define the layout and connections between screens in a JavaScript configuration file. `screen-flow` generates an HTML file that you can open directly in your browser.

![A screen flow diagram with Home, List, Detail and Search screens](docs/example.png)

## Features

- Arrange screenshots on a customizable grid
- Define transitions, branches, and return paths
- Customize arrow routing with intermediate waypoints
- Pan and zoom across the diagram
- Highlight outgoing transitions by clicking a screen
- Regenerate diagrams without recapturing screenshots
- Zero runtime dependencies

## Installation

```sh
npm install --save-dev git+ssh://git@github.com/kymok/screen-flow.git
```

Requires Node.js and SSH access to the repository.

## Quick start

Prepare your screenshots and create a `flow.config.mjs` file.

```text
my-app/
├── screenshots/
│   ├── home.png
│   ├── list.png
│   ├── detail.png
│   └── search.png
└── flow.config.mjs
```

```js
// flow.config.mjs
export default {
  output: 'flow/index.html',

  screens: {
    home: 'screenshots/home.png',
    list: 'screenshots/list.png',
    detail: 'screenshots/detail.png',
    search: 'screenshots/search.png',
  },

  layout: [
    { row: 0, col: 0, screens: ['home', 'list', 'detail'] },
    { row: 1, col: 1, screens: ['search'] },
  ],

  connections: [
    { chain: ['home', 'list', 'detail'] },
    { from: 'list', to: 'search' },
    { from: 'search', to: 'detail' },
    { from: 'detail', to: 'home', route: 'above' },
  ],
}
```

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
| `layout` | Yes | | Screen positions on the grid |
| `connections` | No | `[]` | Transitions between screens |
| `output` | No | `index.html` | Output HTML path |
| `screenSize` | No | `{ width: 390, height: 844 }` | Display dimensions of each screenshot |
| `spacing` | No | `{ horizontal: 350, vertical: 236 }` | Space between screenshots |
| `label` | No | Screen ID | Function that returns a display label |

The CLI resolves all paths relative to the configuration file.

### Screens

Each screen has a unique ID and a path to a PNG file.

```js
screens: {
  home: 'screenshots/home.png',
  settings: 'screenshots/settings.png',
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

Missing screenshots are skipped along with their associated transitions. Their positions remain reserved, so partial screenshot collections preserve the layout.

### Layout

Each layout entry places a sequence of screens horizontally, starting at the specified row and column.

```js
layout: [
  { row: 0, col: 0, screens: [1, 2, 3, 4] },
  { row: 1, col: 0, screens: [5, null, 6] },
  { row: 2.5, col: 1, screens: [7, 8] },
]
```

```text
01    02    03    04
05          06

      07    08
```

- Rows and columns are zero-based.
- Fractional coordinates are supported.
- `null` reserves an empty position.
- Each screen can appear only once in the layout.

### Connections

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

Route a forward transition through a horizontal gap between rows.

```js
{ from: 1, to: 4, viaRow: 1.5 }
```

#### Custom routing

Specify the exit edge, entry edge, and intermediate waypoints for more complex transitions.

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

Waypoints use `[column, row]` coordinates in grid units. Screen centers correspond to their grid coordinates.

Available edges are `top`, `bottom`, `left`, and `right`.

### Screen size and spacing

```js
screenSize: {
  width: 390,
  height: 844,
},

spacing: {
  horizontal: 350,
  vertical: 236,
},
```

All measurements are in display pixels. High-resolution screenshots can be displayed at their logical viewport dimensions.

## Viewer controls

| Action | Control |
|---|---|
| Pan | Drag |
| Zoom | Mouse wheel or pinch |
| Highlight outgoing transitions | Click a screen |
| Clear selection | Click empty space |
| Focus on a screen | Double-click a screen |
| Fit the entire diagram | Double-click empty space or press `0` |
| Zoom in | `+` |
| Zoom out | `-` |

Disable wheel zoom using the checkbox in the bottom-left corner to scroll vertically with the mouse wheel and horizontally with Shift + wheel.

The viewer remembers the current position and zoom level when reloading the page.

## Screenshot capture

`screen-flow` works with existing PNG files. You can capture them using Playwright, Puppeteer, device simulators, or any other tool.

Screenshot capture and diagram generation can run independently. Changes to the layout or connections only require regenerating the HTML file.

## Output

The generated HTML contains the SVG diagram, styles, and viewer controls. Screenshots are referenced using relative paths.

When sharing or moving the diagram, preserve the relative directory structure of the HTML and PNG files.

## Limitations

- All screenshots share the same display dimensions.
- Screen positions are defined manually.
- Arrow routing does not automatically avoid overlapping screens or crossing other arrows.

## Development

```sh
npm test
```

Tests use the built-in Node.js test runner.
