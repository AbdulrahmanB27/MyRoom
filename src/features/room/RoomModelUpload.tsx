import { Check, Circle, Download, LoaderCircle, TriangleAlert, X } from 'lucide-react'
import { useRef, useState, type DragEvent } from 'react'
import { useModuleVisibility } from '@/core/settings/moduleVisibility'
import { Button, Modal } from '@/design/components'
import { cn } from '@/design/cn'
import { emptyReport, MODEL_REQUIREMENTS, type CheckState, type ModelReport } from './modelRequirements'
import type { RoomModel } from './roomConfig'
import { getRoomTargets } from './targets'

/** A starter room that meets every requirement: something to open, look at and change. */
const TEMPLATE = 'wallpapers/room-template.glb'

const megabytes = (bytes: number) => Math.max(0, Math.floor(bytes / (1024 * 1024)))

function StateIcon({ state, checking }: { state: CheckState; checking: boolean }) {
  const shape = 'mt-0.5 size-4 shrink-0'
  if (checking) return <LoaderCircle aria-label="Checking" className={cn(shape, 'animate-spin text-ink-faint')} />
  if (state === 'pass') return <Check aria-label="Met" className={cn(shape, 'text-success')} />
  if (state === 'warn') return <TriangleAlert aria-label="Met, with a note" className={cn(shape, 'text-focus')} />
  if (state === 'fail') return <X aria-label="Not met" className={cn(shape, 'text-danger')} />
  return <Circle aria-label="Not checked yet" className={cn(shape, 'text-line-strong')} />
}

/**
 * A room of your own in three dimensions is a model, and a model is only
 * a room if you can stand somewhere in it, click its objects, and read
 * what is written on them. So uploading one is a check: the requirements
 * are listed before a file is chosen, each is answered for the file that
 * is — what is wrong, and what to change — and the model can only be used
 * once every one is met. The check itself (three.js with it) is loaded
 * when a file is chosen, never before.
 */
export function RoomModelUpload({ open, spare, onUse, onClose }: {
  open: boolean
  /** Bytes the room's other pictures and videos leave for a model (MAX_ROOM_ART_BYTES). */
  spare: number
  onUse: (room: RoomModel) => void
  onClose: () => void
}) {
  const fileInput = useRef<HTMLInputElement>(null)
  const hidden = useModuleVisibility((state) => state.hiddenModules)
  const [report, setReport] = useState<ModelReport | null>(null)
  const [checking, setChecking] = useState(false)
  // A check that finishes after another file was chosen (or the dialog closed) is not this one's.
  const run = useRef(0)

  async function check(file: File) {
    const mine = ++run.current
    setChecking(true)
    setReport(null)
    let result: ModelReport
    try {
      if (file.size > spare) {
        const { report: full, say } = emptyReport()
        say('file', 'fail', `The room's own pictures and videos leave about ${megabytes(spare)} MB for a model. Remove one of them, or make the model lighter.`)
        result = full
      } else {
        const { checkRoomModel } = await import('./scene3d/modelCheck')
        // Optional modules stay accessible from the dashboard. A room never needs a mesh per install.
        const targets = getRoomTargets()
          .filter((target) => !target.id.startsWith('ext-'))
          .map((target) => ({ id: target.id, name: target.name, shown: !hidden.includes(target.id) }))
        result = await checkRoomModel(file, targets)
      }
    } catch (error) {
      console.warn('[room] the model could not be checked', error)
      const { report: failed, say } = emptyReport()
      say('file', 'fail', 'It could not be checked. Try exporting it again as glTF Binary (.glb).')
      result = failed
    }
    if (mine !== run.current) return
    setReport(result)
    setChecking(false)
  }

  function close() {
    run.current += 1
    setReport(null)
    setChecking(false)
    onClose()
  }

  function drop(event: DragEvent) {
    event.preventDefault()
    const file = event.dataTransfer.files[0]
    if (file && !checking) void check(file)
  }

  const room = report?.room
  return (
    <Modal open={open} title="Upload a 3D room" onClose={close}>
      <div onDragOver={(event) => event.preventDefault()} onDrop={drop}>
        <p className="text-sm text-ink-soft">
          A 3D room is one model file. It has to be all of these before it can be your room — choose a file and each is
          checked, with what to change if it isn’t.
        </p>
        <ol aria-live="polite" className="mt-4 space-y-3">
          {MODEL_REQUIREMENTS.map((requirement) => {
            const result = report?.checks[requirement.id]
            // Once a requirement is met its explanation has done its work: the list stays short enough to see whole.
            const explained = !result || result.state === 'fail' || result.state === 'unknown'
            return (
              <li key={requirement.id} className="flex gap-2.5">
                <StateIcon state={result?.state ?? 'unknown'} checking={checking} />
                <div className="min-w-0">
                  <p className="text-sm leading-snug font-medium">{requirement.title}</p>
                  {explained && <p className="text-xs leading-relaxed text-ink-soft">{requirement.hint}</p>}
                  {result && result.notes.length > 0 && (
                    <ul className="mt-1 space-y-1">
                      {result.notes.map((note, index) => (
                        <li
                          key={index}
                          className={cn(
                            'text-xs leading-relaxed break-words',
                            note.state === 'fail' ? 'font-medium text-danger' : note.state === 'warn' ? 'text-ink' : 'text-ink-soft',
                          )}
                        >
                          {note.text}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
        {room && (
          <div className="mt-4 flex items-center gap-3 rounded-control border border-line bg-surface-2 p-2">
            <img src={room.posters.day} alt="" className="aspect-video w-40 shrink-0 rounded-sm object-cover" />
            <p className="text-sm leading-snug">
              It is a room.
              <span className="block text-xs text-ink-soft">This is it from its camera, by day.</span>
            </p>
          </div>
        )}
        {report && !room && !checking && (
          <p className="mt-4 text-sm font-medium text-danger">Not a room yet — put right what is marked, export it again, and choose the new file.</p>
        )}
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <a
            href={TEMPLATE}
            download="myroom-starter-room.glb"
            className="inline-flex items-center gap-1.5 rounded-control px-1 py-1 text-xs text-ink-soft underline decoration-line-strong underline-offset-2 hover:text-ink"
          >
            <Download className="size-3.5" /> A starter room that meets them all
          </a>
          <span className="ml-auto flex items-center gap-2">
            <Button size="sm" variant={room ? 'subtle' : 'primary'} disabled={checking} onClick={() => fileInput.current?.click()}>
              {checking ? 'Checking…' : report ? 'Choose another file' : 'Choose a .glb file'}
            </Button>
            <Button size="sm" variant="primary" disabled={!room} onClick={() => room && onUse(room)}>
              Use this room
            </Button>
          </span>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept=".glb,model/gltf-binary"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) void check(file)
            event.target.value = ''
          }}
        />
      </div>
    </Modal>
  )
}
