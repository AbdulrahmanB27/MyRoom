import { Navigate, Route, Routes } from 'react-router-dom'
import { DefaultViewRoute } from '@/core/settings/DefaultViewRoute'
import { scheduleSettingsDefaults, scheduleViewPaths } from '../settings'
import { ScheduleBalanceView } from './ScheduleBalanceView'
import { ScheduleCategoriesView } from './ScheduleCategoriesView'
import { ScheduleDayView } from './ScheduleDayView'
import { ScheduleIdealView } from './ScheduleIdealView'
import { ScheduleLayout } from './ScheduleLayout'
import { ScheduleWeekView } from './ScheduleWeekView'

/** Module root; mounted by any shell at its base path. */
export function ScheduleModule() {
  return (
    <Routes>
      <Route element={<ScheduleLayout />}>
        <Route
          index
          element={
            <DefaultViewRoute
              moduleId="schedule"
              defaults={scheduleSettingsDefaults}
              pathsByView={scheduleViewPaths}
              home={<ScheduleDayView />}
            />
          }
        />
        <Route path="day/:date" element={<ScheduleDayView />} />
        <Route path="week" element={<ScheduleWeekView />} />
        <Route path="ideal" element={<ScheduleIdealView />} />
        <Route path="balance" element={<ScheduleBalanceView />} />
        <Route path="categories" element={<ScheduleCategoriesView />} />
      </Route>
      <Route path="*" element={<Navigate to="." replace />} />
    </Routes>
  )
}
