import { mkdir, readFile, copyFile, writeFile } from 'node:fs/promises'
import { readDefinition } from '../../src/features/extensions/schema.ts'

const out = 'dist-store/'
await mkdir(out, { recursive: true })
const catalog = JSON.parse(await readFile('src/features/extensions/catalog.json', 'utf8'))
const ids = new Set()
const font = 'node_modules/@fontsource-variable/plus-jakarta-sans/'
for (const [src, dest] of [
  ['tools/store/store.css', 'store.css'],
  ['tools/store/store.js', 'store.js'],
  ['public/icons/icon.svg', 'icon.svg'],
  ['public/wallpapers/study-loft-3d/poster-dusk.webp', 'loft.webp'],
  [font + 'files/plus-jakarta-sans-latin-wght-normal.woff2', 'jakarta.woff2'],
  [font + 'LICENSE', 'font-license.txt'],
]) await copyFile(src, out + dest)

const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const illustrations = {
  book: '<path d="M19 8h31v45H19a6 6 0 0 1-6-6V14a6 6 0 0 1 6-6Zm-6 39a6 6 0 0 1 6-6h31M23 8v33M34 8v19l4-3 4 3V8"/>',
  leaf: '<path d="M32 38V23M32 30Q9 31 9 11q23 1 23 19Zm0-6Q52 24 54 6 35 5 32 24ZM18 37h28l-4 20H22ZM19 43h26"/>',
  dumbbell: '<g transform="rotate(-36 32 32)"><rect x="10" y="15" width="10" height="34" rx="3"/><rect x="44" y="15" width="10" height="34" rx="3"/><path d="M20 28h24M20 36h24M10 22H4v20h6m44 0h6V22h-6"/></g>',
  twitch: '<path d="M10 8h45v31L39 53H28l-8 7v-7H10ZM27 21v12m13-12v12"/>',
  youtube: '<rect x="6" y="14" width="52" height="36" rx="11"/><path fill="currentColor" d="M27 24l13 8-13 8Z"/>',
}
function card(icon, name, description, kind, action) {
  return `<article class="${icon}" data-kind="${kind}">
    <div class="art"><svg aria-hidden="true" viewBox="0 0 64 64">${illustrations[icon] ?? illustrations.book}</svg></div>
    <div class="info">
      <h3>${escape(name)}</h3>
      <p>${escape(description)}</p>
      ${action}
    </div>
  </article>`
}
const cards = []
for (const raw of catalog) {
  const data = JSON.stringify(raw, null, 2) + '\n'
  const item = readDefinition(data)
  if (ids.has(item.id)) throw new Error('Duplicate extension ID ' + item.id)
  ids.add(item.id)
  const filename = item.id + '.myroom.json'
  await writeFile(out + filename, data)
  cards.push(card(item.icon, item.name, item.description, 'offline',
    `<a href="${filename}" download aria-label="Download ${item.id} JSON"><span aria-hidden="true">↓</span> Download JSON</a>`))
}
const guide = 'https://github.com/AbdulrahmanB27/MyRoom/blob/main/docs/ONLINE.md'
for (const [id, name, detail] of [
  ['twitch', 'Twitch Analytics', 'Check live viewers, followers and recent broadcasts. See your subscriptions and points when available.'],
  ['youtube', 'YouTube Stats', 'Look up public channels or explore 28 days of views, watch time and subscriber changes.'],
]) cards.push(card(id, name, detail, 'online', `<a href="${guide}#${id}">Set up ${name.split(' ')[0]} <span aria-hidden="true">↗</span></a>`))
const template = await readFile('tools/store/index.html', 'utf8')
await writeFile(out + 'index.html', template.replace('<!-- cards -->', () => cards.join('\n')))
await writeFile(out + 'catalog.json', JSON.stringify(catalog, null, 2) + '\n')
