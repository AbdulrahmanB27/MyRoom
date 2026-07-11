import { formatDayLabel, todayKey } from '@/core/utils/dates'
import { SectionHeader } from '@/design/components'
import { DayEditor } from '../components/DayEditor'

/** The fastest place for daily use: check off, color the day, sleep, note. */
export function HabitsTodayView() {
  const today = todayKey()
  return (
    <div className="space-y-5">
      <SectionHeader title={formatDayLabel(today)} description="Keep daily input light." />
      <DayEditor date={today} />
    </div>
  )
}
