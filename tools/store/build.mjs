import { mkdir, readFile, copyFile, writeFile } from 'node:fs/promises'
import { readDefinition } from '../../src/features/extensions/schema.ts'

const out = 'dist-store/'
await mkdir(out, { recursive: true })
for (const provider of ['todoist', 'roblox']) {
  const dir = out + provider + '-callback/'
  await mkdir(dir, { recursive: true })
  await copyFile('tools/store/callback.html', dir + 'index.html')
}
const catalog = JSON.parse(await readFile('src/features/extensions/catalog.json', 'utf8'))
const ids = new Set()
const font = 'node_modules/@fontsource-variable/plus-jakarta-sans/'
for (const [src, dest] of [
  ['tools/store/store.css', 'store.css'],
  ['tools/store/store.js', 'store.js'],
  ['tools/store/callback.js', 'callback.js'],
  ['tools/store/oauth-client-metadata.json', 'oauth-client-metadata.json'],
  ['public/icons/icon.svg', 'icon.svg'],
  ['public/wallpapers/study-loft-3d/poster-dusk.webp', 'loft.webp'],
  [font + 'files/plus-jakarta-sans-latin-wght-normal.woff2', 'jakarta.woff2'],
  [font + 'LICENSE', 'font-license.txt'],
]) await copyFile(src, out + dest)

const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const illustrations = {
  gym: '<path d="M16 7v50M48 7v50M8 56h16m16 0h16M5 24h54M24 16v16m16-16v16M26 45h12"/>',
  instagram: '<rect x="8" y="8" width="48" height="48" rx="13"/><circle cx="32" cy="32" r="11"/><circle cx="46" cy="18" r="1.6" fill="currentColor"/>',
  roblox: '<g transform="rotate(14 32 32)"><path d="M11 11h42v42H11zM26 26h12v12H26z"/></g>',
  play: '<rect x="15" y="5" width="34" height="54" rx="6"/><path d="M6 32h17l5-9 7 18 5-9h18M29 52h6"/>',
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
cards.push(card('gym', 'Gym', 'Plan sessions, log exercises and sets, and follow training streaks and personal bests. Works offline.', 'offline',
  '<a href="https://github.com/AbdulrahmanB27/MyRoom/blob/main/docs/EXTENSIONS.md#gym">Explore Gym <span aria-hidden="true">↗</span></a>'))
for (const [id, name, detail] of [
  ['roblox', 'Roblox Creator Stats', 'Check live players, visits and favorites. Paste a public game link or browse the experiences you own.'],
  ['play', 'Play Console Vitals', 'Follow the last seven days of crash and app-not-responding rates for your Android apps.'],
  ['instagram', 'Instagram Insights', 'Compare reach and engagement across posts using a local Insights CSV. Works offline.'],
  ['twitch', 'Twitch Analytics', 'Check live viewers, followers and recent broadcasts. See your subscriptions and points when available.'],
  ['youtube', 'YouTube Stats', 'Look up public channels or explore 28 days of views, watch time and subscriber changes.'],
]) cards.push(card(id, name, detail, 'creator', `<a href="${guide}#${id}">Set up ${id === 'play' ? 'Play Console' : name.split(' ')[0]} <span aria-hidden="true">↗</span></a>`))
const template = await readFile('tools/store/index.html', 'utf8')
await writeFile(out + 'index.html', template.replace('<!-- cards -->', () => cards.join('\n')))
await writeFile(out + 'catalog.json', JSON.stringify(catalog, null, 2) + '\n')
