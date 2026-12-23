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
