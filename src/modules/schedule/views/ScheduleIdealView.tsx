import { useEffect, useState } from 'react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { LoadingState, Panel, SectionHeader } from '@/design/components'
import { useScheduleService } from '../hooks/useSchedule'
import { BrushPanel } from '../components/CategoryPalette'
import { HourPaintColumn } from '../components/HourPaintColumn'
import type { ScheduleDayType } from '../schema'

const TEMPLATES: { dayType: ScheduleDayType; title: string }[] = [
  { dayType: 'weekday', title: 'Weekday' },
  { dayType: 'weekend', title: 'Weekend' },
]

/**
 * The ideal day, painted the same way real days are. Balance measures
 * every logged day against these, and "Fill from ideal" copies them.
 */
export function ScheduleIdealView() {
  const service = useScheduleService()
  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  const categories = useAsyncValue(() => service.listCategories(true), [service, version], { keepPrevious: true })
  const templates = useAsyncValue(() => service.getTemplates(), [service, version], { keepPrevious: true })

  const [brush, setBrush] = useState<string | null>(null)
  useEffect(() => {
    if (brush === null && categories?.length) {
      const active = categories.filter((category) => !category.archived)
      setBrush(active.find((category) => category.system !== 'sleep')?.id ?? active[0]?.id ?? null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categories])

  if (!categories || !templates) return <LoadingState />

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Ideal day"
        description="How you want the hours to fall. Balance compares reality against this."
      />
      <BrushPanel
        categories={categories.filter((category) => !category.archived)}
        brush={brush}
        onBrushChange={setBrush}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        {TEMPLATES.map(({ dayType, title }) => (
          <Panel key={dayType} className="p-4">
            <h3 className="mb-2 text-sm font-semibold">{title}</h3>
            <HourPaintColumn
              slots={templates[dayType].slots}
              categories={categories}
              brush={brush}
              onPaint={async (hours) => {
                await service.paintTemplateSlots(dayType, hours, brush)
                refresh()
              }}
              label={`${title} ideal`}
              showLabels
              showNames
              size="ideal"
            />
          </Panel>
        ))}
      </div>
    </div>
  )
}
