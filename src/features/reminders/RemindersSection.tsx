import { BellRing } from 'lucide-react'
import { useEffect, useState } from 'react'
import { registry } from '@/core/registry/registry'
import { inModuleOrder, useModuleVisibility } from '@/core/settings/moduleVisibility'
import { testHostReminder } from '@/core/storage/companionReminders'
import { Button, Input, Select, SettingRow, Switch } from '@/design/components'
import { SettingsSection } from '@/features/settings/SettingsSection'
import { askBrowserPermission, browserPermission, raiseTest } from './browserRaiser'
import { LEAD_CHOICES, kindOn, withKind, type ReminderPrefs } from './plan'
import { loadReminders, saveReminders, useReminders } from './remindersStore'

const leadLabel = (minutes: number) =>
  minutes === 0 ? 'When it starts' : minutes === 60 ? '1 hour before' : `${minutes} minutes before`

/**
 * Settings → Reminders: this device's switch (off until turned on), a
 * switch for each thing a module can remind about — drawn from the
 * manifests, so a module that learns to remind shows up here by itself —
 * and when they come. It says plainly who raises them: the desktop app,
 * always; or this browser, only while MyRoom is open in it.
 */
export function RemindersSection({ id }: { id: string }) {
  const raiser = useReminders((state) => state.raiser)
  const prefs = useReminders((state) => state.prefs)
  const hiddenModules = useModuleVisibility((state) => state.hiddenModules)
  const moduleOrder = useModuleVisibility((state) => state.moduleOrder)
  const [permission, setPermission] = useState(browserPermission)
  const [note, setNote] = useState<string>()

  useEffect(() => {
    // The desktop app not answering just now leaves the switch waiting; the planner asks again.
    void loadReminders().catch(() => undefined)
  }, [])

  const sources = inModuleOrder(
    registry.getReminders().filter(({ module }) => module.supportsHub && !hiddenModules.includes(module.id)),
    moduleOrder,
    ({ module }) => module.id,
  )
  const byApp = raiser === 'app'
  const blocked = !byApp && permission !== 'granted' && permission !== 'default'
  const canRaise = byApp || permission === 'granted'

  const save = (next: ReminderPrefs) => {
    setNote(undefined)
    void saveReminders(next).catch(() => setNote('The desktop app didn’t take that — try again in a moment.'))
  }

  async function turn(on: boolean) {
    if (on && !byApp) {
      // The browser asks the person, and only from a click like this one.
      const answer = await askBrowserPermission()
      setPermission(answer)
      if (answer !== 'granted') return
    }
    save({ ...prefs, on })
  }

  async function test() {
    setNote(undefined)
    try {
      if (byApp) await testHostReminder()
      else raiseTest()
      setNote('Sent. Nothing on screen? Check that Windows’ Do not disturb is off and that MyRoom may show notifications.')
    } catch {
      setNote('The desktop app didn’t answer — is it running?')
    }
  }

  const where = byApp
    ? 'From the MyRoom desktop app on this PC, so they come while MyRoom is closed or behind your windows too. Each PC has its own switch.'
    : permission === 'unsupported'
      ? 'This browser can’t show notifications for this address. The MyRoom desktop app can, on the PC it runs on.'
      : permission === 'denied'
        ? 'Notifications are blocked for MyRoom in this browser — allow them in its site settings to switch this on.'
        : 'From this browser, and only while MyRoom is open in a tab. For reminders with MyRoom closed, install the MyRoom desktop app.'

  return (
    <SettingsSection id={id} title="Reminders" description="Notifications for what is due: tasks, events, habits still open.">
      <SettingRow
        as="label"
        label="Remind me on this device"
        description={
          <>
            {where}
            {note && (
              <span role="status" className="mt-0.5 block text-ink-faint">
                {note}
              </span>
            )}
          </>
        }
      >
        <Switch
          checked={prefs.on && canRaise}
          disabled={raiser === undefined || blocked}
          onChange={(on) => void turn(on)}
          label="Remind me on this device"
        />
      </SettingRow>
      {prefs.on && canRaise && (
        <>
          {sources.flatMap(({ module, reminders }) =>
            reminders.kinds.map((kind) => (
              <SettingRow
                key={`${module.id}.${kind.id}`}
                as="label"
                className="pl-6"
                label={
                  <span className="flex items-center gap-2">
                    <module.icon className="size-4 shrink-0" style={{ color: module.accentColor }} />
                    {kind.label}
                  </span>
                }
              >
                <Switch
                  checked={kindOn(prefs, module.id, kind.id)}
                  onChange={(on) => save(withKind(prefs, module.id, kind.id, on))}
                  label={kind.label}
                />
              </SettingRow>
            )),
          )}
          <SettingRow
            label="Morning and evening"
            description="The morning’s one notification gathers the day: what is on Today, the day’s events. A PC asleep at that hour shows it on waking."
          >
            <span className="flex items-center gap-2">
              {(['morningAt', 'eveningAt'] as const).map((field) => (
                <Input
                  key={field}
                  type="time"
                  value={prefs[field]}
                  // Half-typed, a time field says '': kept as it was until it is whole.
                  onChange={(event) => event.target.value && save({ ...prefs, [field]: event.target.value })}
                  aria-label={field === 'morningAt' ? 'Morning reminder at' : 'Evening reminder at'}
                  className="w-36 tabular-nums"
                />
              ))}
            </span>
          </SettingRow>
          <SettingRow label="Before an event" description="How long ahead of an event’s start its reminder comes.">
            <Select
              value={String(prefs.leadMinutes)}
              onChange={(event) => save({ ...prefs, leadMinutes: Number(event.target.value) })}
              aria-label="Remind before an event"
            >
              {[...new Set([...LEAD_CHOICES, prefs.leadMinutes])]
                .sort((a, b) => a - b)
                .map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {leadLabel(minutes)}
                  </option>
                ))}
            </Select>
          </SettingRow>
          <SettingRow label="Try it" description="One notification now, to see how they look and that nothing is muting them.">
            <Button size="sm" onClick={() => void test()}>
              <BellRing className="size-4" /> Send a test
            </Button>
          </SettingRow>
        </>
      )}
    </SettingsSection>
  )
}
