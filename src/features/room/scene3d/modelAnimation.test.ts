import { AnimationClip, Group, PerspectiveCamera, VectorKeyframeTrack } from 'three'
import { describe, expect, it } from 'vitest'
import { createModelAnimation } from './modelAnimation'
import type { ModelParts } from './modelRoom'

function room() {
  const root = new Group()
  const group = (name: string, parent = root) => {
    const child = new Group()
    child.name = name
    parent.add(child)
    return child
  }
  const cloud = group('Cloud')
  const rig = group('Controls')
  const hotspot = group('hs_tasks', rig)
  const face = group('face_tasks', hotspot)
  const trim = group('TaskTrim', hotspot)
  const card = group('card_tasks')
  const camera = new PerspectiveCamera()
  camera.name = 'RoomCamera'
  root.add(camera)
  const model: ModelParts = {
    root,
    objects: new Map([['tasks', [hotspot]]]),
    faces: new Map([['tasks', { node: face }]]),
    cards: new Map([['tasks', { node: card }]]),
    triangles: 0,
    largestTexture: 0,
  }
  return { model, cloud, rig, hotspot, trim, card, camera }
}

const move = (name: string, start = 0) => new VectorKeyframeTrack(
  `${name}.position`, [0, 2], [start, 0, 0, start + 4, 0, 0],
)

describe('custom 3D room animation', () => {
  it('applies the initial pose, advances the scenic clip, loops it, and releases it', () => {
    const { model, cloud } = room()
    const playback = createModelAnimation(model, [new AnimationClip('Sky', 2, [move(cloud.name, 2)])])!

    expect(cloud.position.x).toBe(2)
    playback.update(0.5)
    expect(cloud.position.x).toBe(3)
    playback.update(2)
    expect(cloud.position.x).toBe(3)
    playback.dispose()
    expect(cloud.position.x).toBe(0)
  })

  it('keeps cameras, widget trees, and the transforms above them stationary', () => {
    const { model, cloud, rig, hotspot, trim, card, camera } = room()
    const protectedNodes = [rig, hotspot, trim, card, camera]
    const playback = createModelAnimation(model, [new AnimationClip('Mixed', 2, [
      move(cloud.name),
      ...protectedNodes.map(({ name }) => move(name)),
    ])])!

    playback.update(0.5)
    expect(cloud.position.x).toBe(1)
    for (const node of protectedNodes) expect(node.position.x).toBe(0)
    playback.dispose()
  })

  it('does not allocate playback for static rooms or clips with no applicable channels', () => {
    const { model, hotspot } = room()

    expect(createModelAnimation(model, [])).toBeUndefined()
    expect(createModelAnimation(model, [new AnimationClip('Unusable', 2, [move(hotspot.name), move('Missing')])])).toBeUndefined()
  })
})
