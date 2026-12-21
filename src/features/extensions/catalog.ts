import { BookOpen, Clapperboard, Dumbbell, Leaf, List, PenLine, Plane, Radio, Star, Tv } from 'lucide-react'
import templates from './catalog.json'
import { parseDefinition, type Creator, type Definition } from './schema'

export const catalog: Definition[] = ['twitch', 'youtube', ...templates.map(parseDefinition)]

const palette = {
  teal: 'var(--color-habits)',
  violet: 'var(--color-goals)',
  amber: 'var(--color-ideas)',
  blue: 'var(--color-tasks)',
  rose: 'var(--color-calendar)',
}
const marks = { book: BookOpen, leaf: Leaf, list: List, dumbbell: Dumbbell, film: Clapperboard, plane: Plane, pen: PenLine, star: Star }
const creators = {
  twitch: {
    name: 'Twitch Analytics', icon: Radio, accentColor: palette.violet,
    description: 'Look up channels and check your connected Twitch account.',
  },
  youtube: {
    name: 'YouTube Stats', icon: Tv, accentColor: palette.rose,
    description: 'Browse public channel stats and see your own YouTube analytics.',
  },
} satisfies Record<Creator, unknown>

export function metadata(definition: Definition) {
  if (typeof definition === 'string') return creators[definition]
  return { name: definition.name, description: definition.description, icon: marks[definition.icon], accentColor: palette[definition.accent] }
}
