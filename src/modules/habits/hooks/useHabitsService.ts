import { useMemo } from 'react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { createHabitsService } from '../services/habits.service'

export function useHabitsService() {
  const storage = useStorage()
  return useMemo(() => createHabitsService(storage), [storage])
}
