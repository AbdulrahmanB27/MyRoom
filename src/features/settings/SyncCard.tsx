import {
  ArrowLeft,
  Check,
  CircleCheck,
  Copy,
  House,
  KeyRound,
  Link2,
  Merge,
  Monitor,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  allowThroughFirewall,
  discoverRooms,
  getFollow,
  getSharing,
  mergeIntoFollowed,
  SharingError,
  updateFollow,
  updateSharing,
  type DiscoveredRoom,
  type FollowFailure,
  type FollowState,
  type OwnAddress,
  type SharingState,
  type SharingUpdate,
} from '@/core/storage/companionSharing'
import { copyText } from '@/core/utils/clipboard'
import { Button, Input, Panel } from '@/design/components'
import { confirmAction } from '@/design/dialogs'

const ROW = 'rounded-control bg-surface-2/50 px-3 py-2.5'
const ALERT = 'text-xs text-[color:var(--color-quotes)]'
const CODE = 'rounded bg-surface-2 px-1.5 py-0.5 tabular-nums'
const NO_COMPANION = "Couldn't reach MyRoom on this PC."

/** `192.168.1.20` from `http://192.168.1.20:13180`. */
function hostOf(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return url
  }
}

/**
 * A switch inside this PC — Hyper-V, WSL, Docker, VirtualBox, VMware —
 * whose address no other device can use. Same rule as the companion's.
 */
const VIRTUAL_ADAPTER = /^vEthernet|virtualbox|vmware|hyper-v|docker|\bwsl\b/i

/** This PC's own addresses, virtual switches left out; older companions only report the sharing URLs. */
function ownAddresses(sharing: SharingState): OwnAddress[] {
  const addresses = sharing.addresses ?? sharing.urls.map((url) => ({ address: hostOf(url), network: '' }))
  return addresses.filter(({ network }) => !VIRTUAL_ADAPTER.test(network))
}

/** 10/8, 172.16/12, 192.168/16 — the only kind of network the companion searches. */
function isHomeNetwork(address: string): boolean {
  const [a, b] = address.split('.').map(Number)
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
}

/** Tailscale gives out carrier-NAT addresses, 100.64.0.0/10. */
function isTailscale({ address, network }: OwnAddress): boolean {
  return /tailscale/i.test(network) || /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(address)
}

const REACH_ADVICE =
  "On that PC, MyRoom must be running with Share this room on — in the desktop app, press 'Allow MyRoom through Windows Firewall' there too. The two PCs must be on the same Wi-Fi, or both on Tailscale."

/** What to tell the person when `who`'s room turned them away — each refusal has its own fix. */
function joinProblem(caught: unknown, who: string): string {
  if (!(caught instanceof SharingError)) return NO_COMPANION
  switch (caught.reason) {
    case 'unreachable':
      return `Couldn't reach ${who}. ${REACH_ADVICE}`
    case 'wrong-password':
      return `That isn't ${who}'s sync code — check it on that PC under Settings → Sync.`
    case 'sharing-off':
      return `${who} isn't sharing its room right now — turn on Share this room there.`
    case 'is-follower':
      return `${who} shows another PC's room itself — join that PC instead.`
    case 'self':
      return "That's this PC — pick your other one."
    case 'host-name':
      return 'Use its plain name (like ABDULRAHMANSPC) or its IP address.'
    case 'bad-address':
      return 'Type a PC name like ABDULRAHMANSPC or an address like 192.168.1.20.'
    case 'not-myroom':
      return "Something answered at that address, but it isn't MyRoom."
    case 'already-merged':
      return `This PC's own room was already added to ${who}'s.`
    case 'merge-failed':
      return `${who} didn't take this PC's own data (${caught.message}). Nothing changed — try again, or join without it.`
    default:
      return caught.message
  }
}

/** Why the room this PC follows isn't showing, from `GET /api/follow`'s `problem`. */
function followProblem(problem: FollowFailure | undefined, who: string): string {
  switch (problem) {
    case 'wrong-password':
      return `${who}'s sync code has changed — enter the new one (Settings → Sync on ${who}).`
    case 'sharing-off':
      return `${who} stopped sharing its room — turn Share this room back on there.`
    case 'is-follower':
      return `${who} now shows another PC's room itself — go back to this PC's own room, then join that PC instead.`
    default:
      return `Can't reach ${who} right now. ${REACH_ADVICE}`
  }
}

/** "This PC: NAME · 192.168.1.204 (Wi-Fi) · …" — what the other devices will need. */
function ThisPcLine({ sharing }: { sharing: SharingState }) {
  const addresses = ownAddresses(sharing)
  if (!sharing.name && addresses.length === 0) return null
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-ink-soft">
      <Monitor className="size-3.5 shrink-0" /> This PC:
      {sharing.name && <span className="font-medium text-ink">{sharing.name}</span>}
      {addresses.map(({ address, network }, index) => (
        <span key={address} className="whitespace-nowrap">
          {(index > 0 || sharing.name) && '· '}
          <code className={CODE}>{address}</code>
          {network && ` (${network})`}
        </span>
      ))}
    </p>
  )
}

/**
 * Share this room: off = this PC only; on = other devices open it with the
 * sync code. Applies live — the companion rebinds right after answering.
 */
function ShareSection({ state, onChange }: { state: SharingState; onChange: (state: SharingState) => void }) {
  const [draft, setDraft] = useState<string | undefined>()
  const [error, setError] = useState<string | undefined>()
  const [copied, setCopied] = useState(false)
  const [firewall, setFirewall] = useState<'busy' | 'allowed' | { error: string }>()

  async function post(update: SharingUpdate) {
    setError(undefined)
    try {
      onChange(await updateSharing(update))
      setDraft(undefined)
    } catch (caught) {
      if (caught instanceof SharingError) {
        setError(caught.message)
        return
      }
      // The answer can race the rebind; ask again once it has settled.
      setTimeout(() => {
        void getSharing()
          .then(onChange)
          .catch(() => {})
      }, 600)
    }
  }

  function commitCode() {
    if (draft === undefined || draft.trim() === state.password) {
      setDraft(undefined)
      return
    }
    void post({ password: draft })
  }

  async function copy() {
    const code = draft?.trim() || state.password
    if (!code || !(await copyText(code))) return
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  async function allowFirewall() {
    setFirewall('busy')
    try {
      await allowThroughFirewall()
      setFirewall('allowed')
    } catch (caught) {
      if (!(caught instanceof SharingError)) setFirewall({ error: NO_COMPANION })
      else if (caught.reason === 'cancelled')
        setFirewall({
          error: "Windows didn't get permission — press the button again and choose Yes.",
        })
      else setFirewall({ error: caught.message })
    }
  }

  const phoneUrl = state.urls[0]
  return (
    <div className={ROW}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <div>
          <span className="flex items-center gap-1.5 text-sm">
            <Wifi className="size-3.5" /> Share this room
          </span>
          <span className="block text-xs text-ink-soft">
            Lets your other PCs and your phone open the room that's on this PC.
          </span>
        </div>
        <input
          type="checkbox"
          checked={state.lan}
          onChange={(event) => {
            onChange({ ...state, lan: event.target.checked })
            void post({ lan: event.target.checked })
          }}
          aria-label="Share this room"
          className="size-4 accent-[var(--color-ink)]"
        />
      </div>
      {state.restart && (
        <p role="status" className={`mt-2 ${ALERT}`}>
          This MyRoom applies it on its next start: choose Quit on its tray icon, then open MyRoom again.
        </p>
      )}
      {state.lan && (
        <div className="mt-2.5 space-y-2 border-t border-line pt-2.5">
          {state.password !== undefined && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-1.5 text-xs text-ink-soft">
                <KeyRound className="size-3.5" /> Sync code
              </span>
              <Input
                value={draft ?? state.password}
                onChange={(event) => setDraft(event.target.value)}
                onBlur={commitCode}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.currentTarget.blur()
                  if (event.key === 'Escape') {
                    // Claimed: discarding the draft is this press's whole job (not closing Settings too).
                    event.preventDefault()
                    setDraft(undefined)
                  }
                }}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                aria-label="Sync code"
                className="max-w-44 font-mono tabular-nums"
              />
              <Button size="sm" onClick={() => void copy()}>
                {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {copied ? 'Copied' : 'Copy'}
              </Button>
              <Button
                size="sm"
                // Keep focus in the field so a half-typed draft is discarded, not committed on blur.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  setDraft(undefined)
                  void post({ regenerate: true })
                }}
                data-tip="Make a new code — other devices sign in again"
              >
                <RefreshCw className="size-3.5" /> New
              </Button>
              {error && (
                <span role="alert" className={`basis-full ${ALERT}`}>
                  {error}
                </span>
              )}
            </div>
          )}
          <p className="text-xs text-ink-soft">
            This code opens this PC's room. On your other PC, choose <em>Join another PC's room</em> and pick{' '}
            {state.name ?? 'this PC'} — typing the same code into that PC's own Share box does not link them.
          </p>
          <p className="text-xs text-ink-soft/80">
            8–64 plain characters. A new code signs your other devices out until they enter it.
          </p>
          {phoneUrl && (
            <p className="flex flex-wrap items-center gap-1.5 text-xs text-ink-soft">
              <Smartphone className="size-3.5 shrink-0" /> On your phone, open <code className={CODE}>{phoneUrl}</code>{' '}
              and enter the code.
            </p>
          )}
          {state.firewall && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="basis-full text-xs text-ink-soft">
                Can't be found from your other devices? Windows Firewall is the usual reason.
              </span>
              <Button size="sm" disabled={firewall === 'busy'} onClick={() => void allowFirewall()}>
                <ShieldCheck className="size-3.5" />
                {firewall === 'busy' ? 'Waiting for Windows…' : 'Allow MyRoom through Windows Firewall'}
              </Button>
              {firewall === 'allowed' && (
                <span className="flex items-center gap-1.5 text-xs text-ink-soft">
                  <CircleCheck className="size-3.5" style={{ color: 'var(--color-habits)' }} /> Allowed — try joining
                  again from the other PC.
                </span>
              )}
              {typeof firewall === 'object' && (
                <span role="alert" className={`basis-full ${ALERT}`}>
                  {firewall.error}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * Join another PC's room: the companion sweeps the Wi-Fi for PCs that are
 * sharing, so picking one replaces typing its address; a manual entry
 * stays for anything the sweep can't see. Then that PC's sync code, and
 * a reload — the data source of every open view just moved.
 */
function JoinSection({
  ownAddress,
  onTailscale,
  onHomeNetwork,
  kept,
}: {
  ownAddress: string | undefined
  onTailscale: boolean
  /** On a private (home or office) network — the only kind the companion searches. */
  onHomeNetwork: boolean
  /** Changes still kept for a room left (`GET /api/follow` → `kept`, `pending`). */
  kept?: { url?: string; name?: string; pending: number }
}) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState<DiscoveredRoom[] | 'searching' | 'unavailable'>('searching')
  const [typed, setTyped] = useState('')
  const [target, setTarget] = useState<{ url: string; name: string }>()
  const [code, setCode] = useState('')
  // What happens to this PC's own room: set aside (the default), or added to the one joined.
  const [merge, setMerge] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>()
  // Only the latest sweep may land; closing the panel outdates any in flight.
  const sweep = useRef(0)

  function look() {
    const run = ++sweep.current
    setSearch('searching')
    discoverRooms().then(
      (found) => {
        if (run === sweep.current) setSearch(found)
      },
      // A companion from before discovery: typing the address still works.
      () => {
        if (run === sweep.current) setSearch('unavailable')
      },
    )
  }

  function toggle() {
    if (open) {
      sweep.current++
      setOpen(false)
      setTarget(undefined)
      setError(undefined)
      return
    }
    setOpen(true)
    look()
  }

  function choose(next: { url: string; name: string }) {
    setTarget(next)
    setCode('')
    setError(undefined)
  }

  function back() {
    setTarget(undefined)
    setError(undefined)
  }

  async function join(event: FormEvent) {
    event.preventDefault()
    if (!target || busy) return
    setBusy(true)
    setError(undefined)
    try {
      try {
        await updateFollow({ url: target.url, password: code, merge })
      } catch (caught) {
        // Another room than the one changes are kept for — the companion
        // knows (by the PC's name), and asks first.
        if (!(caught instanceof SharingError) || caught.reason !== 'drops-kept') throw caught
        const pending = kept?.pending ?? 0
        const who = kept?.name || (kept?.url ? hostOf(kept.url) : 'the room you left')
        const yes = await confirmAction({
          title: `Drop ${pending || 'the'} ${pending === 1 ? 'change' : 'changes'} kept for ${who}'s room?`,
          message: `Changes made here while ${who} was away never reached it. Joining ${target.name}'s room instead drops them; joining ${who}'s room again would send them.`,
          confirmLabel: `Join ${target.name}`,
        })
        if (!yes) {
          setBusy(false)
          return
        }
        await updateFollow({ url: target.url, password: code, merge, dropKept: true })
      }
      window.location.reload()
    } catch (caught) {
      setError(joinProblem(caught, target.name))
      setBusy(false)
    }
  }

  const found = Array.isArray(search) ? search : undefined
  return (
    <div className={ROW}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <div>
          <span className="flex items-center gap-1.5 text-sm">
            <Link2 className="size-3.5" /> Join another PC's room
          </span>
          <span className="block text-xs text-ink-soft">
            Show the room that's on your other PC here too — one room on both PCs.
          </span>
        </div>
        <Button size="sm" aria-expanded={open} disabled={busy} onClick={toggle}>
          {open ? <X className="size-3.5" /> : <Search className="size-3.5" />} {open ? 'Close' : 'Find PCs'}
        </Button>
      </div>

      {open && target && (
        <form onSubmit={(event) => void join(event)} className="mt-2.5 space-y-2 border-t border-line pt-2.5">
          <p className="flex flex-wrap items-center gap-x-1.5 text-sm">
            <Monitor className="size-3.5" /> Join {target.name}
            {!target.name.includes(hostOf(target.url)) && (
              <span className="text-xs text-ink-soft tabular-nums">· {hostOf(target.url)}</span>
            )}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1.5 text-xs text-ink-soft">
              <KeyRound className="size-3.5" /> Its sync code
            </span>
            <Input
              autoFocus
              value={code}
              onChange={(event) => setCode(event.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-label={`${target.name}'s sync code`}
              className="max-w-44 font-mono"
            />
            <Button type="submit" size="sm" variant="primary" disabled={busy || !code.trim()}>
              {busy ? 'Joining…' : 'Join'}
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={back}>
              <ArrowLeft className="size-3.5" /> Back
            </Button>
          </div>
          <p className="text-xs text-ink-soft/80">Shown on {target.name} under Settings → Sync → Share this room.</p>
          <fieldset className="space-y-1.5" disabled={busy}>
            <legend className="mb-1 text-xs font-medium text-ink-soft">This PC's own room</legend>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="radio"
                name="own-room"
                checked={!merge}
                onChange={() => setMerge(false)}
                className="mt-1 size-3.5 accent-[var(--color-ink)]"
              />
              <span>
                Set it aside
                <span className="block text-xs text-ink-soft">Kept untouched — Go back to this PC's own room brings it back.</span>
              </span>
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="radio"
                name="own-room"
                checked={merge}
                onChange={() => setMerge(true)}
                className="mt-1 size-3.5 accent-[var(--color-ink)]"
              />
              <span>
                Add it to {target.name}'s room
                <span className="block text-xs text-ink-soft">
                  Its ideas, tasks, habits, goals and the rest join that room; {target.name}'s settings and room layout
                  stay as they are. This PC keeps its own copy too.
                </span>
              </span>
            </label>
          </fieldset>
          {error && (
            <p role="alert" className={ALERT}>
              {error}
            </p>
          )}
        </form>
      )}

      {open && !target && (
        <div className="mt-2.5 space-y-2.5 border-t border-line pt-2.5">
          {search === 'searching' && (
            <p className="flex items-center gap-1.5 text-xs text-ink-soft">
              <RefreshCw className="size-3.5 motion-safe:animate-spin" /> Looking for PCs sharing a room…
            </p>
          )}
          {found && found.length > 0 && (
            <ul className="space-y-1">
              {found.map((room) => {
                const ip = hostOf(room.url)
                const name = room.name || ip
                return (
                  <li
                    key={room.url}
                    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-control bg-surface px-2.5 py-1.5"
                  >
                    <span className="flex flex-wrap items-center gap-x-1.5 text-sm">
                      <Monitor className="size-3.5 shrink-0" /> {name}
                      {name !== ip && <span className="text-xs text-ink-soft tabular-nums">· {ip}</span>}
                      {room.network === 'Tailscale' && <span className="text-xs text-ink-soft">· via Tailscale</span>}
                      {room.following && <span className="text-xs text-ink-soft">(shows another PC's room)</span>}
                    </span>
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={room.following}
                      onClick={() => choose({ url: room.url, name })}
                    >
                      Join
                    </Button>
                  </li>
                )
              })}
            </ul>
          )}
          {found && found.length === 0 && (
            <div className="space-y-1 text-xs text-ink-soft">
              {onHomeNetwork ? (
                <p>
                  No PCs sharing a room were found{' '}
                  {onTailscale ? 'on this Wi-Fi or among your Tailscale devices' : 'on this Wi-Fi'}.
                </p>
              ) : (
                <p>
                  {onTailscale ? 'No PCs sharing a room were found among your Tailscale devices, and this' : 'This'}{' '}
                  network wasn't searched — it isn't a home network, and on a campus or café Wi-Fi other PCs usually
                  can't be reached.{' '}
                  {onTailscale
                    ? ''
                    : 'Install Tailscale on both PCs (free, one sign-in) and they find each other from anywhere.'}
                </p>
              )}
              <p>
                On the PC that has your room, open Settings → Sync and turn on Share this room — in the desktop app,
                press Allow MyRoom through Windows Firewall there too.
              </p>
            </div>
          )}
          {found && (
            <Button size="sm" variant="ghost" onClick={look}>
              <RefreshCw className="size-3.5" /> Search again
            </Button>
          )}
          <form
            className="space-y-1.5"
            onSubmit={(event) => {
              event.preventDefault()
              const text = typed.trim()
              if (text)
                choose({
                  url: text,
                  name: text.replace(/^https?:\/\//i, '').replace(/\/+$/, ''),
                })
            }}
          >
            <span className="block text-xs text-ink-soft">
              {found && found.length > 0
                ? 'Not in the list? Type its name or address'
                : search === 'unavailable'
                  ? "Type the other PC's name or address"
                  : "Or type the other PC's name or address"}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                placeholder="e.g. ABDULRAHMANSPC or 192.168.1.20"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                aria-label="Other PC's name or address"
                className="max-w-64 tabular-nums"
              />
              <Button type="submit" size="sm" disabled={!typed.trim()}>
                Next
              </Button>
            </div>
            {ownAddress && (
              <p className="text-xs text-ink-soft/80">
                This PC is <code className={CODE}>{ownAddress}</code> — enter the other one.
              </p>
            )}
          </form>
        </div>
      )}
    </div>
  )
}

/**
 * This PC shows another PC's room; the way back to its own is one button.
 * When that room stops answering it says why — and a changed code is
 * fixed right here, without leaving and joining again.
 */
function FollowingSection({
  url,
  name,
  reachable,
  problem,
  merged: mergedBefore,
  pending = 0,
  copy = false,
}: Omit<FollowState, 'url'> & { url: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const [merged, setMerged] = useState<number>()
  const [code, setCode] = useState('')
  const who = name || hostOf(url)

  async function bringOwnRoom() {
    const yes = await confirmAction({
      title: `Add this PC's own room to ${who}'s?`,
      message: `Its ideas, tasks, habits, goals and the rest join ${who}'s room; ${who}'s settings and room layout stay as they are. Anything already there isn't touched or doubled.`,
      confirmLabel: 'Add it',
    })
    if (!yes) return
    setBusy(true)
    setError(undefined)
    try {
      setMerged(await mergeIntoFollowed())
    } catch (caught) {
      setError(joinProblem(caught, who))
    } finally {
      setBusy(false)
    }
  }

  async function goHome() {
    // Changes waiting for that room stay with this PC's copy of it, and go
    // over when the same room is joined again — not before.
    if (pending > 0) {
      const yes = await confirmAction({
        title: `Go back with ${pending} ${pending === 1 ? 'change' : 'changes'} not yet sent?`,
        message: `${pending === 1 ? 'A change' : `${pending} changes`} made here while ${who} was away ${pending === 1 ? "hasn't" : "haven't"} reached it yet. ${pending === 1 ? 'It stays' : 'They stay'} on this PC and ${pending === 1 ? 'goes' : 'go'} over when you join ${who}'s room again — joining another PC's room first drops ${pending === 1 ? 'it' : 'them'}.`,
        confirmLabel: 'Go back',
      })
      if (!yes) return
    }
    setBusy(true)
    setError(undefined)
    try {
      await updateFollow(null)
      window.location.reload()
    } catch (caught) {
      setError(caught instanceof SharingError ? caught.message : NO_COMPANION)
      setBusy(false)
    }
  }

  async function reconnect(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError(undefined)
    try {
      await updateFollow({ url, password: code })
      window.location.reload()
    } catch (caught) {
      setError(joinProblem(caught, who))
      setBusy(false)
    }
  }

  return (
    <div className={`${ROW} space-y-1.5`}>
      <span className="flex flex-wrap items-center gap-1.5 text-sm">
        <Link2 className="size-3.5" /> Showing {who}'s room
        <code className={`${CODE} text-xs`}>{url}</code>
      </span>
      {reachable === true && (
        <p className="flex items-center gap-1.5 text-xs text-ink-soft">
          <CircleCheck className="size-3.5" style={{ color: 'var(--color-habits)' }} /> Connected
        </p>
      )}
      {reachable === false && (
        <p className={`flex items-start gap-1.5 ${ALERT}`}>
          <WifiOff className="mt-px size-3.5 shrink-0" /> {followProblem(problem, who)}
        </p>
      )}
      {reachable === false && copy && (
        <p className="text-xs text-ink-soft">
          Meanwhile this PC carries on with its own copy of {who}'s room
          {pending > 0
            ? ` — ${pending} ${pending === 1 ? 'change' : 'changes'} made here will go over as soon as it's back.`
            : `, and anything changed here goes over as soon as it's back.`}
        </p>
      )}
      {reachable === true && pending > 0 && (
        <p role="status" className="text-xs text-ink-soft">
          Sending {pending} {pending === 1 ? 'change' : 'changes'} made here while {who} was away…
        </p>
      )}
      {problem === 'wrong-password' && (
        <form onSubmit={(event) => void reconnect(event)} className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs text-ink-soft">
            <KeyRound className="size-3.5" /> New sync code
          </span>
          <Input
            value={code}
            onChange={(event) => setCode(event.target.value)}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-label={`${who}'s new sync code`}
            className="max-w-44 font-mono"
          />
          <Button type="submit" size="sm" variant="primary" disabled={busy || !code.trim()}>
            {busy ? 'Connecting…' : 'Connect'}
          </Button>
        </form>
      )}
      <p className="text-xs text-ink-soft">
        Everything on this PC — wallpaper, new-tab extension, browser — shows that room, and keeps working from a copy of
        it while {who} is asleep or away. This PC's own room is kept aside, untouched.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={busy} onClick={() => void goHome()}>
          <House className="size-3.5" /> Go back to this PC's own room
        </Button>
        {mergedBefore !== true && merged === undefined && (
          <Button
            size="sm"
            variant="ghost"
            disabled={busy || reachable === false}
            onClick={() => void bringOwnRoom()}
            data-tip={`Copy what's in this PC's own room into ${who}'s`}
          >
            <Merge className="size-3.5" /> Add this PC's own room to it
          </Button>
        )}
      </div>
      {mergedBefore === true && merged === undefined && (
        <p className="text-xs text-ink-soft">This PC's own room was added to {who}'s when you joined it.</p>
      )}
      {merged !== undefined && (
        <p role="status" className="flex items-center gap-1.5 text-xs text-ink-soft">
          <CircleCheck className="size-3.5" style={{ color: 'var(--color-habits)' }} />
          {merged === 0
            ? `${who}'s room already had everything from this PC.`
            : `Added ${merged} ${merged === 1 ? 'item' : 'items'} from this PC to ${who}'s room.`}
        </p>
      )}
      {error && (
        <p role="alert" className={ALERT}>
          {error}
        </p>
      )}
    </div>
  )
}

/**
 * Sync, for this PC's own companion (docs/COMPANION.md → "Two PCs"): who
 * this PC is on the network, sharing its room, and joining another PC's
 * room instead. Everything goes through the companion, which alone may
 * change these; `onFollowingChange` tells the page which room it shows.
 */
export function SyncCard({ onFollowingChange }: { onFollowingChange: (following: boolean) => void }) {
  // undefined = loading; null = this companion couldn't say.
  const [sharing, setSharing] = useState<SharingState | null>()
  const [follow, setFollow] = useState<FollowState>()

  useEffect(() => {
    let cancelled = false
    getSharing().then(
      (state) => {
        if (!cancelled) setSharing(state)
      },
      () => {
        if (!cancelled) setSharing(null)
      },
    )
    // Pings the followed PC first, so it can take a moment longer.
    getFollow()
      .catch((): FollowState => ({ url: null }))
      .then((state) => {
        if (cancelled) return
        setFollow(state)
        onFollowingChange(state.url !== null)
      })
    return () => {
      cancelled = true
    }
  }, [onFollowingChange])

  if (!sharing) return null
  const own = ownAddresses(sharing)
  return (
    <Panel className="space-y-3">
      <h3 className="text-sm font-semibold">Sync</h3>
      <ThisPcLine sharing={sharing} />
      {follow?.url ? (
        <FollowingSection {...follow} url={follow.url} />
      ) : (
        follow && (
          <>
            <ShareSection state={sharing} onChange={setSharing} />
            <JoinSection
              ownAddress={own[0]?.address}
              onTailscale={own.some(isTailscale)}
              onHomeNetwork={own.some(({ address }) => isHomeNetwork(address))}
              kept={follow.kept && follow.pending ? { ...follow.kept, pending: follow.pending } : undefined}
            />
          </>
        )
      )}
    </Panel>
  )
}
