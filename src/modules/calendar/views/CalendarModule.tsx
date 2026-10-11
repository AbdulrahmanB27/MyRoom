import { Navigate, Route, Routes } from 'react-router-dom'
import { DefaultViewRoute } from '@/core/settings/DefaultViewRoute'
import { calendarSettingsDefaults, calendarViewPaths } from '../settings'
import { CalendarArchivedView } from './CalendarArchivedView'
import { CalendarCountdownsView } from './CalendarCountdownsView'
import { CalendarLayout } from './CalendarLayout'
import { CalendarMonthView } from './CalendarMonthView'
import { CalendarUpcomingView } from './CalendarUpcomingView'
import { EventEditorView } from './EventEditorView'
import { NewEventView } from './NewEventView'

/**
 * Module root; mounted by any shell at its base path. The month lives in
 * the address — `month/2026-11`, or `day/2026-11-03` with that day open —
 * so an editor opened from it comes back to exactly that page.
 */
export function CalendarModule() {
  return (
    <Routes>
      <Route element={<CalendarLayout />}>
        <Route
          index
          element={
            <DefaultViewRoute
              moduleId="calendar"
              defaults={calendarSettingsDefaults}
              pathsByView={calendarViewPaths}
              home={<CalendarMonthView />}
            />
          }
        />
        <Route path="month/:month" element={<CalendarMonthView />} />
        <Route path="day/:date" element={<CalendarMonthView />} />
        <Route path="upcoming" element={<CalendarUpcomingView />} />
        <Route path="countdowns" element={<CalendarCountdownsView />} />
        <Route path="archived" element={<CalendarArchivedView />} />
      </Route>
      <Route path="new" element={<NewEventView />} />
      <Route path="event/:eventId" element={<EventEditorView />} />
      <Route path="*" element={<Navigate to="." replace />} />
    </Routes>
  )
}
