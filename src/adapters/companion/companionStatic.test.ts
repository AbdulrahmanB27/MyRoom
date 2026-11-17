import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createCompanionServer } from '../../../companion/server.mjs'

// The companion serves the web build, and the build has pages in folders:
// each standalone module's own app (tasks/index.html — docs/DEVELOPING.md →
// "Module apps"). The Rust server in desktop/src-tauri mirrors exactly this
// (`static_answer`).

describe('the web build, served by the companion', () => {
  const dir = mkdtempSync(join(tmpdir(), 'myroom-companion-static-'))
  const staticDir = join(dir, 'dist')
  const companion = createCompanionServer({ port: 0, host: '127.0.0.1', dataFile: join(dir, 'data.json'), staticDir })
  let base = ''
  const get = (address: string) => fetch(`${base}${address}`, { redirect: 'manual' })

  beforeAll(async () => {
    mkdirSync(join(staticDir, 'tasks'), { recursive: true })
    mkdirSync(join(staticDir, 'icons'), { recursive: true })
    writeFileSync(join(staticDir, 'index.html'), 'hub')
    writeFileSync(join(staticDir, 'tasks', 'index.html'), 'tasks')
    writeFileSync(join(staticDir, 'tasks', 'manifest.webmanifest'), '{}')
    writeFileSync(join(staticDir, 'icons', 'icon.svg'), '<svg/>')
    base = `http://127.0.0.1:${(await companion.start()).port}`
  })

  afterAll(async () => {
    await companion.stop()
    rmSync(dir, { recursive: true, force: true })
  })

  it("answers a module app's folder with its own page", async () => {
    expect(await (await get('/')).text()).toBe('hub')
    expect(await (await get('/tasks/')).text()).toBe('tasks')
    expect(await (await get('/tasks/index.html')).text()).toBe('tasks')
    const manifest = await get('/tasks/manifest.webmanifest')
    expect(manifest.headers.get('content-type')).toContain('application/manifest+json')
  })

  it('sends the folder without its slash on to the folder', async () => {
    const answer = await get('/tasks')
    expect(answer.status).toBe(301)
    expect(answer.headers.get('location')).toBe('/tasks/')
    // Never to another host: an address a browser would read as one is not sent on at all.
    expect((await get('//tasks')).headers.get('location')).toBeNull()
  })

  it('still boots the app shell for an address that is no file', async () => {
    expect(await (await get('/nowhere')).text()).toBe('hub')
    // A folder with no page of its own — it used to be read as a file.
    const folder = await get('/icons')
    expect(folder.status).toBe(200)
    expect(await folder.text()).toBe('hub')
  })
})
