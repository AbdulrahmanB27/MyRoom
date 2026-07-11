import { Compass } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EmptyState } from '@/design/components'

export function NotFound() {
  return (
    <div className="mx-auto max-w-lg p-8">
      <EmptyState
        icon={Compass}
        title="Nothing lives here"
        description="This path doesn't map to a room object or module."
        action={
          <Link to="/" className="text-sm font-medium underline underline-offset-4">
            Back to the room
          </Link>
        }
      />
    </div>
  )
}
