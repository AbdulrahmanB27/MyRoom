import { useMemo } from 'react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { createQuotesService } from '../services/quotes.service'

export function useQuotesService() {
  const storage = useStorage()
  return useMemo(() => createQuotesService(storage), [storage])
}
