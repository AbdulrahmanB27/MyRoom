import { ArrowLeft } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { formatDayLabel } from '@/core/utils/dates'
import { SectionHeader } from '@/design/components'
import { useEscapeLayer } from '@/design/keyboard'
import { DayEditor } from '../components/DayEditor'

/** Review or edit any past day: outcomes, color, note. */
export function HabitDayDetailView() {
  const { date = '' } = useParams()
  const navigate = useNavigate()
  const base = useModuleBasePath('habits')
  // Esc goes back like the Calendar link does — through DayEditor's unsaved-note guard when there is a day.
  const backToCalendar = () => navigate(`${base}/calendar`)
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(date)
  useEscapeLayer(!valid, backToCalendar, { level: 'view' })

  if (!valid) {
    return (
      <div className="space-y-4 py-10 text-center text-sm text-ink-soft">
        <p>That doesn't look like a date.</p>
        <Link to={`${base}/calendar`} className="underline underline-offset-4">
          Back to calendar
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Link
          to={`${base}/calendar`}
          className="flex items-center gap-1.5 text-sm text-ink-soft transition-colors duration-150 hover:text-ink"
        >
          <ArrowLeft className="size-4" /> Calendar
        </Link>
      </div>
      <SectionHeader title={formatDayLabel(date)} description="Review or edit this day." />
      <DayEditor date={date} onLeave={backToCalendar} />
    </div>
  )
}
