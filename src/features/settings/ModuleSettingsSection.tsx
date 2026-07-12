import { useState } from 'react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { createSettingsService } from '@/core/settings/settingsService'
import { useModuleSettings } from '@/core/settings/useModuleSettings'
import { Select } from '@/design/components'
import type { ModuleManifest, ModuleSettingField } from '@/core/types'

function FieldRow({ field, value, onChange }: {
  field: ModuleSettingField
  value: unknown
  onChange: (value: unknown) => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-2.5">
      <div className="min-w-0">
        <span className="block text-sm">{field.label}</span>
        {field.description && <span className="block text-xs text-ink-soft">{field.description}</span>}
      </div>
      {field.kind === 'toggle' ? (
        <input
          type="checkbox"
          checked={Boolean(value)}
          onChange={(event) => onChange(event.target.checked)}
          aria-label={field.label}
          className="size-4 accent-[var(--color-ink)]"
        />
      ) : (
        <Select value={String(value ?? '')} onChange={(event) => onChange(event.target.value)} aria-label={field.label}>
          {(field.options ?? []).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      )}
    </div>
  )
}

/**
 * One module's settings, rendered entirely from its manifest. Used by
 * the hub settings page and the standalone settings dialog alike.
 */
export function ModuleSettingsSection({ manifest, showHeader = true }: {
  manifest: ModuleManifest
  showHeader?: boolean
}) {
  const storage = useStorage()
  const [version, setVersion] = useState(0)
  const values = useModuleSettings(manifest.id, manifest.settings.defaults, version)
  const fields = manifest.settings.fields ?? []

  if (fields.length === 0 || values === undefined) return null

  async function update(key: string, value: unknown) {
    await createSettingsService(storage).updateModuleSettings(manifest.id, { [key]: value })
    setVersion((v) => v + 1)
  }

  return (
    <section>
      {showHeader && (
        <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold">
          <manifest.icon className="size-4" style={{ color: manifest.accentColor }} />
          {manifest.name}
        </h3>
      )}
      <div className="divide-y divide-line">
        {fields.map((field) => (
          <FieldRow key={field.key} field={field} value={values[field.key]} onChange={(value) => update(field.key, value)} />
        ))}
      </div>
    </section>
  )
}
