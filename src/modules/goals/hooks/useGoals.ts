import { useMemo } from 'react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { createGoalsService } from '../services/goals.service'

export function useGoalsService() {
  const storage = useStorage()
  return useMemo(() => createGoalsService(storage), [storage])
}
