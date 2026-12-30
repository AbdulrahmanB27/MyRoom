import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { createSettingsService } from '@/core/settings/settingsService'
import type { ModuleManifest } from '@/core/types'
import { fitsColumns, homeOrder, readLayout, reorderVisible, toggleId, widgetGroups } from './layout'

const sync = {} as NonNullable<ModuleManifest['capabilities']>['sync']
const slot = (id: string, category = 'planning', linked = false) => ({
  module: { id, category, capabilities: linked ? { sync } : undefined },
})
const ids = (items: { module: { id: string } }[]) => items.map(({ module }) => module.id)

describe('dashboard layout', () => {
  it('fits both panels in the room overlay and uses one section at a time on narrow screens', () => {
    expect(fitsColumns(951)).toBe(false)
    expect(fitsColumns(960)).toBe(true)
    expect(fitsColumns(1440)).toBe(true)
  })

  it('keeps planners and a pair of extensions near the top as modules are added', () => {
    const ordered = homeOrder([
      slot('ideas'), slot('tasks', 'execution', true), slot('goals'),
      slot('calendar', 'planning', true), slot('a', 'extension'), slot('b', 'extension'), slot('c', 'extension'),
    ], [])
    expect(ids(ordered)).toEqual(['tasks', 'calendar', 'a', 'b', 'ideas', 'goals', 'c'])
  })

  it('respects explicit module order until a widget is pinned or moved and never reveals hidden modules', () => {
    const items = homeOrder([slot('tasks', 'execution', true), slot('ideas'), slot('new')], ['hidden', 'ideas', 'tasks'])
    expect(ids(items)).toEqual(['ideas', 'tasks', 'new'])
    const layout = readLayout({ pinned: ['hidden', 'new'], order: ['tasks', 'hidden', 'ideas'] })
    const groups = widgetGroups(items, layout)
    expect(ids(groups.pinned)).toEqual(['new'])
    expect(ids(groups.regular)).toEqual(['tasks', 'ideas'])
    expect(ids(widgetGroups(items, readLayout()).regular)).toEqual(['ideas', 'tasks', 'new'])
  })

  it('keeps the places of temporarily hidden or pinned cards while moving visible ones', () => {
    const order = reorderVisible(['first', 'hidden', 'second'], ['second', 'first', 'new'])
    expect(order).toEqual(['second', 'hidden', 'first', 'new'])
    expect(reorderVisible([], ['second', 'first'])).toEqual(['second', 'first'])
    expect(toggleId(toggleId(['first'], 'second'), 'second')).toEqual(['first'])
  })

  it('ignores malformed values in saved settings', () => {
    expect(readLayout({ order: [null, 'one', 'one', 2, ''], pinned: 1, wide: {}, hideNumbers: 'false' }))
      .toEqual({ ...readLayout(), order: ['one'] })
  })

  it('keeps section toggles, width and pins across Home and room visits independently of navigation', async () => {
    const storage = createMemoryStorage()
    const home = createSettingsService(storage)
    await home.updateAppSettings({ moduleOrder: ['tasks', 'ideas'] })
    const room = createSettingsService(storage)
    await Promise.all([
      home.changeScoped('dashboard', {}, () => ({ pinned: ['ideas'], wide: ['tasks'] })),
      room.changeScoped('dashboard', {}, () => ({ insightsCollapsed: true })),
    ])
    expect(readLayout(await home.getScoped('dashboard', {}))).toMatchObject({
      pinned: ['ideas'], wide: ['tasks'], insightsCollapsed: true, widgetsCollapsed: false,
    })
    expect((await room.getAppSettings()).moduleOrder).toEqual(['tasks', 'ideas'])
  })
})
