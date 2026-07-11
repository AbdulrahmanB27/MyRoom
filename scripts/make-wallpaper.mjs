// Writes the Wallpaper Engine project manifest into dist/ after a build,
// turning the build output into a drop-in web wallpaper project folder.
import { writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const dist = resolve(process.cwd(), 'dist')
if (!existsSync(resolve(dist, 'index.html'))) {
  console.error('dist/index.html not found — run "npm run build" first.')
  process.exit(1)
}

const project = {
  title: 'MyRoom',
  description:
    'A personal operating system as your wallpaper: ideas, habits, tasks, goals, and quotes behind interactive hotspots in a cozy room.',
  type: 'web',
  file: 'index.html',
  general: {
    supportsaudioprocessing: false,
  },
  tags: ['Abstract'],
  visibility: 'private',
}

writeFileSync(resolve(dist, 'project.json'), JSON.stringify(project, null, 2))
console.log('Wrote dist/project.json — copy the dist folder into Wallpaper Engine (see docs/WALLPAPER_ENGINE.md).')
