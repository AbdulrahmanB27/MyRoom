import { create } from 'zustand'

/** A rectangle of the room's box, CSS px. */
export interface PanelBox {
  left: number
  top: number
  width: number
  height: number
}

/**
 * What a 3D room and the page around it tell each other. The scene is a
 * chunk of its own (RoomSceneLayer) and the overlays are the shell's, so
 * they meet here:
 *
 * - `covered`, said by an overlay at full screen: nothing of the room can
 *   be seen, and the scene stops drawing;
 * - `live`, said by the scene while it draws: it lays the faces
 *   (RoomFaces) and the open module's panel on their objects itself,
 *   frame by frame — `place` asks it to, after the page has changed one;
 * - `panels`, said by the scene too: where each module's panel lies once
 *   the camera stands in front of its face. A module with one opens there
 *   (RoomOverlay) instead of in the panel at the window's edge;
 * - `faceAt`, the scene's answer to "whose face is at this point of the
 *   window, as the room is drawn now?" — up at one object, a click on
 *   another that is in view goes to it.
 */
interface RoomSceneState {
  covered: boolean
  setCovered: (covered: boolean) => void
  live: boolean
  panels: Record<string, PanelBox>
  place: (() => void) | null
  faceAt: ((clientX: number, clientY: number) => string | null) | null
}

export const useRoomScene = create<RoomSceneState>((set) => ({
  covered: false,
  setCovered: (covered) => set({ covered }),
  live: false,
  panels: {},
  place: null,
  faceAt: null,
}))
