import { Navigate, Route, Routes } from 'react-router-dom'
import { HabitDayDetailView } from './HabitDayDetailView'
import { HabitsCalendarView } from './HabitsCalendarView'
import { HabitsLayout } from './HabitsLayout'
import { HabitsManageView } from './HabitsManageView'
import { HabitsTodayView } from './HabitsTodayView'
import { HabitsTrendsView } from './HabitsTrendsView'

/** Module root: owns internal routing, mounted by any shell. */
export function HabitsModule() {
  return (
    <Routes>
      <Route element={<HabitsLayout />}>
        <Route index element={<HabitsTodayView />} />
        <Route path="calendar" element={<HabitsCalendarView />} />
        <Route path="habits" element={<HabitsManageView />} />
        <Route path="trends" element={<HabitsTrendsView />} />
        <Route path="day/:date" element={<HabitDayDetailView />} />
      </Route>
      <Route path="*" element={<Navigate to="." replace />} />
    </Routes>
  )
}
