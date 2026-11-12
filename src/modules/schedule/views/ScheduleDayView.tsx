import { ChevronLeft, ChevronRight, CopyPlus, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { HOME_STATE } from '@/core/settings/DefaultViewRoute'
import { addDays, formatDayLabel, todayKey } from '@/core/utils/dates'
import { Button, IconButton, LoadingState, Panel, SectionHeader } from '@/design/components'
import { useScheduleRevision, useScheduleService } from '../hooks/useSchedule'
import { BrushPanel } from '../components/CategoryPalette'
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
  const revision = useScheduleRevision()
  // Kept while a paint (here or elsewhere) reloads, so the column never blinks (or drops the keyboard's place).
  const categories = useAsyncValue(() => service.listCategories(true), [service, version, revision], {
    keepPrevious: true,
  })
  const loaded = useAsyncValue(() => service.getDay(date), [service, date, version, revision], { keepPrevious: true })
  // …but only while it is the day on screen: just after a change of day the
  // previous one is still kept, and a sleep edit on it would write its times
  // into the new date.
  const day = loaded?.date === date ? loaded : undefined
  const dayType = useAsyncValue(() => service.dayTypeOf(date), [service, date])

  const [brush, setBrush] = useState<string | null>(null)
  // Default brush: the first non-sleep category once loaded.
  useEffect(() => {
    if (brush === null && categories?.length) {
      const active = categories.filter((category) => !category.archived)
      setBrush(active.find((category) => category.system !== 'sleep')?.id ?? active[0]?.id ?? null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categories])

  // Today's day is the module root; going there means the Day view, not wherever "Opens on" points.
  const goTo = (target: string) => navigate(target === today ? base : `${base}/day/${target}`, { state: HOME_STATE })

  if (!categories || !day) return <LoadingState />

  const loggedHours = day.slots.filter((slot) => slot !== null).length
  const title = date === today ? 'Today' : formatDayLabel(date)

  return (
    <div className="space-y-6">
      <SectionHeader
        title={title}
        description={`${dayType === 'weekend' ? 'Weekend' : 'Weekday'} · ${loggedHours}h logged`}
        actions={
          <div className="flex items-center gap-1">
            <IconButton label="Previous day" onClick={() => goTo(addDays(date, -1))}>
              <ChevronLeft className="size-4" />
            </IconButton>
            {date !== today && (
              <Button size="sm" variant="ghost" onClick={() => goTo(today)}>
                Today
              </Button>
            )}
            <IconButton label="Next day" tipAlign="end" onClick={() => goTo(addDays(date, 1))} disabled={date >= today}>
              <ChevronRight className="size-4" />
            </IconButton>
          </div>
        }
      />

      {/* Wide: the column on the left, the brush and helpers beside it. A phone
          puts the brush first, stuck to the top while the hours scroll under it. */}
      <div className="grid gap-4 md:grid-cols-[minmax(0,300px)_minmax(0,1fr)] md:grid-rows-[auto_1fr] md:gap-6">
        <BrushPanel
          categories={categories.filter((category) => !category.archived)}
          brush={brush}
          onBrushChange={setBrush}
          className="md:col-start-2 md:row-start-1"
          hint={
            <>
              <span className="pointer-coarse:hidden">
                Drag over the hours. Empty cells are fine — an honest gap beats a guessed fill.
              </span>
              <span className="hidden pointer-coarse:inline">
                Tap an hour, or hold a moment and drag.
              </span>
            </>
          }
        />

        <Panel className="self-start md:col-start-1 md:row-span-2 md:row-start-1">
          <HourPaintColumn
            slots={day.slots}
            categories={categories}
            brush={brush}
            onPaint={async (hours) => {
              await service.paintSlots(date, hours, brush)
              refresh()
            }}
            label={`Hours of ${title}`}
            showLabels
            showNames
            nowHour={date === today ? new Date().getHours() : undefined}
          />
        </Panel>

        {/* The day's helpers share one panel: two short sections, a line between. */}
        <Panel className="divide-y divide-line self-start px-0 py-0 md:col-start-2">
          <section aria-label="Fill the gaps" className="space-y-3 p-5">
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
            <p className="text-xs text-ink-faint">Both fill empty hours only — your paint always wins.</p>
          </section>
          <section aria-label="Sleep" className="space-y-3 p-5">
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
            <p className="text-xs text-ink-faint">Last night's sleep paints its own hours, morning and bedtime.</p>
          </section>
        </Panel>
      </div>
    </div>
  )
}
