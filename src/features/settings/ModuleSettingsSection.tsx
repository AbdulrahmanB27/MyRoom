import { useState } from 'react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { createSettingsService } from '@/core/settings/settingsService'
import { useModuleSettings } from '@/core/settings/useModuleSettings'
import { cn } from '@/design/cn'
import { Select, SettingRow, Switch } from '@/design/components'
import type { ModuleManifest, ModuleSettingField } from '@/core/types'

function FieldRow({ field, value, onChange }: {
  field: ModuleSettingField
  value: unknown
  onChange: (value: unknown) => void
}) {
  if (field.kind === 'toggle') {
    // The whole row is the switch's label: a click anywhere on it toggles.
    return (
      <SettingRow as="label" label={field.label} description={field.description}>
        <Switch checked={Boolean(value)} onChange={onChange} />
      </SettingRow>
    )
  }
  return (
    <SettingRow label={field.label} description={field.description}>
      <Select value={String(value ?? '')} onChange={(event) => onChange(event.target.value)} aria-label={field.label}>
        {(field.options ?? []).map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
    </SettingRow>
  )
}

/**
 * One module's settings, rendered entirely from its manifest: a row per
 * field, divided. Used by Settings → Modules (under the module's own
 * header row) and the standalone settings dialog alike.
 */
export function ModuleSettingsSection({ manifest, className }: { manifest: ModuleManifest; className?: string }) {
  const storage = useStorage()
  const stored = useModuleSettings(manifest.id, manifest.settings.defaults)
  // What was changed here shows at once. Re-reading after each change would blank the
  // rows while it loads, and take the focus from the control just used.
  const [changed, setChanged] = useState<Record<string, unknown>>({})
  const fields = manifest.settings.fields ?? []

  if (fields.length === 0 || stored === undefined) return null
  const values: Record<string, unknown> = { ...stored, ...changed }

  async function update(key: string, value: unknown) {
    setChanged((current) => ({ ...current, [key]: value }))
    await createSettingsService(storage).updateModuleSettings(manifest.id, { [key]: value })
  }

  return (
    <div className={cn('divide-y divide-line', className)}>
      {fields.map((field) => (
        <FieldRow key={field.key} field={field} value={values[field.key]} onChange={(value) => update(field.key, value)} />
      ))}
    </div>
  )
}
