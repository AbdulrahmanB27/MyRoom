import { todayKey } from '@/core/utils/dates'
import { DayEditor } from '../components/DayEditor'

/** The fastest place for daily use: check off, color the day, note. DayEditor heads it with the day. */
export function HabitsTodayView() {
  return <DayEditor date={todayKey()} />
}
