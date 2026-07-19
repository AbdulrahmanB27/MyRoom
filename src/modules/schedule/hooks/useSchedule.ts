import { useMemo } from 'react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { createScheduleService } from '../services/schedule.service'

export function useScheduleService() {
  const storage = useStorage()
  return useMemo(() => createScheduleService(storage), [storage])
}
