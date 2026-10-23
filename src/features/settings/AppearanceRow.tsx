import { useStorage } from '@/core/runtime/RuntimeProvider'
import { createSettingsService } from '@/core/settings/settingsService'
import { useThemeStore } from '@/core/theme/themeStore'
import { Select, SettingRow } from '@/design/components'
import type { ThemeMode } from '@/core/types'

/**
 * The theme picker. Reads the current mode from the theme store (the
 * controller loaded it from settings), applies changes instantly, and
 * persists them. Works in every shell.
 */
export function AppearanceRow() {
  const storage = useStorage()
  const mode = useThemeStore((state) => state.mode)

  async function change(theme: ThemeMode) {
    useThemeStore.getState().setMode(theme)
    await createSettingsService(storage).updateAppSettings({ theme })
  }

  return (
    <SettingRow
      label="Appearance"
      description="Auto follows your system. Daylight follows the clock — light by day, dark in the evening."
    >
      <Select
        value={mode ?? 'light'}
        onChange={(event) => void change(event.target.value as ThemeMode)}
        aria-label="Appearance"
        disabled={mode === null}
      >
        <option value="light">Light</option>
        <option value="dark">Dark</option>
        <option value="auto">Auto — system</option>
        <option value="daylight">Daylight — by the clock</option>
      </Select>
    </SettingRow>
  )
}
