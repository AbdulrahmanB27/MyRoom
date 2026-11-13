import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { HOME_STATE } from '@/core/settings/DefaultViewRoute'
import { addDays, formatDayLabel, todayKey } from '@/core/utils/dates'
import { Button, IconButton, LoadingState, Panel, SectionHeader } from '@/design/components'
import { useScheduleDay } from '../hooks/useScheduleDay'
import { BrushPanel } from '../components/CategoryPalette'
import { FillGapButtons } from '../components/FillGapButtons'
import { HourPaintColumn } from '../components/HourPaintColumn'
import { SleepPanel } from '../components/SleepPanel'

/**
 * The daily surface: paint where the hours went. Designed so a normal
 * day costs under a minute — copy yesterday or fill from the ideal,
 * then correct the cells that differed.
 */
export function ScheduleDayView() {
  const navigate = useNavigate()
  const base = useModuleBasePath('schedule')
  const { date: dateParam } = useParams()
  const today = todayKey()
  const date = dateParam ?? today
  const { categories, day, dayType, brush, setBrush, paint, copyPrevious, applyIdeal, saveSleep } = useScheduleDay(date)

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
            onPaint={(hours) => void paint(hours)}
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
            <FillGapButtons
              isToday={date === today}
              onCopy={() => void copyPrevious()}
              onIdeal={() => void applyIdeal()}
            />
            <p className="text-xs text-ink-faint">Both fill empty hours only — your paint always wins.</p>
          </section>
          <section aria-label="Sleep" className="space-y-3 p-5">
            <span className="block text-xs font-medium text-ink-soft">Sleep</span>
            <SleepPanel
              sleepStart={day.sleepStart}
              sleepEnd={day.sleepEnd}
              sleepQuality={day.sleepQuality}
              onSave={(sleep) => void saveSleep(sleep)}
            />
            <p className="text-xs text-ink-faint">Last night's sleep paints its own hours, morning and bedtime.</p>
          </section>
        </Panel>
      </div>
    </div>
  )
}
