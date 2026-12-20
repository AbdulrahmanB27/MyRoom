# A 3D room of your own

The 3D presets — *Study Loft 3D*, *Pine Cabin 3D*, *Seaside Studio 3D* —
let you click an object to inspect it. The camera frames the same
widget or label you saw from across the room. **Open** brings the
full module onto its face. If none
of them is your room, you can bring one of your own that works the same
way. It is one
model file — a `.glb` — and because a model is only a room if you can
stand somewhere in it, click its objects and read what is written on
them, MyRoom **checks it before it can be used** and tells you what to
change if it isn't one yet.

Room editor (the pencil) → *Wallpaper* → **Custom 3D room…** — or, with a
3D room already showing, **Upload 3D room**. The dialog lists the
requirements, checks the file you choose against each, and offers *Use
this room* only when all of them are met. It also has a **starter room**
to download: a wall, a desk, a monitor and a sheet for every module, all
correctly named. Open it in Blender, look at how it is put together,
and replace what you like.

## What a room needs

| | Requirement | In short |
| --- | --- | --- |
| 1 | **One `.glb` file** | Everything packed into it, up to 24 MB |
| 2 | **A camera** | Where you stand to look at the room |
| 3 | **Clickable objects** | An object named `hs_<module>` for each module the room has |
| 4 | **A face on each object** | A flat rectangle named `face_<module>` |
| 5 | **Readable from the camera** | Each face seen whole, upright, large enough, nothing in front of it |
| 6 | **Light enough to run all day** | Up to 500,000 triangles; textures up to 4096 px |

### 1. One `.glb` file

glTF Binary, version 2.0. Textures are packed into the file (a `.gltf`
with a folder of images beside it is turned away), and the mesh is not
compressed: no Draco, no Meshopt, no KTX2 textures — their decoders
weigh more than most rooms. Up to 24 MB; the room's own pictures and
videos and the model share one allowance of about 100 MB. Smaller
textures are almost always the way down.

### 2. A camera

The file's first perspective camera is where you stand. The room is the
16:9 picture it takes — whatever aspect the camera has in your modelling
program — and everything below is measured in that picture. Between 25°
and 60° of vertical field of view looks like standing in a room.

At rest the camera leans a little with the pointer, so leave a margin
round what matters: a face at the very edge of the picture slides out of
it.

### 3. Clickable objects

Name the object for each module `hs_` followed by the module's id:

| Module | Name | | Module | Name |
| --- | --- | --- | --- | --- |
| Dashboard | `hs_dashboard` | | Goals | `hs_goals` |
| Ideas | `hs_ideas` | | Quotes | `hs_quotes` |
| Habits | `hs_habits` | | Schedule | `hs_schedule` |
| Tasks | `hs_tasks` | | Calendar | `hs_calendar` |

The whole object, its children with it, is what is clicked and what
brightens under the pointer. A suffix is fine — `hs_tasks_pad`,
`hs_tasks.001` — and several objects may carry the same module: they are
one thing to click. Capitals don't matter.

At least one module needs an object. A module that has none is not an
error — the check says which, since nothing in the room will open it —
and anything named for no module (`hs_trophies`) is scenery.

### 4. A face on each object

The face is where the module lives: its widget is written on it from
across the room, and the module itself opens on it once the camera has
come up to it. Add a **plane** named `face_<module>` on the object — the
sheet of paper in the frame, the screen of the monitor, the page of the
calendar. Parenting it to its `hs_` object is tidy, not required.

- **Flat, and a rectangle**: four corners, square to each other. A plain
  plane, scaled and turned however you like.
- **With a UV map**, which says which way up it is: the top of the UV
  map is the top of what is written. A new plane has the right one
  already; if a face reads sideways or upside down, rotate its UVs (or
  the plane), and if it reads backwards the UV map is mirrored or the
  plane's back is toward the camera.
- **Its material is yours.** MyRoom writes on top of whatever the face
  looks like, in dark ink where the surface is light and in light where
  it is dark — measured at each hour, in the picture your camera takes.
  A plain surface reads best; a patterned or unevenly lit one gets a
  warning.

A face may be as large as the object's whole surface (a cork board). If
the widget should sit on a smaller part of it (one card pinned to the
board), add a second plane there named `card_<module>`: the widget is
written on the card, and the module still opens on the face.

A face without an `hs_` object round it is allowed — the sheet itself is
what is clicked. An `hs_` object without a face is not: there would be
nowhere to read the module.

### 5. Readable from the camera

Measured in the picture the camera takes at rest. Each face must be:

- **inside the picture**, all four corners;
- **turned toward the camera** — no more than about 70° off square;
- **the right way up** — within 30° of upright in the picture;
- **large enough**: at least 6% of the picture's width and 9% of its
  height (the dashboard's screen, which shows more: 10% by 11%). On a
  1920-pixel-wide screen that is a sheet about 115 pixels across — the
  starter room's are 7–12%;
- **not hidden**: nothing between the camera and the face. Glass (any
  transparent material) doesn't count; a plant leaf, a lamp, the
  object's own frame overlapping its face do.

A very wide face (beyond about 2.6:1) or a very tall one (beyond about
1:2.2) passes with a warning: a module opened on it will be cramped.

### 6. Light enough to run all day

A wallpaper is drawn all day on whatever graphics the desktop has. Up to
500,000 triangles (a warning from 200,000), textures up to 4096 px (a
warning above that; a refusal above 8192, which many graphics cards
can't load), and a warning if the room is drawn in more than 500
separate pieces — join meshes that share a material.

## What MyRoom does with it

- **Draws it as it is.** Your materials and textures are untouched. If
  the model brings no lights, MyRoom lights it — softly from above and
  from over your left shoulder — and changes that light with the hour
  (day, dusk, night) when the room follows the clock. If it brings its
  own lights, they light it, and the hour only fills in a little.
- **Takes its picture.** When a model passes, a still picture of it is
  taken from its camera at each hour. That is what shows while the model
  loads, in the editor, and for good on a computer that can't draw 3D —
  the widgets are written on the picture just the same.
- **Writes on its faces**, in perspective, each module's own widget; a
  module you have hidden leaves its face blank.
- **Flies to them.** Opening a module sends the camera up to its face to
  stop square in front of it, the module laid on it. The way there is a
  straight line from where the camera stands, so keep that line clear.
- **Loops scenery animation.** Standard glTF clips play while the live
  room is visible. MyRoom keeps the camera, hotspot objects, and their
  widget faces fixed in the model so they can be clicked and read. A poster
  shows the first frame. Reduced motion and desktop battery mode hold the
  scene still.
- **Offers one room menu on request.** Put `myroomControls: "menu"` in
  the active glTF scene's `extras` to group Quick add, Edit room, Settings
  and Simple mode into a single top-right control for that room.
- **No weather.** A model has no window of ours to put rain behind.

The model lives in the room's settings with its pictures, like a custom
wallpaper image: it follows your data to another device, and choosing
another wallpaper keeps it — *Custom 3D room* in the list brings it
back.

## Making one in Blender

1. Build the room. Put a camera where you would stand
   (*Add → Camera*), and look through it (`Numpad 0`): what you see,
   cropped to 16:9, is the room.
2. For each module, name its object `hs_<module>` (`F2`), add a plane
   (*Add → Mesh → Plane*), name it `face_<module>`, and move, turn and
   scale it onto the surface the module should be read on — a hair in
   front of it, so the two don't flicker. Give it the material of that
   surface.
3. *File → Export → glTF 2.0*: Format **glTF Binary (.glb)**; under
   *Include* tick **Cameras** (and *Punctual Lights* if the room has its
   own); under *Data → Compression* leave it **off**. Enable animation
   export for moving scenery.
4. Upload it. If a requirement isn't met the dialog says which object,
   and what to do; fix it, export again, choose the new file.

## For developers

The starter room is made by `scripts/room3d/template.py` (Blender,
headless) into `public/wallpapers/room-template.glb`. The check is
`src/features/room/scene3d/modelCheck.ts` — it reads the model
(`modelRoom.ts`), draws it once from its own camera (`modelScene.ts`,
the scene that also shows the room) and measures every face in that
picture; the requirements' wording is `src/features/room/modelRequirements.ts`,
the dialog `RoomModelUpload.tsx`. See [DEVELOPING.md](DEVELOPING.md) →
"The 3D rooms".
