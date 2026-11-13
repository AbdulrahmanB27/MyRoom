import { useEffect, useState } from 'react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useScheduleRevision, useScheduleService } from './useSchedule'

/**
 * One day as Day paints it — the categories, the day's hours and sleep,
 * whether it is a weekday, the brush — and the writes on it, each followed
 * by a re-read in place. Day and the full view's day column share it.
 */
export function useScheduleDay(date: string) {
  const service = useScheduleService()
  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  const revision = useScheduleRevision()
  // Kept while a paint (here or elsewhere) reloads, so the column never blinks (or drops the keyboard's place).
  const categories = useAsyncValue(() => service.listCategories(true), [service, version, revision], {
    keepPrevious: true,
  })
  const loaded = useAsyncValue(() => service.getDay(date), [service, date, version, revision], { keepPrevious: true })
  // …but only while it is the day on screen: just after a change of day the
  // previous one is still kept, and a sleep edit on it would write its times
  // into the new date.
  const day = loaded?.date === date ? loaded : undefined
  const dayType = useAsyncValue(() => service.dayTypeOf(date), [service, date])

  const [brush, setBrush] = useState<string | null>(null)
  // Default brush: the first non-sleep category once loaded.
  useEffect(() => {
    if (brush === null && categories?.length) {
      const active = categories.filter((category) => !category.archived)
      setBrush(active.find((category) => category.system !== 'sleep')?.id ?? active[0]?.id ?? null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categories])

  async function written<T>(write: Promise<T>) {
    await write
    refresh()
  }

  return {
    /** Bumped after each write here: what else is on screen re-reads with it. */
    version,
    categories,
    day,
    dayType,
    brush,
    setBrush,
    /** Hours painted (or erased) with the brush. */
    paint: (hours: number[]) => written(service.paintSlots(date, hours, brush)),
    /** Empty hours only, from the day before or the ideal: what was painted stays. */
    copyPrevious: () => written(service.copyPreviousDay(date)),
    applyIdeal: () => written(service.applyIdeal(date)),
    saveSleep: (sleep: Parameters<typeof service.setSleep>[1]) => written(service.setSleep(date, sleep)),
  }
}
