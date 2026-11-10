import { useEffect, useId, useState } from 'react'
import { Select, TimeField } from '@/design/components'
import { formatHours, sleepMinutes } from '../utils/time'

/**
 * Last night's sleep: bedtime, wake time, optional quality. Each saves as
 * it is chosen — a time from the list, or typed and read on Enter, Tab or
 * leaving the field ('11pm', '2330', '7') — and also auto-paints the sleep
 * category into the day's empty hour cells. TimeFields, not native time
 * inputs: their spinners don't answer on the desktop wallpaper.
 */
export function SleepPanel({ sleepStart, sleepEnd, sleepQuality, onSave }: {
  sleepStart?: string
  sleepEnd?: string
  sleepQuality?: number
  onSave: (sleep: { sleepStart?: string; sleepEnd?: string; sleepQuality?: number }) => void
}) {
  const [start, setStart] = useState(sleepStart ?? '')
  const [end, setEnd] = useState(sleepEnd ?? '')
  const [quality, setQuality] = useState(sleepQuality ?? 0)
  const ids = useId()

  useEffect(() => {
    setStart(sleepStart ?? '')
    setEnd(sleepEnd ?? '')
    setQuality(sleepQuality ?? 0)
  }, [sleepStart, sleepEnd, sleepQuality])

  function save(nextStart = start, nextEnd = end, nextQuality = quality) {
    onSave({
      sleepStart: nextStart || undefined,
      sleepEnd: nextEnd || undefined,
      sleepQuality: nextQuality || undefined,
    })
  }

  const duration = start && end ? sleepMinutes(start, end) : undefined

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="flex items-center gap-1.5">
        <label htmlFor={`${ids}-bed`} className="text-xs text-ink-soft">
          Bed
        </label>
        <TimeField
          id={`${ids}-bed`}
          value={start}
          onChange={(next) => {
            setStart(next)
            save(next, end, quality)
          }}
          clearable
          placeholder="—"
          accent="var(--color-schedule)"
          aria-label="Bedtime"
          className="w-32"
        />
      </span>
      <span className="flex items-center gap-1.5">
        <label htmlFor={`${ids}-wake`} className="text-xs text-ink-soft">
          Wake
        </label>
        <TimeField
          id={`${ids}-wake`}
          value={end}
          onChange={(next) => {
            setEnd(next)
            save(start, next, quality)
          }}
          clearable
          placeholder="—"
          accent="var(--color-schedule)"
          aria-label="Wake time"
          className="w-32"
        />
      </span>
      <Select
        value={quality}
        onChange={(event) => {
          const next = Number(event.target.value)
          setQuality(next)
          save(start, end, next)
        }}
        aria-label="Sleep quality"
      >
        <option value={0}>Quality —</option>
        {[1, 2, 3, 4, 5].map((n) => (
          <option key={n} value={n}>
            Quality {n}/5
          </option>
        ))}
      </Select>
      {duration !== undefined && duration > 0 && (
        <span className="text-xs font-medium text-ink-soft">{formatHours(duration)} of sleep</span>
      )}
    </div>
  )
}
