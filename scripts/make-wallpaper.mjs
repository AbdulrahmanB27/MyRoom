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
      // Read by window.wallpaperPropertyListener in public/boot.js — WE
      // renders at native resolution with no OS display scaling, so users
      // pick their own zoom.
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
