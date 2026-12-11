import { ArrowLeft } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { LIVE_WALLPAPER_ENTRY, LIVE_WALLPAPER_ORIGIN } from '@/adapters/companion/liveWallpaperApi'
import { setLiveWallpaperEnabled } from '@/core/desktop/liveWallpaper'
import { Button } from '@/design/components'
import { showNotice } from '@/design/dialogs'

const pointerEventName = 'myroom-live-wallpaper-pointer'

export function LiveWallpaperLayer({
  name, revision, covered, children,
}: {
  name: string
  revision: string
  covered: boolean
  children: ReactNode
}) {
  const iframe = useRef<HTMLIFrameElement>(null)
  const [returning, setReturning] = useState(false)

  useEffect(() => {
    function relay(event: MessageEvent<unknown>) {
      const frame = iframe.current
      if (!frame || event.origin !== LIVE_WALLPAPER_ORIGIN || event.source !== frame.contentWindow) return
      if (!event.data || typeof event.data !== 'object') return
      const { type, phase, what } = event.data as Record<string, unknown>

      if (type === 'myroom-live-wallpaper-ready') {
        frame.dataset.liveWallpaperReady = 'true'
        return
      }
      if (type !== pointerEventName || (phase !== 'over' && phase !== 'down')) return
      if (what === 'desktop' || what === 'room' || what === 'text') {
        window.dispatchEvent(new CustomEvent(pointerEventName, { detail: { phase, what } }))
      }
    }
    window.addEventListener('message', relay)
    return () => window.removeEventListener('message', relay)
  }, [])

  async function returnToRoom() {
    setReturning(true)
    try {
      await setLiveWallpaperEnabled(false)
    } catch (error) {
      setReturning(false)
      await showNotice('Could not return to Room', error instanceof Error ? error.message : undefined)
    }
  }

  return (
    <div data-desktop="" className="relative h-full overflow-hidden bg-[#0c1521]">
      <iframe
        key={revision}
        ref={iframe}
        title={name + ' live wallpaper'}
        src={LIVE_WALLPAPER_ENTRY}
        data-live-wallpaper=""
        sandbox="allow-scripts allow-same-origin allow-downloads allow-forms"
        referrerPolicy="origin"
        allow="autoplay"
        inert={covered}
        className="absolute inset-0 size-full border-0"
      />
      {!covered && (
        <Button
          size="sm" disabled={returning}
          className="absolute top-18 right-5 z-10 bg-[#111a27eb] text-white shadow-md enabled:hover:bg-[#243447]"
          onClick={() => void returnToRoom()}
        >
          <ArrowLeft className="size-4" aria-hidden /> Return to Room
        </Button>
      )}
      {children}
    </div>
  )
}
