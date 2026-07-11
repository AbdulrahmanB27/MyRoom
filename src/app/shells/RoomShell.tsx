import { LayoutList, Settings } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { registry } from '@/core/registry/registry'
import { cn } from '@/design/cn'
import type { CSSProperties, ReactNode } from 'react'

/**
 * Room mode — the cozy evening study. Placeholder scene for Phase 1:
 * fixed object positions, pure CSS art, every object one click from its
 * module. The room is a dashboard first, a scene second.
 */

function RoomObject({
  label,
  onClick,
  style,
  className,
  children,
}: {
  label: string
  onClick: () => void
  style?: CSSProperties
  className?: string
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Open ${label}`}
      style={style}
      className={cn(
        'group absolute flex flex-col items-center gap-2 rounded-xl p-3 outline-none',
        'transition-transform duration-150 hover:-translate-y-1',
        'focus-visible:ring-2 focus-visible:ring-room-glow/70',
        className,
      )}
    >
      <span className="transition-[filter] duration-150 group-hover:drop-shadow-[0_0_14px_rgba(255,185,94,0.35)]">
        {children}
      </span>
      <span className="rounded-full bg-black/30 px-2.5 py-0.5 text-[11px] tracking-wide text-room-ink/70 transition-colors duration-150 group-hover:bg-black/50 group-hover:text-room-ink">
        {label}
      </span>
    </button>
  )
}

function TrackerWallArt() {
  return (
    <span className="grid w-36 grid-cols-7 gap-1 rounded-lg border border-white/10 bg-black/20 p-2.5">
      {Array.from({ length: 28 }, (_, i) => (
        <span
          key={i}
          className="aspect-square rounded-[3px]"
          style={{ backgroundColor: [2, 5, 9, 12, 16, 19, 23].includes(i) ? 'var(--color-habits)' : 'rgb(255 255 255 / 0.09)' }}
        />
      ))}
    </span>
  )
}

function PosterArt() {
  return (
    <span className="flex h-36 w-28 items-center justify-center rounded-md border-4 border-[#2a2119] bg-[#42352a] shadow-lg">
      <span className="flex size-16 items-center justify-center rounded-full border-2 border-[color:var(--color-goals)]/60">
        <span className="flex size-10 items-center justify-center rounded-full border-2 border-[color:var(--color-goals)]/70">
          <span className="size-4 rounded-full bg-[color:var(--color-goals)]" />
        </span>
      </span>
    </span>
  )
}

function QuoteBoardArt() {
  return (
    <span className="relative block h-28 w-36 rounded-lg border-4 border-[#5b452e] bg-[#8a6a45]/80 shadow-lg">
      <span className="absolute top-3 left-3 h-8 w-10 -rotate-3 rounded-sm bg-[#f5ead2] shadow" />
      <span className="absolute top-5 right-4 h-10 w-9 rotate-2 rounded-sm bg-[#f0e0c8] shadow" />
      <span className="absolute bottom-3 left-10 h-7 w-12 rotate-1 rounded-sm bg-[color:var(--color-quotes)]/80 shadow" />
    </span>
  )
}

function FileCabinetArt() {
  return (
    <span className="flex h-40 w-28 flex-col gap-1.5 rounded-lg bg-[#4f4234] p-2 shadow-lg">
      {[0, 1, 2].map((i) => (
        <span key={i} className="flex flex-1 items-center justify-center rounded-md bg-[#5d4e3d] shadow-inner">
          <span className="h-1.5 w-10 rounded-full bg-[color:var(--color-ideas)]/80" />
        </span>
      ))}
    </span>
  )
}

function PlannerArt() {
  return (
    <span className="flex h-20 w-28 rounded-md bg-[#f0e6d2] shadow-lg">
      <span className="h-full w-3 rounded-l-md bg-[color:var(--color-tasks)]" />
      <span className="flex flex-1 flex-col justify-center gap-1.5 px-2.5">
        <span className="h-1 w-4/5 rounded bg-[#b9ac95]" />
        <span className="h-1 w-3/5 rounded bg-[#b9ac95]" />
        <span className="h-1 w-2/3 rounded bg-[#b9ac95]" />
      </span>
    </span>
  )
}

function MonitorArt() {
  return (
    <span className="flex flex-col items-center">
      <span className="flex h-24 w-40 items-center justify-center rounded-lg border-4 border-[#191410] bg-[#101418] shadow-lg">
        <span className="text-[11px] tracking-widest text-[#9fc4e8] uppercase opacity-80">Simple mode</span>
      </span>
      <span className="h-4 w-3 bg-[#191410]" />
      <span className="h-1.5 w-16 rounded-full bg-[#191410]" />
    </span>
  )
}

function RoomScene() {
  const navigate = useNavigate()
  const open = (basePath: string) => navigate(`/simple/${basePath}`)
  return (
    <div className="relative hidden flex-1 md:block">
      <RoomObject label="Habits" onClick={() => open('habits')} className="top-[16%] left-[7%]">
        <TrackerWallArt />
      </RoomObject>
      <RoomObject label="Goals" onClick={() => open('goals')} className="top-[10%] left-[30%]">
        <PosterArt />
      </RoomObject>
      <RoomObject label="Quotes" onClick={() => open('quotes')} className="top-[14%] right-[7%]">
        <QuoteBoardArt />
      </RoomObject>
      <RoomObject label="Ideas" onClick={() => open('ideas')} className="right-[9%] bottom-[18%]">
        <FileCabinetArt />
      </RoomObject>

      {/* Desk group */}
      <div className="absolute bottom-[14%] left-1/2 -translate-x-1/2">
        <div className="relative flex flex-col items-center">
          <div className="flex items-end gap-6">
            <RoomObject label="Dashboard" onClick={() => navigate('/simple')} className="relative"
              style={{ position: 'relative' }}>
              <MonitorArt />
            </RoomObject>
            <RoomObject label="Tasks" onClick={() => open('tasks')} className="relative" style={{ position: 'relative' }}>
              <PlannerArt />
            </RoomObject>
          </div>
          <div className="h-3 w-[26rem] max-w-[60vw] rounded bg-[#3d3222] shadow-lg" />
          <div className="flex w-[24rem] max-w-[55vw] justify-between px-6">
            <span className="h-16 w-2.5 bg-[#33291c]" />
            <span className="h-16 w-2.5 bg-[#33291c]" />
          </div>
        </div>
      </div>

      {/* Lamp glow (decor) */}
      <div
        aria-hidden
        className="pointer-events-none absolute top-0 left-1/2 h-[70%] w-[70%] -translate-x-1/2"
        style={{
          background:
            'radial-gradient(ellipse at 50% 20%, color-mix(in srgb, var(--color-room-glow) 16%, transparent), transparent 65%)',
        }}
      />
    </div>
  )
}

/** Compact room for small screens: same destinations, larger targets. */
function RoomCompact() {
  const navigate = useNavigate()
  return (
    <div className="grid flex-1 content-start gap-3 p-5 md:hidden">
      {registry.getAll().map((module) => (
        <button
          key={module.id}
          type="button"
          onClick={() => navigate(`/simple/${module.basePath}`)}
          className="flex items-center gap-3 rounded-panel border border-white/10 bg-black/20 px-4 py-3 text-left"
        >
          <module.icon className="size-5" style={{ color: module.accentColor }} />
          <span>
            <span className="block text-sm font-medium text-room-ink">{module.name}</span>
            <span className="block text-xs text-room-ink/60">{module.description}</span>
          </span>
        </button>
      ))}
    </div>
  )
}

export function RoomShell() {
  const navigate = useNavigate()
  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-room-bg text-room-ink">
      {/* Wall and floor */}
      <div aria-hidden className="absolute inset-x-0 top-0 bottom-[18%] bg-gradient-to-b from-room-wall-lit to-room-wall" />
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-[18%] bg-room-floor" />
      <div
        aria-hidden
        className="pointer-events-none absolute right-0 bottom-[16%] left-0 mx-auto h-8 w-2/3 rounded-[50%] bg-black/25 blur-md"
      />

      {/* Global controls stay outside the fiction of the room */}
      <header className="relative z-10 flex items-center justify-between px-6 py-4">
        <div>
          <h1 className="font-display text-xl tracking-wide">MyRoom</h1>
          <p className="text-xs text-room-ink/60">your personal operating system</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/simple')}
            className="flex items-center gap-2 rounded-control border border-white/15 bg-black/25 px-3 py-1.5 text-sm transition-colors duration-150 hover:bg-black/40"
          >
            <LayoutList className="size-4" /> Simple mode
          </button>
          <button
            type="button"
            disabled
            title="Settings arrive with the settings surface"
            className="flex items-center gap-2 rounded-control border border-white/10 bg-black/15 px-3 py-1.5 text-sm opacity-45"
          >
            <Settings className="size-4" />
          </button>
        </div>
      </header>

      <RoomScene />
      <RoomCompact />
    </div>
  )
}
