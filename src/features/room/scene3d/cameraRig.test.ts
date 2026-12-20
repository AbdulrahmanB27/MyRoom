import { readFileSync } from 'node:fs'
import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { createCameraRig, type CameraRig, type Corner, type FaceCorners } from './cameraRig'

const aspect = 16 / 9

function rigOf(room: string) {
  const { camera, faces } = JSON.parse(readFileSync(`public/wallpapers/${room}/room.json`, 'utf8')) as {
    camera: { position: Corner; target: Corner; hfov: number }
    faces: Record<string, FaceCorners>
  }
  const rig = createCameraRig({
    aspect,
    vfov: 2 * Math.atan(Math.tan(camera.hfov * Math.PI / 360) / aspect) * 180 / Math.PI,
    near: 0.1,
    far: 200,
    position: new Vector3(...camera.position),
    target: new Vector3(...camera.target),
    faces,
  })
  return { rig, faces }
}

function resize(rig: CameraRig, w: number, h: number) {
  const width = Math.max(w, h * aspect)
  const height = width / aspect
  rig.setView({ width, height, left: (w - width) / 2, top: (h - height) / 2 }, w, h)
}

describe.each(['study-loft-3d', 'pine-cabin-3d', 'seaside-studio-3d'])('%s close-ups', (room) => {
  it('keeps both the writing and its object above the controls, including after a resize', () => {
    const { rig, faces } = rigOf(room)
    rig.setStill(true)
    for (const [id, face] of Object.entries(faces)) {
      rig.setFocus(id, true)
      for (const [w, h] of [[1280, 720], [1024, 768], [1920, 1080]]) {
        resize(rig, w, h)
        rig.step(1 / 60, 0)
        for (const corner of [...face.panel, ...(face.card ?? [])]) {
          const p = new Vector3(...corner).project(rig.camera)
          expect(Math.abs(p.x), id).toBeLessThan(1)
          expect(p.y, id).toBeLessThan(1)
          expect((1 - p.y) * h / 2, id).toBeLessThan(h - 76)
        }
        const card = rig.quad(id, 'card')!
        expect(card[5] - card[1], id).toBeGreaterThan(h * (id === 'ideas' ? 0.1 : 0.4))
      }
    }
  })

  it('centres the pinned note on a wide board, then moves to the module on that same board', () => {
    const { rig } = rigOf(room)
    resize(rig, 1920, 1080)
    const box = rig.panelBox('goals')!
    expect(rig.setFocus('goals', true)).toBe(true)
    expect(rig.setFocus('goals', true)).toBe(false)
    for (let i = 0; i < 120; i++) rig.step(1 / 60, i / 60)
    const note = rig.quad('goals', 'card')!
    expect((note[0] + note[2]) / 2).toBeCloseTo(960, 0)
    expect(rig.setFocus('goals')).toBe(true)
    expect(rig.settledOn('goals')).toBe(false)
    for (let i = 0; i < 120; i++) rig.step(1 / 60, i / 60)
    expect(rig.settledOn('goals')).toBe(true)
    const panel = rig.quad('goals', 'panel')!
    expect(panel[0]).toBeCloseTo(box.left)
    expect(panel[1]).toBeCloseTo(box.top)
    expect(panel[2] - panel[0]).toBeCloseTo(box.width)
    expect(panel[5] - panel[1]).toBeCloseTo(box.height)
  })
})
