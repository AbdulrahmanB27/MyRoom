import { createContext, useContext, type DependencyList } from 'react'
import { useAsyncValue } from './useAsyncValue'

/**
 * When a widget host wants fresh numbers: any change of the value reloads
 * every widget under it (a quick add, a return from an overlay, data
 * written in another window, midnight).
 */
const WidgetRefresh = createContext<string | number>(0)

export const WidgetRefreshProvider = WidgetRefresh.Provider

/**
 * A widget's data: loaded on mount, and again whenever its host asks
 * (WidgetRefreshProvider) — in place. The last numbers stay on screen
 * until the new ones arrive, so a refresh never flashes the widget back
 * to its loading state, and a bar that changed slides to its new value.
 */
export function useWidgetValue<T>(load: () => Promise<T>, deps: DependencyList): T | undefined {
  const revision = useContext(WidgetRefresh)
  return useAsyncValue(load, [...deps, revision], { keepPrevious: true })
}
