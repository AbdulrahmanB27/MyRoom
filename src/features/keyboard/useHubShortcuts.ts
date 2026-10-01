import { useLocation, useNavigate } from 'react-router-dom'
import { useShortcuts, type ShortcutBinding } from '@/design/keyboard'
import { useQuickAdd } from '@/features/quickadd/quickAddStore'
import { searchFocusState } from '@/features/search/searchFocus'
import type { ModuleManifest } from '@/core/types'

export interface HubShortcutOptions {
  /** The shell's route prefix: '/room' or '/simple'. Modules open at `${prefix}/${basePath}`, settings at `${prefix}/settings`. */
  prefix: string
  /** The hub's modules in the order the shell shows them; 1–9 open the first nine. */
  modules: ModuleManifest[]
  /** Where 0 goes and where search lives: the room's dashboard overlay, simple mode's Home. */
  home: { path: string; label: string }
  /** The other shell, where this one offers the switch (M). */
  switchTo?: { path: string; label: string }
  /** Off while the shell is busy with something else (the room editor). */
  enabled?: boolean
}

/**
 * The hub's global keys (scope 'shell' — a module view's own keys win):
 * Ctrl+K or / search everything · N quick add · 1–9 a module · 0 home ·
 * , settings · M the other shell. Room and simple mode call it with what
 * differs between them. Every key that navigates is marked `leaves`, so
 * unsaved work in the view warns first.
 */
export function useHubShortcuts({ prefix, modules, home, switchTo, enabled = true }: HubShortcutOptions) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const showQuickAdd = useQuickAdd((state) => state.show)
  const bindings: ShortcutBinding[] = [
    {
      combo: ['mod+k', '/'],
      label: 'Search everything',
      allowInInputs: true,
      leaves: true,
      handler: () => navigate(home.path, { state: searchFocusState(), replace: pathname === home.path }),
    },
    { combo: 'n', label: 'Quick add', handler: showQuickAdd },
    { combo: ',', label: 'Settings', leaves: true, handler: () => navigate(`${prefix}/settings`) },
    {
      combo: 'm',
      label: switchTo?.label ?? '',
      enabled: switchTo !== undefined,
      leaves: true,
      handler: () => switchTo && navigate(switchTo.path),
    },
    { combo: '0', label: home.label, group: 'Go to', leaves: true, handler: () => navigate(home.path) },
    ...modules.slice(0, 9).map((module, index) => ({
      combo: String(index + 1),
      label: module.name,
      group: 'Go to',
      leaves: true,
      handler: () => navigate(`${prefix}/${module.basePath}`),
    })),
  ]
  useShortcuts(enabled ? bindings : [])
}
