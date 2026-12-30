# Room models in v0.2.5

The three desks and task stands now have rounded front edges. The grain continues over each edge, and thin rails sit within a plank so that a joint no longer runs through every short piece. Close views also show clipped keycap corners, a shaped mouse shell, a crimped pencil ferrule and softer shadows under the keys and along the tucked ends of the filing cards.

Each room has its own small details. The loft lamp has a vented cap and swivel pin, and the cactus has a rolled pot rim and a flower. The cabin fir has individually shaped tiers and a flared pot rim. The seaside boat has a smoother hull, rigging and a painted waterline.

The monitor behind the planner clock now shows the city's skyline, the cabin's mountain range or the studio's sailboat. Each illustration uses day, dusk and night colours. A phase change repaints the existing monitor texture. Eco mode halves both dimensions of the large tiled textures and scenery masks, reducing the pixel count for those maps by 75%. Sheets, the clock and monitor keep their resolution.

## Export and checks

Use Blender 5.3 from the repository root, replacing `loft` with `cabin` and `seaside` for the other rooms.

```sh
blender --background --factory-startup --python-exit-code 1 -P scripts/room3d/build.py -- build --room loft
```

The export step in `scripts/room3d/rooms/details.py` reuses the original lightmap charts. The keyboard and filing shadows come from small canvas textures in `drawnTextures.ts`. They stay attached when the objects move and do not simulate a moving light. The existing lightmaps, camera and planner face coordinates remain unchanged.

| Room | Triangles before → after | Mesh primitives before → after | Final GLB bytes | Atlas A / B fingerprints |
| --- | ---: | ---: | ---: | --- |
| Study Loft | 20,640 → 22,548 | 159 → 163 | 1,179,908 | `6f9bc2da3c` / `a9fa2a6f99` |
| Pine Cabin | 18,444 → 19,730 | 129 → 130 | 983,600 | `c23f06b941` / `9dbf1239c9` |
| Seaside Studio | 17,786 → 19,232 | 142 → 143 | 969,140 | `569a14fc7f` / `34decc9da7` |

The three GLBs grew by 266,124 bytes combined. Blender reported matching atlas fingerprints before and after refinement and clear camera rays to all eight planner faces in each room. The exported files retained the original node names. All 58,530 lightmap UV pairs were finite and within the unit square. These checks cover the built-in models and the resting camera.

## Interactions and rendering

Click a planner object to move closer to the same live widget. A fade on either edge of a long sheet shows where there is more content. The fade clears when you reach that end. Opening the full module remains a separate action. With motion enabled, the cat alternates between two reactions and occasionally flicks its tail while asleep. Tap a clear part of the window to see birds in daylight or a shooting star at night.

**Settings → Room → 3D Eco mode** is off by default. It targets 12 frames per second at rest instead of 30, caps rendering at one physical pixel per CSS pixel, and reduces the built-in lightmaps from 2048 × 2048 to 1024 × 1024. Both modes target at most 60 fps during interaction. The renderer can lower the resolution further when active frames stay slow. Moving over the toolbar leaves the resting camera alone. The Windows wallpaper pauses when the display turns off, after the page has painted its first frame.

### What we measured

In isolated Edge at 1280 × 720, Study Loft submitted about 30 WebGL frames per second when idle and while moving over the toolbar. The earlier toolbar test measured 53.4. A separate Eco run averaged 11.9 and decoded all eight dusk lighting maps at 1024 × 1024. Reduced motion submitted zero frames over a 4.35-second idle sample. The still room can redraw on demand or when its clock updates.

The extra geometry costs four draw calls per frame in Study Loft and one in each of the other rooms. A second comparison ran the published v0.2.4 extension and the local v0.2.5 extension under heavy competing GPU load. Both averaged 18–19 submitted frames per second in standard mode across the three presets. These short samples count work sent to WebGL. They do not establish power consumption, battery savings or the frame rate of the Windows desktop host.

All nine fallback pictures were captured from the final models in poster mode at 2560 × 1440. The dressing, lighting and planner faces were checked with synthetic records. The task pad's scroll indicators changed ends at the bottom, and the monitor opened in place in the cabin and studio.
