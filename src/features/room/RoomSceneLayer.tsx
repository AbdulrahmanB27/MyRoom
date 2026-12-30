import { Component, lazy, Suspense, type ReactNode } from 'react'
import type { RoomFacesProps } from './RoomFaces'
import type { RoomSceneProps } from './scene3d/RoomScene'

/**
 * A 3D preset's scene. Everything it needs — three.js, the model, the
 * baked light — is in a chunk of its own, asked for only when a room
 * shows such a preset: a room on any other wallpaper never downloads,
 * parses or runs a line of it. The same goes for its faces, the modules'
 * widgets on its objects: a small chunk of their own, since they show on
 * the still picture too, before the scene is ready and where it can't run.
 */
const RoomScene = lazy(() => import('./scene3d/RoomScene'))
const RoomFaces = lazy(() => import('./RoomFaces'))

/** A scene that fails to load or draw leaves the preset's still picture as the room. */
class StillPicture extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: unknown) {
    console.warn('[room] the 3D room stopped; showing its picture', error)
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}

export function RoomSceneLayer({ faces, modules, ...scene }: RoomSceneProps & Partial<Pick<RoomFacesProps, 'faces'>> & Pick<RoomFacesProps, 'modules'>) {
  return (
    <>
      <StillPicture>
        <Suspense fallback={null}>
          <RoomScene key={scene.eco ? 'eco' : 'standard'} {...scene} />
        </Suspense>
      </StillPicture>
      {faces && (
        <StillPicture>
          <Suspense fallback={null}>
            <RoomFaces faces={faces} stage={scene.stage} modules={modules} open={scene.open ?? undefined} preview={scene.preview} phase={scene.phase} />
          </Suspense>
        </StillPicture>
      )}
    </>
  )
}
