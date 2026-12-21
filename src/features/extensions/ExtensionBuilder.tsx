import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import { Button, IconButton, Input, Select } from '@/design/components'
import { accents, fieldTypes, icons, MAX_FIELDS, type Field, type ListDefinition } from './schema'
import { metadata } from './catalog'

const blank: ListDefinition = {
  schemaVersion: 1, name: '', id: '', description: '', icon: 'list', accent: 'teal', fields: [],
}

function slug(name: string) {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-$/g, '').slice(0, 40)
}

export function ExtensionBuilder({ busy, install }: { busy: boolean; install: (definition: ListDefinition) => void }) {
  const [draft, setDraft] = useState(blank)
  const [customId, setCustomId] = useState(false)
  const [nextKey, setNextKey] = useState(1)
  const { icon: Icon, accentColor } = metadata(draft)
  const patch = (updates: Partial<ListDefinition>) => setDraft((current) => ({ ...current, ...updates }))
  const changeField = (key: string, updates: Partial<Field>) =>
    patch({ fields: draft.fields.map((field) => field.key === key ? { ...field, ...updates } : field) })

  function addField() {
    patch({ fields: [...draft.fields, { key: 'field-' + nextKey, type: 'text', label: '' }] })
    setNextKey(nextKey + 1)
  }

  return (
    <form className="space-y-4 text-sm" onSubmit={(event) => { event.preventDefault(); install(draft) }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1">
          <span>Name</span>
          <Input autoFocus required maxLength={40} placeholder="Film journal" value={draft.name}
            onChange={({ target }) => patch({ name: target.value, id: customId ? draft.id : slug(target.value) })} />
        </label>
        <label className="space-y-1">
          <span>Extension ID</span>
          <Input required maxLength={40} placeholder="film-journal" value={draft.id}
            onChange={({ target }) => { setCustomId(true); patch({ id: target.value }) }} />
        </label>
      </div>
      <label className="block space-y-1">
        <span>Description</span>
        <Input required maxLength={180} value={draft.description} placeholder="Collect films I want to see."
          onChange={({ target }) => patch({ description: target.value })} />
      </label>
      <div className="flex items-center gap-2">
        <Icon className="size-6 shrink-0" style={{ color: accentColor }} />
        <Select aria-label="Icon" className="flex-1" value={draft.icon}
          onChange={({ target }) => patch({ icon: target.value as ListDefinition['icon'] })}>
          {icons.map((icon) => <option key={icon} value={icon}>{icon}</option>)}
        </Select>
        <Select aria-label="Accent" className="flex-1" value={draft.accent}
          onChange={({ target }) => patch({ accent: target.value as ListDefinition['accent'] })}>
          {accents.map((accent) => <option key={accent} value={accent}>{accent}</option>)}
        </Select>
      </div>
      <div className="space-y-2 border-t border-line pt-3">
        <p className="font-medium">Entry fields</p>
        <p className="text-xs text-ink-soft">Every entry has a title. Add up to {MAX_FIELDS} optional fields.</p>
        {draft.fields.map((field, index) => (
          <div key={field.key} className="flex items-center gap-2">
            <Input aria-label={'Field ' + (index + 1) + ' name'} className="min-w-0 flex-1" placeholder="Field name"
              required maxLength={40} value={field.label} onChange={({ target }) => changeField(field.key, { label: target.value })} />
            <Select aria-label={'Field ' + (index + 1) + ' type'} value={field.type}
              onChange={({ target }) => changeField(field.key, { type: target.value as Field['type'] })}>
              {fieldTypes.map((type) => <option key={type} value={type}>{type}</option>)}
            </Select>
            <IconButton label={'Remove field ' + (index + 1)}
              onClick={() => patch({ fields: draft.fields.filter((item) => item.key !== field.key) })}>
              <X className="size-4" />
            </IconButton>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap justify-between gap-2">
        <Button onClick={addField} disabled={draft.fields.length >= MAX_FIELDS}><Plus className="size-4" /> Add field</Button>
        <Button variant="primary" type="submit" disabled={busy}>Create and install</Button>
      </div>
    </form>
  )
}
