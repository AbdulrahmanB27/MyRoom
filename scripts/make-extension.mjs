// Writes the browser-extension manifest into dist-extension/ after a build,
// turning the build output into a load-unpacked new-tab extension.
import { spawnSync } from 'node:child_process'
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

// Also emit dist-extension.zip with manifest.json at the ARCHIVE ROOT —
// what Firefox/AMO require. Zipping the folder by hand (Explorer's
// "Compress to ZIP") nests everything one level down, and Firefox
// rejects that with "does not contain a valid manifest". Entry names
// must use forward slashes: Compress-Archive writes backslashes, which
// Firefox treats as literal characters ("corrupt" add-on) — so the
// entries are written explicitly through .NET.
if (process.platform === 'win32') {
  const zip = resolve(process.cwd(), 'dist-extension.zip')
  const script = [
    `Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem`,
    `if (Test-Path '${zip}') { Remove-Item '${zip}' -Force }`,
    `$archive = [System.IO.Compression.ZipFile]::Open('${zip}', 'Create')`,
    `Get-ChildItem '${dist}' -Recurse -File | ForEach-Object {`,
    `  $rel = $_.FullName.Substring('${dist}'.Length + 1).Replace('\\', '/')`,
    `  [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $_.FullName, $rel)`,
    `}`,
    `$archive.Dispose()`,
  ].join('; ')
  const result = spawnSync('powershell', ['-NoProfile', '-Command', script], { stdio: 'inherit' })
  if (result.status === 0) {
    console.log('Wrote dist-extension.zip (contents at the archive root) — the file to submit for Firefox signing.')
  } else {
    console.warn('Could not write dist-extension.zip — zip dist-extension/* (the contents, not the folder) manually.')
  }
}
