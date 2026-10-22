import { Compass } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EmptyState } from '@/design/components'

/**
 * An address that leads nowhere. Inside simple mode it renders in the
 * shell (`inSimple`) and leads back to Home — a phone has no room to go
 * back to; anywhere else, back to the room.
 */
export function NotFound({ inSimple = false }: { inSimple?: boolean }) {
  return (
    <div className={inSimple ? 'mx-auto max-w-lg' : 'mx-auto max-w-lg p-8'}>
      <EmptyState
        icon={Compass}
        title="Nothing lives here"
        description="This page doesn't exist — maybe it moved."
        action={
          <Link
            to={inSimple ? '/simple' : '/'}
            className="rounded-control px-2 py-1 text-sm font-medium underline underline-offset-4 pointer-coarse:py-2.5"
          >
            {inSimple ? 'Back to Home' : 'Back to the room'}
          </Link>
        }
      />
    </div>
  )
}
