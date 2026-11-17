import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { networkInterfaces, tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { createCompanionServer } from '../../../companion/server.mjs'
import { getReminders } from './companionApi'

// Reminders (docs/COMPANION.md → "Reminders") are raised by the desktop
// app. The Node script cannot show a notification: it says so, and a page
// then raises its own while it is open. The Rust server's side of the
// contract — it answers `supported: true`, keeps the choice and the plan —
// is covered in desktop/src-tauri (server.rs and reminders.rs tests).

describe('reminders on the Node companion', () => {
  const dir = mkdtempSync(join(tmpdir(), 'myroom-reminders-'))
  const companion = createCompanionServer({ port: 0, host: '127.0.0.1', dataFile: join(dir, 'data.json') })
  let base = ''

  afterAll(async () => {
    await companion.stop()
    rmSync(dir, { recursive: true, force: true })
  })

  it('says it raises none, and the client reads that as no desktop app', async () => {
    base = `http://127.0.0.1:${(await companion.start()).port}`
    const response = await fetch(`${base}/api/reminders`)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ supported: false })
    expect(await getReminders(base)).toBeUndefined()
  })

  it('keeps no choice and takes no plan', async () => {
    const json = { 'content-type': 'application/json' }
    const prefs = await fetch(`${base}/api/reminders`, { method: 'POST', headers: json, body: JSON.stringify({ prefs: { on: true } }) })
    expect(prefs.status).toBe(404)
    const plan = await fetch(`${base}/api/reminders/plan`, { method: 'PUT', headers: json, body: JSON.stringify({ rev: 1, entries: [] }) })
    expect(plan.status).toBe(404)
    expect(await getReminders(base)).toBeUndefined()
  })
})

const lanAddress = Object.values(networkInterfaces())
  .flat()
  .find((address) => address?.family === 'IPv4' && !address.internal)?.address

describe('reminders and another device', () => {
  it.skipIf(!lanAddress)('are never answered to a paired device: each device reminds for itself', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'myroom-reminders-remote-'))
    writeFileSync(join(dir, 'companion.json'), JSON.stringify({ lan: true, password: 'k7mq-x2pd' }))
    const companion = createCompanionServer({ port: 0, host: '0.0.0.0', dataFile: join(dir, 'data.json') })
    try {
      const { port } = await companion.start()
      const remote = `http://${lanAddress}:${port}`
      const key = { headers: { authorization: 'Bearer k7mq-x2pd' } }
      expect((await fetch(`${remote}/api/data`, key)).status).toBe(200)
      expect((await fetch(`${remote}/api/reminders`, key)).status).toBe(403)
    } finally {
      await companion.stop()
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
