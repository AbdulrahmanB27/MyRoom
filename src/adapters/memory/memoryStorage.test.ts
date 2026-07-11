import { describeStorageConformance } from '@/core/storage/storageConformance'
import { createMemoryStorage } from './memoryStorage'

describeStorageConformance('memory (mock cloud)', () => createMemoryStorage())
