import { createElement } from 'react'
import type { ModuleManifest } from '@/core/types'
import { PlayView, PlayWidget } from '@/features/online/PlayView'
import { RobloxView, RobloxWidget } from '@/features/online/RobloxView'
import { TwitchView, TwitchWidget } from '@/features/online/TwitchView'
import { YouTubeView, YouTubeWidget } from '@/features/online/YouTubeView'
import { GymView, GymWidget } from './gym/GymView'
import { InstagramView, InstagramWidget } from './instagram/InstagramView'
import { metadata } from './catalog'
import { EntryList, ListWidget } from './EntryList'
import { moduleId, type Definition } from './schema'
import { entryService } from './service'

const views = {
  roblox: { View: RobloxView, Widget: RobloxWidget },
  play: { View: PlayView, Widget: PlayWidget },
  gym: { View: GymView, Widget: GymWidget },
  instagram: { View: InstagramView, Widget: InstagramWidget },
  youtube: { View: YouTubeView, Widget: YouTubeWidget },
  twitch: { View: TwitchView, Widget: TwitchWidget },
}

/** All code and privileges originate here. Portable lists can only reach their own entries. */
export function extensionManifest(definition: Definition): ModuleManifest {
  const id = moduleId(definition)
  const meta = metadata(definition)
  const common = {
    ...meta, id, basePath: id, category: 'extension', version: '1.0.0',
    supportsStandalone: false, supportsHub: true, navItems: [], settings: { defaults: {} },
  }
  const widget = { title: meta.name, roomSlot: id, size: 'small' as const }
  if (typeof definition === 'string') {
    const { View, Widget } = views[definition]
    // Play's figures are private and never kept.
    const collections = definition === 'play' ? [] : [id + '.entries']
    return { ...common, collections, View, widget: { ...widget, Component: Widget } }
  }
  return {
    ...common,
    collections: [id + '.entries'],
    View: () => createElement(EntryList, { definition }),
    widget: { ...widget, Component: () => createElement(ListWidget, { definition }) },
    capabilities: {
      search: (storage, text) => entryService(storage, definition).search(text),
      resolveItem: (storage, type, itemId) => entryService(storage, definition).resolve(type, itemId),
      quickAdd: {
        placeholder: `Add to ${meta.name}…`,
        async add(storage, text) {
          await entryService(storage, definition).create(text)
        },
      },
    },
  }
}
