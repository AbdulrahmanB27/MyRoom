import 'fake-indexeddb/auto'
import { describeStorageConformance } from '@/core/storage/storageConformance'
import { createIndexedDbStorage } from './indexedDbStorage'

let counter = 0

describeStorageConformance('indexeddb (local)', () => createIndexedDbStorage(`myroom-test-${counter++}`))
