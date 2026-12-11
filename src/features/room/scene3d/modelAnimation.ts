import { AnimationClip, AnimationMixer, Camera, Object3D, PropertyBinding } from 'three'
import type { ModelParts } from './modelRoom'

export function createModelAnimation(model: ModelParts, clips: AnimationClip[]) {
  if (clips.length === 0) return undefined

  // MyRoom measures interactive faces and the rest camera once. Their world transforms stay fixed.
  const fixed = new Set<Object3D>([model.root])
  const keepStill = (object: Object3D) => {
    object.traverse((part) => { fixed.add(part) })
    for (let parent = object.parent; parent; parent = parent.parent) fixed.add(parent)
  }
  for (const objects of model.objects.values()) for (const object of objects) keepStill(object)
  for (const face of model.faces.values()) keepStill(face.node)
  for (const card of model.cards.values()) keepStill(card.node)
  model.root.traverse((object) => {
    if (object instanceof Camera) keepStill(object)
  })

  const scenery: AnimationClip[] = []
  for (const clip of clips) {
    const tracks = clip.tracks.filter((track) => {
      const binding = PropertyBinding.parseTrackName(track.name)
      const target = PropertyBinding.findNode(model.root, binding.nodeName)
      return target instanceof Object3D && !fixed.has(target)
    })
    if (tracks.length > 0 && Number.isFinite(clip.duration) && clip.duration > 0) {
      scenery.push(new AnimationClip(clip.name, clip.duration, tracks, clip.blendMode))
    }
  }
  if (scenery.length === 0) return undefined

  const mixer = new AnimationMixer(model.root)
  for (const clip of scenery) mixer.clipAction(clip).play()
  mixer.update(0)

  return {
    update(dt: number) { mixer.update(dt) },
    dispose() {
      mixer.stopAllAction()
      mixer.uncacheRoot(model.root)
    },
  }
}
