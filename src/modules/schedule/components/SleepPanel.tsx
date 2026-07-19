import { useEffect, useState } from 'react'
import { Input, Select } from '@/design/components'
import { formatHours, sleepMinutes } from '../utils/time'

/**
 * Last night's sleep: bedtime, wake time, optional quality. Saving also
 * auto-paints the sleep category into the day's empty hour cells.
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
      <label className="flex items-center gap-1.5 text-xs text-ink-soft">
        Bed
        <Input
          type="time"
          value={start}
          onChange={(event) => setStart(event.target.value)}
          onBlur={() => save()}
          className="w-28"
          aria-label="Bedtime"
        />
      </label>
      <label className="flex items-center gap-1.5 text-xs text-ink-soft">
        Wake
        <Input
          type="time"
          value={end}
          onChange={(event) => setEnd(event.target.value)}
          onBlur={() => save()}
          className="w-28"
          aria-label="Wake time"
        />
      </label>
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
