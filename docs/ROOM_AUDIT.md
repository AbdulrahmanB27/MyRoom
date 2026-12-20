# MyRoom 3D room audit

## What changed for the planner

The first click used to hide the widget and open the module as soon as the camera moved. A short task list became a tabbed planner, and the numbers on the desk monitor disappeared into a dashboard. The change was most distracting on the paper objects because the new panel also cropped the page on shorter screens.

A click now brings the **same object and widget** closer. **Open** is the separate action for working in the full planner. The camera leaves room for controls along the bottom. Esc, **Back to room** or a click on the scenery returns to the wide view. Tab and Enter work on objects. The number keys still go straight to modules.

![Study Loft at dusk with example planner data](room-audit/loft.jpg)

On the task pad, click a circle to complete an item. **Undo** can restore that completion. On the clipboard, click a habit to log or undo today's check-in. The controls check the current record before acting. These buttons are only active on a focused object, so other places that use these widgets retain their original behavior. **Quick add** starts on the relevant module when supported.

![The same two tasks and progress on the focused pad](room-audit/tasks.jpg)

The screenshots use sample items in an isolated browser profile. The box still shows the Ideas count and the clock still tells time. To see the underlying lists, choose **Open Ideas** or **Open Schedule**.

## Visual findings and repairs

| What was visible | What changed |
| --- | --- |
| The keyboard read as a solid block, and the monitor floated above its foot. | Raised, tapered keycaps, a proper spacebar, accent keys, a connected stand and a beveled bezel make the workstation readable from across the room. The screen now starts lit. |
| Loose paper appeared to hover above the Ideas box. Close views exposed flat sheets and square hardware. | Filed notes with dividers, a raised label holder, corner guards, page layers, binding loops, a wire clip and a stepped brass clock rim give these objects depth. |
| The sleeping cat had no visible expression and an angular tail. | The new model has closed eyes, a muzzle, ears, whiskers, paws, tapered stripes and a curled tail. It keeps the original head and tail pivots for petting. |
| Desk props and lamps were difficult to distinguish in close-ups. | Books have exposed pages and gilt bands. Pens, pencils and the mug have caps, tips, rims and joins. Metal and glaze catch highlights as the camera moves. |
| The Seaside wall rail cut through the clipboard and left a dark stripe. | Recessed the rail and corrected the baked lighting sampled by the page and board. The sailboat gained a boom, pennant and portholes. The pendant and basket have woven surfaces. |
| The Cabin lantern handle was disconnected and the logs looked like flat disks. | Added supports, a wire guard, brass trim and end grain. Shaped the small fir's branches. |
| Cropping the 16:9 composition hid outer objects on narrower desktops. | The three built-in rooms reveal more of the modeled wall or desk to keep targets visible on 4:3 and ultrawide displays. Extreme aspect ratios are bounded by the available scenery. |

The rows below show Study Loft, Pine Cabin and Seaside Studio. Each row runs from day through dusk to night. All nine 2560 × 1440 WebP backgrounds were recaptured from the renderer. Live text stays separate, so the editor and fallback images contain no saved planner data.

![Nine room and lighting combinations](room-audit/lighting.jpg)

## Other issues fixed

- The monitor, counts and glows could disagree after Quick add, Undo, midnight or waking from sleep. They now share refresh signals with the widgets.
- A goal with no separate progress text repeated its title. Calendar event times squeezed out event names. The widgets now suppress duplicate text and stack event details when narrow. Long labels wrap in close-ups.
- The editor closed before a failed write could be reported. It now keeps the draft for retry and publishes the new room after the save succeeds.
- If 3D files are omitted at install time, the fallback wallpaper uses its own hotspots. During a WebGL outage the still picture uses the regular panel. The scene stops accepting invisible clicks and releases GPU resources before recovery.
- The custom model checker now counts draw calls on its validation frame, including with motion reduced.

## Asset cost and maintenance

Blender 5.3 generated the GLBs. The model now includes normals and additional geometry. Small details reuse the original lighting charts. They receive the hour and lamp lighting but do not cast new baked shadows. A large change to a silhouette or light source still warrants a full rebake. See [the build instructions](DEVELOPING.md#the-3d-rooms) and [navigation behavior](NAVIGATION_MODEL.md).

| Preset | Previous GLB | New GLB | Added bytes including all three posters |
| --- | ---: | ---: | ---: |
| Study Loft | 445,760 | 1,073,772 | 899,188 |
| Pine Cabin | 317,556 | 905,928 | 832,054 |
| Seaside Studio | 306,256 | 886,824 | 838,306 |

The combined increase is **2.57 MB** on disk. This counts all three models and nine posters. The existing lightmaps are unchanged. The 3D code remains lazy-loaded. These figures measure file storage only.

## Verification and limits

- Blender checked all eight faces in each room for obstructions. The export step verifies the lightmap chart layout against the original receivers.
- Edge and Playwright exercised all eight objects in each bundled preset at 1440 × 810, 1024 × 768 or 1610 × 690, plus the eight objects in the supplied custom-room template. Tests checked the selected object, the original DOM element where a widget exists, and the absence of a replacement panel on first click.
- Browser checks covered task creation, completion and Undo, a habit check-in, the live Ideas count, editor save and reload, the full planner, keyboard shortcuts, animated and reduced-motion views, a simulated WebGL outage, restoration and switching rooms afterward.
- The production build passed. Vitest passed 742 tests in 63 files. ESLint reported no errors and eight existing Fast Refresh warnings in the app. Vite still reports large chunks and the separate boot script.
- Verification used the browser build. The native Windows wallpaper host, extension packaging, real device power usage and cross-device sync were outside these checks. The optional local companion rejected the preview server's ping with HTTP 403. The isolated browser used local data.
