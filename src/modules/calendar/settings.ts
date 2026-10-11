import type { ModuleSettingsDefinition } from '@/core/types'

export type WeekStart = 'monday' | 'sunday'
/** What the Calendar card puts first: the nearest countdown, or the one pinned on the Countdowns tab. */
export type CardShows = 'nearest' | 'pinned'

export interface CalendarSettings extends Record<string, unknown> {
  defaultView: string
  weekStartsOn: WeekStart
  cardShows: CardShows
  /**
   * The event pinned to the card, '' for none — set by the pin on the
   * Countdowns tab, so it has no row of its own in Settings.
   */
  pinnedCountdown: string
}

export const calendarSettingsDefaults: CalendarSettings = {
  defaultView: 'month',
  weekStartsOn: 'monday',
  cardShows: 'nearest',
  pinnedCountdown: '',
}

export const calendarSettings: ModuleSettingsDefinition = {
  defaults: calendarSettingsDefaults,
  fields: [
    {
      key: 'defaultView',
      label: 'Opens on',
      kind: 'select',
      options: [
        { value: 'month', label: 'Month' },
        { value: 'upcoming', label: 'Upcoming' },
        { value: 'countdowns', label: 'Countdowns' },
      ],
    },
    {
      key: 'weekStartsOn',
      label: 'Week starts on',
      description: 'First column of the month grid.',
      kind: 'select',
      options: [
        { value: 'monday', label: 'Monday' },
        { value: 'sunday', label: 'Sunday' },
      ],
    },
    {
      key: 'cardShows',
      label: 'Calendar card counts down to',
      description: 'Pin one on the Countdowns tab. With none pinned — or once it has passed — the card shows the nearest.',
      kind: 'select',
      options: [
        { value: 'nearest', label: 'The nearest countdown' },
        { value: 'pinned', label: 'The pinned countdown' },
      ],
    },
  ],
}

export const calendarViewPaths: Record<string, string> = {
  month: '',
  upcoming: 'upcoming',
  countdowns: 'countdowns',
}
