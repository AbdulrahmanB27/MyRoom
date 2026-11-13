import { CopyPlus, Sparkles } from 'lucide-react'
import { Button } from '@/design/components'

/** The day's two fill helpers: the day before's hours, or the ideal's — empty hours only, so paint always wins. */
export function FillGapButtons({ isToday, onCopy, onIdeal }: {
  isToday: boolean
  onCopy: () => void
  onIdeal: () => void
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" data-tip="Paint this day's empty hours the way the day before went" onClick={onCopy}>
        <CopyPlus className="size-4" /> Copy {isToday ? 'yesterday' : 'previous day'}
      </Button>
      <Button size="sm" data-tip="Paint this day's empty hours from your ideal day (the Ideal tab)" onClick={onIdeal}>
        <Sparkles className="size-4" /> Fill from ideal
      </Button>
    </div>
  )
}
