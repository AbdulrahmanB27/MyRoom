// Writes the Wallpaper Engine project manifest + preview into dist/ after a
// build, turning the build output into a drop-in web wallpaper project
// folder. Fields mirror what Wallpaper Engine's own editor writes when it
// imports a web wallpaper — nonstandard/missing fields (especially a
// missing preview) have been reported to upset the app.
import { copyFileSync, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const dist = resolve(process.cwd(), 'dist')
if (!existsSync(resolve(dist, 'index.html'))) {
  console.error('dist/index.html not found — run "npm run build" first.')
  process.exit(1)
}

copyFileSync(resolve(process.cwd(), 'scripts/assets/preview.jpg'), resolve(dist, 'preview.jpg'))

const project = {
  contentrating: 'Everyone',
  description:
    'A personal operating system as your wallpaper: ideas, habits, tasks, goals, and quotes behind interactive hotspots in a cozy room.',
  file: 'index.html',
  general: {
    supportsaudioprocessing: false,
    properties: {
      schemecolor: {
        order: 0,
        text: 'ui_browse_properties_scheme_color',
        type: 'color',
        value: '0.13 0.10 0.06',
      },
      // All read by window.wallpaperPropertyListener in public/boot.js and
      // forwarded to the app (src/core/we/). WE renders at native
      // resolution with no OS display scaling, so users pick their own zoom.
      uiscale: {
        order: 1,
        text: 'UI scale (%)',
        type: 'slider',
        value: 125,
        min: 75,
        max: 200,
        step: 5,
        editable: true,
      },
      thememode: {
        order: 2,
        text: 'Theme',
        type: 'combo',
        value: 'app',
        options: [
          { label: 'App setting', value: 'app' },
          { label: 'Light', value: 'light' },
          { label: 'Dark', value: 'dark' },
          { label: 'Auto (system)', value: 'auto' },
          { label: 'Daylight (by the clock)', value: 'daylight' },
        ],
      },
      // The illustrated room, or clear mode: the modules over the desktop
      // picture Wallpaper Engine itself can't lend (a quiet backdrop unless
      // MyRoom for Windows runs on this PC — docs/WALLPAPER_ENGINE.md).
      roomstyle: {
        order: 3,
        text: 'Room style',
        type: 'combo',
        value: 'app',
        options: [
          { label: 'App setting', value: 'app' },
          { label: 'Illustrated room', value: 'room' },
          { label: 'Clear (glass over your desktop picture)', value: 'clear' },
        ],
      },
      wallpaperchoice: {
        order: 4,
        text: 'Room artwork',
        type: 'combo',
        value: 'app',
        options: [
          { label: 'App setting', value: 'app' },
          { label: 'Midnight Study', value: 'midnight-study' },
          { label: 'Sunset Loft', value: 'sunset-loft' },
          { label: 'Cozy Library', value: 'cozy-library' },
        ],
      },
      showideas: { order: 5, text: 'Show Ideas', type: 'bool', value: true },
      showhabits: { order: 6, text: 'Show Habits', type: 'bool', value: true },
      showtasks: { order: 7, text: 'Show Tasks', type: 'bool', value: true },
      showgoals: { order: 8, text: 'Show Goals', type: 'bool', value: true },
      showquotes: { order: 9, text: 'Show Quotes', type: 'bool', value: true },
      showclock: { order: 10, text: 'Show clock', type: 'bool', value: true },
      weathermode: {
        order: 11,
        text: 'Weather',
        type: 'combo',
        value: 'app',
        options: [
          { label: 'App setting', value: 'app' },
          { label: 'Off', value: 'off' },
          { label: 'Rain', value: 'rain' },
          { label: 'Snow', value: 'snow' },
          { label: 'Thunderstorm', value: 'thunder' },
          { label: 'Cloudy', value: 'cloudy' },
          { label: 'Sunny', value: 'sunny' },
          { label: 'Real weather (needs location below)', value: 'auto' },
        ],
      },
      weatherlat: { order: 12, text: 'Location latitude (for real weather)', type: 'textinput', value: '' },
      weatherlon: { order: 13, text: 'Location longitude (for real weather)', type: 'textinput', value: '' },
      insettop: {
        order: 14,
        text: 'Top inset (px) — for desktop bars',
        type: 'slider',
        value: 0,
        min: 0,
        max: 300,
        step: 2,
        editable: true,
      },
      insetbottom: {
        order: 15,
        text: 'Bottom inset (px) — for the taskbar',
        type: 'slider',
        value: 0,
        min: 0,
        max: 300,
        step: 2,
        editable: true,
      },
    },
  },
  preview: 'preview.jpg',
  tags: ['Abstract'],
  title: 'MyRoom',
  type: 'web',
  version: 1,
  visibility: 'private',
}

writeFileSync(resolve(dist, 'project.json'), JSON.stringify(project, null, 2))
console.log('Wrote dist/project.json + preview.jpg — copy the dist folder into Wallpaper Engine (see docs/WALLPAPER_ENGINE.md).')
