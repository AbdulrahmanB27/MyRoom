import { ChevronLeft, ChevronRight, CopyPlus, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { HOME_STATE } from '@/core/settings/DefaultViewRoute'
import { addDays, formatDayLabel, todayKey } from '@/core/utils/dates'
import { Button, Panel, SectionHeader } from '@/design/components'
import { useScheduleService } from '../hooks/useSchedule'
import { CategoryPalette } from '../components/CategoryPalette'
import { HourPaintColumn } from '../components/HourPaintColumn'
import { SleepPanel } from '../components/SleepPanel'

/**
 * The daily surface: paint where the hours went. Designed so a normal
 * day costs under a minute — copy yesterday or fill from the ideal,
 * then correct the cells that differed.
 */
export function ScheduleDayView() {
  const service = useScheduleService()
  const navigate = useNavigate()
  const base = useModuleBasePath('schedule')
  const { date: dateParam } = useParams()
  const today = todayKey()
  const date = dateParam ?? today

  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  const categories = useAsyncValue(() => service.listCategories(), [service, version])
  const day = useAsyncValue(() => service.getDay(date), [service, date, version])
  const dayType = useAsyncValue(() => service.dayTypeOf(date), [service, date])

  const [brush, setBrush] = useState<string | null>(null)
  // Default brush: the first non-sleep category once loaded.
  useEffect(() => {
    if (brush === null && categories?.length) {
      setBrush(categories.find((category) => category.system !== 'sleep')?.id ?? categories[0].id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categories])

  // Today's day is the module root; going there means the Day view, not wherever "Opens on" points.
  const goTo = (target: string) => navigate(target === today ? base : `${base}/day/${target}`, { state: HOME_STATE })

  if (!categories || !day) {
    return <p className="py-10 text-center text-sm text-ink-soft/70">Loading…</p>
  }

  const loggedHours = day.slots.filter((slot) => slot !== null).length

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionHeader
          title={date === today ? 'Today' : formatDayLabel(date)}
          description={`${dayType === 'weekend' ? 'Weekend' : 'Weekday'} · ${loggedHours}h logged`}
        />
        <div className="flex items-center gap-1">
          <Button size="sm" variant="ghost" onClick={() => goTo(addDays(date, -1))} aria-label="Previous day" data-tip="Previous day">
            <ChevronLeft className="size-4" />
          </Button>
          {date !== today && (
            <Button size="sm" variant="ghost" onClick={() => goTo(today)}>
              Today
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => goTo(addDays(date, 1))}
            disabled={date >= today}
            aria-label="Next day"
            data-tip="Next day"
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
        <Panel className="self-start p-4">
          <HourPaintColumn
            slots={day.slots}
            categories={categories}
            brush={brush}
            onPaint={async (hours) => {
              await service.paintSlots(date, hours, brush)
              refresh()
            }}
            showLabels
            nowHour={date === today ? new Date().getHours() : undefined}
          />
        </Panel>

        <div className="space-y-4">
          <Panel className="space-y-3 p-4">
            <span className="block text-xs font-medium text-ink-soft">Paint with</span>
            <CategoryPalette categories={categories} brush={brush} onBrushChange={setBrush} />
            <p className="text-xs text-ink-soft/80">
              Drag over the hours. Empty cells are fine — an honest gap beats a guessed fill.
            </p>
          </Panel>

          <Panel className="space-y-3 p-4">
            <span className="block text-xs font-medium text-ink-soft">Fill the gaps</span>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                data-tip="Paint this day's empty hours the way the day before went"
                onClick={async () => {
                  await service.copyPreviousDay(date)
                  refresh()
                }}
              >
                <CopyPlus className="size-4" /> Copy {date === today ? 'yesterday' : 'previous day'}
              </Button>
              <Button
                size="sm"
                data-tip="Paint this day's empty hours from your ideal day (the Ideal tab)"
                onClick={async () => {
                  await service.applyIdeal(date)
                  refresh()
                }}
              >
                <Sparkles className="size-4" /> Fill from ideal
              </Button>
            </div>
            <p className="text-xs text-ink-soft/80">Both land only on empty cells — your paint always wins.</p>
          </Panel>

          <Panel className="space-y-3 p-4">
            <span className="block text-xs font-medium text-ink-soft">Sleep</span>
            <SleepPanel
              sleepStart={day.sleepStart}
              sleepEnd={day.sleepEnd}
              sleepQuality={day.sleepQuality}
              onSave={async (sleep) => {
                await service.setSleep(date, sleep)
                refresh()
              }}
            />
            <p className="text-xs text-ink-soft/80">
              Last night, on this date's clock: the morning head and the bedtime tail paint themselves.
            </p>
          </Panel>
        </div>
      </div>
    </div>
  )
}
