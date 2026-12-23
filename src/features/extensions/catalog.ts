import { BookOpen, Clapperboard, Dumbbell, Gamepad2, Instagram, Leaf, List, PenLine, Plane, Radio, Smartphone, Star, Tv } from 'lucide-react'
import templates from './catalog.json'
import { builtins, parseDefinition, type Builtin, type Definition } from './schema'

export const catalog: Definition[] = [...builtins, ...templates.map(parseDefinition)]

export const palette = {
  teal: 'var(--color-habits)',
  violet: 'var(--color-goals)',
  amber: 'var(--color-ideas)',
  blue: 'var(--color-tasks)',
  rose: 'var(--color-calendar)',
}
const marks = { book: BookOpen, leaf: Leaf, list: List, dumbbell: Dumbbell, film: Clapperboard, plane: Plane, pen: PenLine, star: Star }
const integrations = {
  roblox: {
    name: 'Roblox Creator Stats', icon: Gamepad2, accentColor: palette.blue,
    description: 'See live players, visits and favorites for your experiences or look up a public game.',
  },
  play: {
    name: 'Play Console Vitals', icon: Smartphone, accentColor: palette.teal,
    description: 'Check daily crash and app-not-responding rates for your Android apps.',
  },
  instagram: {
    name: 'Instagram Insights', icon: Instagram, accentColor: palette.rose,
    description: 'Open an insights CSV on this device and compare your posts. No account connection required.',
  },
  gym: {
    name: 'Gym', icon: Dumbbell, accentColor: palette.violet,
    description: 'Plan training sessions, log sets, reps and weight, and track streaks and personal bests.',
  },
  twitch: {
    name: 'Twitch Analytics', icon: Radio, accentColor: palette.violet,
    description: 'Look up channels and check your connected Twitch account.',
  },
  youtube: {
    name: 'YouTube Stats', icon: Tv, accentColor: palette.rose,
    description: 'Browse public channel stats and see your own YouTube analytics.',
  },
} satisfies Record<Builtin, unknown>

export function metadata(definition: Definition) {
  if (typeof definition === 'string') return integrations[definition]
  return { name: definition.name, description: definition.description, icon: marks[definition.icon], accentColor: palette[definition.accent] }
}
