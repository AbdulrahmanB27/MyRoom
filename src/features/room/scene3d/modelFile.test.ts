import { describe, expect, it } from 'vitest'
import { emptyReport, meetsAll } from '../modelRequirements'
import { glbProblems, readGlbJson, type GlbJson } from './glbFile'
import { partOf } from './modelRoom'

/** A .glb with this JSON chunk and nothing else. */
function glb(json: unknown, change?: (view: DataView) => void): ArrayBuffer {
  let text = JSON.stringify(json)
  while (text.length % 4 !== 0) text += ' '
  const bytes = new Uint8Array(20 + text.length)
  const view = new DataView(bytes.buffer)
  view.setUint32(0, 0x46546c67, true)
  view.setUint32(4, 2, true)
  view.setUint32(8, bytes.length, true)
  view.setUint32(12, text.length, true)
  view.setUint32(16, 0x4e4f534a, true)
  bytes.set(new TextEncoder().encode(text), 20)
  change?.(view)
  return bytes.buffer
}

describe('a .glb, before anything in it is loaded', () => {
  it('gives its JSON chunk', () => {
    expect(readGlbJson(glb({ asset: { version: '2.0' }, buffers: [{}] }))).toEqual({ asset: { version: '2.0' }, buffers: [{}] })
  })

  it('says why a file is not one that can be read', () => {
    expect(readGlbJson(new TextEncoder().encode('{"asset":{"version":"2.0"}}').buffer as ArrayBuffer)).toMatch(/not a glTF Binary/)
    expect(readGlbJson(glb({}, (view) => view.setUint32(4, 1, true)))).toMatch(/glTF 1\.0/)
    expect(readGlbJson(glb({}, (view) => view.setUint32(12, 4096, true)))).toMatch(/damaged|cut short/)
    expect(readGlbJson(glb({}, (view) => view.setUint8(20, 0x5b)))).toMatch(/damaged/)
  })

  it('is one file: nothing kept outside it, nothing a decoder is needed for', () => {
    const packed: GlbJson = { buffers: [{}], images: [{ uri: 'data:image/png;base64,AAAA' }] }
    expect(glbProblems(packed)).toEqual([])
    expect(glbProblems({ buffers: [{ uri: 'room.bin' }], images: [{ uri: 'textures/wood.png' }] })).toEqual([
      expect.stringMatching(/2 files outside itself \(“room\.bin”\)/),
    ])
    expect(glbProblems({ extensionsRequired: ['KHR_draco_mesh_compression'] })).toEqual([expect.stringMatching(/Draco/)])
    expect(glbProblems({ extensionsUsed: ['EXT_meshopt_compression', 'KHR_materials_emissive_strength'] })).toEqual([
      expect.stringMatching(/Meshopt/),
    ])
  })
})

describe("the names a room's parts go by", () => {
  it('reads the kind and the module, whatever follows', () => {
    expect(partOf('hs_tasks')).toEqual({ kind: 'hs', target: 'tasks' })
    // As a loader hands over Blender's `face_calendar.001`.
    expect(partOf('face_calendar001')).toEqual({ kind: 'face', target: 'calendar' })
    expect(partOf('Card-Quotes_small')).toEqual({ kind: 'card', target: 'quotes' })
    expect(partOf('hs_dashboard_monitor')).toEqual({ kind: 'hs', target: 'dashboard' })
  })

  it('leaves everything else as scenery', () => {
    expect(partOf('Desk')).toBeNull()
    expect(partOf('chest_of_drawers')).toBeNull()
    expect(partOf('hs')).toBeNull()
  })
})

describe("a model's report", () => {
  it('starts with nothing looked at, and a check only ever gets worse', () => {
    const { report, say } = emptyReport()
    expect(meetsAll(report)).toBe(false)
    for (const id of ['file', 'camera', 'objects', 'faces', 'readable', 'weight'] as const) say(id, 'pass')
    expect(meetsAll(report)).toBe(true)
    say('objects', 'warn', 'No object for Goals.')
    expect(meetsAll(report)).toBe(true)
    say('faces', 'fail', 'hs_tasks has no face.')
    say('faces', 'pass', 'face_ideas is fine.')
    expect(report.checks.faces).toEqual({
      state: 'fail',
      notes: [
        { state: 'fail', text: 'hs_tasks has no face.' },
        { state: 'pass', text: 'face_ideas is fine.' },
      ],
    })
    expect(meetsAll(report)).toBe(false)
  })
})
