import { ChevronLeft, ChevronRight } from 'lucide-react'
import { parseDateKey } from '@/core/utils/dates'
import { Button, IconButton } from '@/design/components'
import { shiftMonth } from '../utils/occurrences'

/** Over the month grid: the month named between its arrows, and a way back to today. */
export function MonthBar({ month, onMonth, onToday, showingToday }: {
  /** 'YYYY-MM' shown. */
  month: string
  /** Go to another month, 'YYYY-MM'. */
  onMonth: (month: string) => void
  onToday: () => void
  /** Today is the day open: nothing for Today to do. */
  showingToday: boolean
}) {
  const label = parseDateKey(`${month}-01`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-1">
        <IconButton label="Previous month" onClick={() => onMonth(shiftMonth(month, -1))}>
          <ChevronLeft className="size-4" />
        </IconButton>
        <span className="min-w-40 text-center text-sm font-semibold">{label}</span>
        <IconButton label="Next month" onClick={() => onMonth(shiftMonth(month, 1))}>
          <ChevronRight className="size-4" />
        </IconButton>
      </div>
      <Button size="sm" variant="ghost" disabled={showingToday} onClick={onToday}>
        Today
      </Button>
    </div>
  )
}
