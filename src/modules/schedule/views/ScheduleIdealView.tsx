import { useEffect, useState } from 'react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { Panel, SectionHeader } from '@/design/components'
import { useScheduleService } from '../hooks/useSchedule'
import { CategoryPalette } from '../components/CategoryPalette'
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
  const categories = useAsyncValue(() => service.listCategories(), [service, version])
  const templates = useAsyncValue(() => service.getTemplates(), [service, version])

  const [brush, setBrush] = useState<string | null>(null)
  useEffect(() => {
    if (brush === null && categories?.length) {
      setBrush(categories.find((category) => category.system !== 'sleep')?.id ?? categories[0].id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categories])

  if (!categories || !templates) {
    return <p className="py-10 text-center text-sm text-ink-soft/70">Loading…</p>
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Ideal day"
        description="How you want the hours to fall. Balance compares reality against this."
      />
      <Panel className="space-y-3 p-4">
        <span className="block text-xs font-medium text-ink-soft">Paint with</span>
        <CategoryPalette categories={categories} brush={brush} onBrushChange={setBrush} />
      </Panel>
      <div className="grid gap-5 sm:grid-cols-2 sm:max-w-2xl">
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
              showLabels
              compact
            />
          </Panel>
        ))}
      </div>
    </div>
  )
}
