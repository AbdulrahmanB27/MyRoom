# MyRoom 3D wallpaper power check

The biggest saving in this test came from stopping ambient animation. To keep movement on AC and quiet the room when unplugged, right-click the MyRoom tray icon and enable **Performance → Reduce motion on battery**. Leave **Pause behind maximized windows** and **Pause behind fullscreen apps** enabled. To keep some animation at a lower cost, choose **Settings → Room → 3D Eco mode**. Eco mode also applies when plugged in.

## Plugged-in measurements

These results are from a Windows laptop with eight logical processors and Intel Arc 140V graphics. The AC adapter stayed connected. The battery reported zero discharge, so the test cannot establish minutes of battery life, percent drained per hour or watts attributable to MyRoom.

The installed v0.2.5 app and its WebView2 children averaged about **0.45% of total CPU capacity** over 225 seconds. Windows sampled **0% 3D GPU use** for that process tree. The wallpaper log recorded a pause behind a maximized window. These figures describe this particular background session.

We separately measured the production v0.2.5 room in an isolated Edge instance. The room rendering code is unchanged by the subsequent module appearance fix. All figures below are means of two runs.

| Study Loft at dusk, 1280 × 720 | WebGL frames/s | CPU capacity | GPU 3D engine |
| --- | ---: | ---: | ---: |
| Standard idle | 30.0 | 3.53% | 10.79% |
| Eco idle | 12.0 | 1.72% | 3.77% |
| Battery motion reduction simulated | 0.05 | 0.03% | 0.02% |
| Full-screen module covering the room | 0 | 0.03% | 0% |

Eco used about 51% less CPU time and 65% less 3D GPU time than standard idle in this sample. These percentages describe rendering activity. Other processes also used the GPU. The observed system processor-package power varied from about 19 to 26 W across run averages, including work unrelated to MyRoom.

## How to repeat the check

1. Use a production build with temporary planner data in a dedicated browser instance. Set Study Loft to dusk, 1280 × 720 at device pixel ratio 1. Leave the pointer still. Block external requests.
2. Run standard, Eco, reduced motion and covered states, then repeat in reverse order. Recreate the page for each run. For reduced motion, apply the desktop host's `data-motion="reduced"` to the root element. For the covered case, expand Tasks to full screen. The simulated signal checks the renderer, not the hardware unplug event.
3. Allow at least five seconds after the scene becomes visible. Over 21.5 seconds count WebGL clears on the connected room canvas and measure the dedicated browser process tree's change in CPU time. Divide CPU seconds by elapsed seconds and the logical processor count. The reduced room still updates its clock about once every 20 seconds.
4. On Windows, sample the 3D engine utilization performance counter for the test GPU process and the package power counter separately. Check the installed app and its WebView2 children with their own process IDs. Exclude invalid samples and the first sampling interval. A counter interruption during the covered state shortened the GPU series there to 13 and 5 valid samples. The frame and CPU measurements cover the full intervals.

For a battery discharge comparison, repeat on battery with fixed brightness and a stable background workload, alternating the wallpaper enabled and disabled for longer intervals. Do not extrapolate whole-laptop runtime from a GPU percentage.
