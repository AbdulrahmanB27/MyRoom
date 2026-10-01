import { Navigate, Route, Routes } from 'react-router-dom'
import { DefaultViewRoute } from '@/core/settings/DefaultViewRoute'
import { tasksSettingsDefaults, tasksViewPaths } from '../settings'
import { TaskDetailView } from './TaskDetailView'
import { TasksAllView } from './TasksAllView'
import { TasksArchivedView } from './TasksArchivedView'
import { TasksCompletedView } from './TasksCompletedView'
import { TasksLaterView } from './TasksLaterView'
import { TasksLayout } from './TasksLayout'
import { TasksProjectsView } from './TasksProjectsView'
import { TasksTodayView } from './TasksTodayView'

/** Module root: owns internal routing, mounted by any shell. The root opens the "Opens on" view. */
export function TasksModule() {
  return (
    <Routes>
      <Route element={<TasksLayout />}>
        <Route
          index
          element={
            <DefaultViewRoute
              moduleId="tasks"
              defaults={tasksSettingsDefaults}
              pathsByView={tasksViewPaths}
              home={<TasksTodayView />}
            />
          }
        />
        <Route path="today" element={<TasksTodayView />} />
        <Route path="later" element={<TasksLaterView />} />
        <Route path="projects" element={<TasksProjectsView />} />
        <Route path="projects/:projectId" element={<TasksProjectsView />} />
        <Route path="all" element={<TasksAllView />} />
        <Route path="completed" element={<TasksCompletedView />} />
        <Route path="archived" element={<TasksArchivedView />} />
      </Route>
      <Route path="task/:taskId" element={<TaskDetailView />} />
      <Route path="*" element={<Navigate to="." replace />} />
    </Routes>
  )
}
