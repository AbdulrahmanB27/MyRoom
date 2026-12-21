import { Download, ExternalLink, Plus, Trash2, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { useRuntime } from '@/core/runtime/RuntimeProvider'
import { Button, IconButton, LoadingState, Modal, Switch } from '@/design/components'
import { confirmAction } from '@/design/dialogs'
import { openWebStore } from '@/features/online/client'
import { catalog, metadata } from './catalog'
import { changeExtensions, refreshExtensions, useExtensions } from './controller'
import { ExtensionBuilder } from './ExtensionBuilder'
import { MAX_BYTES, moduleId, readDefinition, type Definition, type ListDefinition } from './schema'
import { extensionService, type Installation } from './service'

function download(definition: ListDefinition) {
  const data = JSON.stringify(definition, null, 2)
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = definition.id + '.myroom.json'
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function Description({ definition }: { definition: Definition }) {
  const { name, icon: Icon, description, accentColor } = metadata(definition)
  return (
    <div className="flex min-w-0 flex-1 items-start gap-2.5">
      <Icon className="mt-0.5 size-5 shrink-0" style={{ color: accentColor }} />
      <div className="min-w-0 space-y-1 wrap-anywhere">
        <p className="text-sm font-semibold">{name}</p>
        <p className="text-xs leading-relaxed text-ink-soft">{description}</p>
        {typeof definition === 'string' && <p className="text-xs font-medium text-ink-soft">Requires Online for stats</p>}
      </div>
    </div>
  )
}

export function ExtensionStore({ online = false }: { online?: boolean }) {
  const { shell, storage } = useRuntime()
  const navigate = useNavigate()
  const file = useRef<HTMLInputElement>(null)
  const { rows, removed, ready, skipped, error } = useExtensions()
  const [dialog, setDialog] = useState<'build' | ListDefinition | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const service = extensionService(storage)

  async function visitStore() {
    setProblem('')
    setBusy(true)
    try {
      await openWebStore()
    } catch (reason) {
      setProblem(reason instanceof Error ? reason.message : 'Couldn’t open the store in your browser.')
    } finally {
      setBusy(false)
    }
  }

  function close() {
    if (busy) return
    setProblem('')
    setDialog(null)
  }

  async function importFile(source: File) {
    setProblem('')
    try {
      if (source.size > MAX_BYTES) throw new Error('Choose a definition of 16 KB or less.')
      setDialog(readDefinition(await source.text()))
    } catch (reason) {
      setProblem(reason instanceof Error ? reason.message : 'Couldn’t read this file.')
    }
  }

  async function change(action: () => Promise<unknown>) {
    if (busy) return
    setProblem('')
    setBusy(true)
    try {
      await changeExtensions(storage, action)
      setDialog(null)
    } catch (reason) {
      setProblem(reason instanceof Error ? reason.message : 'Couldn’t save this change. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const install = (definition: Definition) => void change(() => service.install(definition))

  async function uninstall(row: Installation) {
    if (await confirmAction({
      title: 'Uninstall ' + metadata(row.definition).name + '?',
      message: typeof row.definition === 'string'
        ? 'This removes the extension from MyRoom. Manage account connections in Online settings.'
        : 'Your entries and links stay in your planner. Reinstall this definition to access them again.',
      confirmLabel: 'Uninstall',
    })) await change(() => service.remove(row.id))
  }

  if (!ready) return <LoadingState />
  if (error) return <Button onClick={() => void refreshExtensions(storage)}>Couldn’t load extensions. Try again</Button>

  const available = catalog.filter((definition) => !rows.some((row) => row.id === moduleId(definition)))
  const previous = removed.filter((row) => !catalog.some((item) => JSON.stringify(item) === JSON.stringify(row.definition)))
  const alert = problem && <p role="alert" className="mt-3 text-sm wrap-anywhere text-danger">{problem}</p>

  function offer(definition: Definition, restore = false) {
    const action = restore ? 'Reinstall' : 'Install'
    return (
      <li key={moduleId(definition)} className="flex flex-col items-start justify-between gap-3 rounded-control border border-line p-3">
        <Description definition={definition} />
        <Button size="sm" disabled={busy} aria-label={action + ' ' + metadata(definition).name}
          onClick={() => install(definition)}>{action}</Button>
      </li>
    )
  }

  return (
    <div className="space-y-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="primary" onClick={() => { setProblem(''); setDialog('build') }}>
          <Plus className="size-4" /> Create extension
        </Button>
        <Button size="sm" onClick={() => file.current?.click()}>
          <Upload className="size-4" /> Import JSON
        </Button>
        <input hidden ref={file} type="file" accept=".json,application/json" aria-label="Extension JSON"
          onChange={({ target }) => {
            const selected = target.files?.[0]
            target.value = ''
            if (selected) void importFile(selected)
          }} />
        {online && (
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => void visitStore()}>
            Web store <ExternalLink className="size-3.5" />
          </Button>
        )}
      </div>
      <p className="text-xs text-ink-soft">
        Build a list or install a template offline. Exporting shares the definition only. Your entries stay in your planner.
        {!online && ' The web store shortcut requires Online in MyRoom for Windows.'}
      </p>
      {skipped > 0 && <p role="status" className="text-sm text-danger">Skipped {skipped} unsupported or excess extensions.</p>}
      {!dialog && alert}
      {rows.length > 0 && (
        <div>
          <h3 className="font-display font-semibold">Installed · {rows.length}</h3>
          <ul className="divide-y divide-line">
            {rows.map((row) => {
              const { definition, id, enabled } = row
              const { name, accentColor } = metadata(definition)
              return (
                <li key={id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1 basis-48"><Description definition={definition} /></div>
                  <div className="flex items-center gap-1.5">
                    <Switch label={'Enable ' + name} accent={accentColor} disabled={busy} checked={enabled}
                      onChange={(value) => void change(() => service.enable(id, value))} />
                    <Button size="sm" disabled={!enabled} aria-label={'Open ' + name}
                      onClick={() => navigate('/' + shell + '/' + id)}>Open</Button>
                    {typeof definition !== 'string' && (
                      <IconButton label={'Export ' + name} onClick={() => download(definition)}><Download className="size-4" /></IconButton>
                    )}
                    <IconButton tone="danger" label={'Uninstall ' + name} disabled={busy} onClick={() => void uninstall(row)}>
                      <Trash2 className="size-4" />
                    </IconButton>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}
      {available.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-display font-semibold">Available extensions</h3>
          <ul className="grid gap-2 sm:grid-cols-2">{available.map((item) => offer(item))}</ul>
        </div>
      )}
      {previous.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm font-medium">Previously installed · {previous.length}</summary>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">{previous.map(({ definition }) => offer(definition, true))}</ul>
        </details>
      )}
      {dialog && createPortal(
        <Modal open title={dialog === 'build' ? 'Create extension' : 'Review extension'} onClose={close}>
          {dialog === 'build' ? <ExtensionBuilder busy={busy} install={install} /> : (
            <div className="space-y-4">
              <Description definition={dialog} />
              <p className="text-xs text-ink-soft">Local list · {dialog.id} · schema {dialog.schemaVersion}</p>
              <ul className="divide-y divide-line text-sm">
                <li className="flex justify-between py-1.5">Title <span className="text-ink-soft">required</span></li>
                {dialog.fields.map((field) => (
                  <li key={field.key} className="flex justify-between gap-3 py-1.5 wrap-anywhere">
                    {field.label} <span className="text-ink-soft">{field.type}</span>
                  </li>
                ))}
              </ul>
              <Button variant="primary" disabled={busy} onClick={() => install(dialog)}>Install extension</Button>
            </div>
          )}
          {alert}
        </Modal>, document.body,
      )}
    </div>
  )
}
