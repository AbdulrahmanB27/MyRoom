// Writes the browser-extension manifest into dist-extension/ after a build,
// turning the build output into a load-unpacked new-tab extension.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const dist = resolve(process.cwd(), 'dist-extension')
if (!existsSync(resolve(dist, 'index.html'))) {
  console.error('dist-extension/index.html not found — the vite build step must run first.')
  process.exit(1)
}

const { version } = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8'))

const manifest = {
  manifest_version: 3,
  name: 'MyRoom',
  version,
  description:
    'Every new tab opens into your room: ideas, habits, tasks, goals, and quotes in one calm place. All data stays on your device.',
  chrome_url_overrides: { newtab: 'index.html' },
  // Lets the new tab connect to the local companion server when it runs
  // (docs/COMPANION.md); harmless when it doesn't.
  host_permissions: ['http://127.0.0.1:13180/*', 'http://localhost:13180/*'],
  icons: {
    16: 'icons/icon-16.png',
    48: 'icons/icon-48.png',
    128: 'icons/icon-128.png',
  },
  // Firefox: required add-on id for signing/permanent installs.
  // Chromium browsers ignore this key.
  browser_specific_settings: {
    gecko: { id: 'myroom@local' },
  },
}

writeFileSync(resolve(dist, 'manifest.json'), JSON.stringify(manifest, null, 2))
console.log(
  'Wrote dist-extension/manifest.json — load it via chrome://extensions → Developer mode → Load unpacked (see docs/BROWSER_EXTENSION.md).',
)
