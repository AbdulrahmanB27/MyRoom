# Dashboard

Home in Simple mode and the room's dashboard share one layout. Both use the space inside the panel. At 952 px and above, Insights and At a glance sit side by side, even with many extensions. On narrower screens widgets appear first. Select either section heading to collapse it. A closed section stays within reach above the other section.

## Layout checks for v0.2.5

The production app ran in isolated Edge at 1366 × 768 with the default module order. The populated cases used seven tasks, three events and simulated extension data. The table gives the vertical distance from the top to the bottom scroll position in CSS pixels. Content remains reachable at every width.

| Planner | v0.2.4 | v0.2.5 |
| --- | ---: | ---: |
| Empty | 0 | 0 |
| Populated | 414 | 274 |
| Populated with Roblox and YouTube | 937 | 274 |
| Populated with all six bundled extensions | 1,183 | 471 |

With two extensions, **At a glance** moved from 1,094 px down the page to 209 px. The 390 × 844 check also found no horizontal overflow in the main panel. A reload retained pinning, wider cards, keyboard ordering, the hidden key numbers and a collapsed Insights section.

The first populated Home load without extensions made 23 local collection requests across 13 collections, down from 51 in the same fixture. Concurrent cards share collection reads during a single synchronous render pass. The companion clears that shared read at the next microtask or on a write. A sync verification always reads a fresh record. These counts measure local storage traffic, not provider API usage.

## Arrange widgets

1. Select **Arrange** beside **At a glance**.
2. Drag a handle, or focus it and use the arrow keys. Pin a card to keep it above the others. Reorder pinned and unpinned cards within their groups.
3. Use the width button to switch between one and two columns. A wide card fills a single column on small screens. Turn **Show key numbers** off to hide the summary row.
4. Choose **Save layout** to apply your changes or **Cancel** to discard them. **Reset** previews the default widget layout. Save to confirm it.

Section toggles save immediately. Layout preferences use the local `dashboard` settings scope. Rearranging widgets leaves navigation and the room's objects in place. Hidden modules stay hidden and keep their preferences if re-enabled.

## Module behavior

The default order puts planner modules with a sync capability first, followed by two extension shortcuts, then the remaining modules in registry order. This works offline. A custom order in **Settings → Modules** takes precedence. Pins and manual widget ordering apply on top of that order.

An insight can mark its empty placeholder with `data-insight-empty=""`. Home then shows a compact card. Select **No activity** to read the placeholder or use the arrow to open the module. The card expands automatically when the module renders its chart.
