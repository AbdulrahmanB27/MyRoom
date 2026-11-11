/**
 * MyRoom MCP server — hands the app to an AI agent as a set of typed
 * tools (Model Context Protocol, stdio transport).
 *
 * A headless fourth shell: every tool goes through the SAME module
 * services as the UI, over the companion storage adapter — same
 * validation, same entity shapes, same data file. Nothing here may
 * bypass the service layer (docs/AGENT_ACCESS.md).
 *
 * Zero dependencies, like the companion itself: the protocol surface an
 * agent needs (initialize / tools/list / tools/call, newline-delimited
 * JSON-RPC 2.0) is small enough to speak directly.
 *
 * Build: npm run build:mcp   Run: node dist-mcp/myroom-mcp.mjs
 * Options: --url http://127.0.0.1:13180 (a different companion port)
 */
import { createInterface } from 'node:readline'
import { createCompanionStorage } from '@/adapters/companion/companionStorage'
import { addDays, todayKey } from '@/core/utils/dates'
import { createIdeasService } from '@/modules/ideas/services/ideas.service'
import { createTasksService } from '@/modules/tasks/services/tasks.service'
import { createHabitsService } from '@/modules/habits/services/habits.service'
import { createGoalsService } from '@/modules/goals/services/goals.service'
import { createQuotesService } from '@/modules/quotes/services/quotes.service'
import { createScheduleService } from '@/modules/schedule/services/schedule.service'
import { formatHours, sleepMinutes } from '@/modules/schedule/utils/time'
import { createCalendarService } from '@/modules/calendar/services/calendar.service'
import { countdownLabel } from '@/modules/calendar/utils/countdown'
import { progressLabel, repeatLabel } from '@/modules/calendar/utils/format'
import type { Occurrence } from '@/modules/calendar/utils/occurrences'
import { progressOf } from '@/modules/calendar/utils/progress'
import type { EventRepeat, MonthlyRule } from '@/modules/calendar/schema'
import type { WeekStart } from '@/modules/calendar/settings'
import type { IdeasView } from '@/modules/ideas/services/ideas.service'
import { isOverdue, whenOf, type TasksView } from '@/modules/tasks/services/tasks.service'
import type { Task, TaskPriority } from '@/modules/tasks/schema'

const argValue = (flag: string) => {
  const index = process.argv.indexOf(flag)
  return index !== -1 ? process.argv[index + 1] : undefined
}
const COMPANION_URL = argValue('--url') ?? process.env.MYROOM_URL ?? 'http://127.0.0.1:13180'

const storage = createCompanionStorage(COMPANION_URL)
const ideas = createIdeasService(storage)
const tasks = createTasksService(storage)
const habits = createHabitsService(storage)
const goals = createGoalsService(storage)
const quotes = createQuotesService(storage)
const schedule = createScheduleService(storage)
const calendar = createCalendarService(storage)

type Args = Record<string, unknown>
const str = (args: Args, key: string): string | undefined =>
  typeof args[key] === 'string' && (args[key] as string).trim() !== '' ? (args[key] as string) : undefined
const num = (args: Args, key: string): number | undefined =>
  typeof args[key] === 'number' && Number.isFinite(args[key]) ? (args[key] as number) : undefined

const DATE_HINT = "Local date 'YYYY-MM-DD'; omit for today."

/** Which list a task is on, in the app's words. */
const listName = (task: Task) => ({ today: 'Today', later: 'Later', done: 'Done' })[whenOf(task)]
const taskLine = (task: Task) =>
  `${task.id} | ${task.title} | ${listName(task)} | p${task.priority}${task.dueDate ? ` | due ${task.dueDate}` : ''}`

/** Weekday names as add_event takes them, 0 (Sunday) on. */
const WEEKDAY_NAMES = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const

/**
 * One calendar occurrence on a line: its days, its times (or all day), the
 * title with its repeat rule, how far through it is while under way, the
 * event's id.
 */
const occurrenceLine = (occurrence: Occurrence, weekStartsOn: WeekStart, now = new Date()) => {
  const { event, date, endDate } = occurrence
  const days = endDate === date ? date : `${date}..${endDate}`
  const time = event.allDay ? 'all day' : [event.startTime, event.endTime].filter(Boolean).join('–')
  const rule = repeatLabel(event, { weekStartsOn })
  const progress = progressOf(occurrence, now)
  const under = progress ? ` [under way: ${progressLabel(progress, occurrence)}]` : ''
  return `${days} | ${time} | ${event.title}${rule ? ` (${rule})` : ''}${under} | ${event.id}`
}

interface Tool {
  name: string
  description: string
  inputSchema: Record<string, unknown>
  run: (args: Args) => Promise<string>
}

const schema = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: 'object',
  properties,
  required,
})

const tools: Tool[] = [
  {
    name: 'capture_idea',
    description: "Capture an idea into MyRoom's Ideas inbox. One thought per call; the first line becomes the title.",
    inputSchema: schema(
      {
        text: { type: 'string', description: 'The idea itself.' },
        category: { type: 'string', description: 'Optional category label.' },
        tags: { type: 'array', items: { type: 'string' }, description: 'Optional tags.' },
      },
      ['text'],
    ),
    async run(args) {
      const idea = await ideas.captureIdea({
        text: str(args, 'text') ?? '',
        category: str(args, 'category'),
        tags: Array.isArray(args.tags) ? (args.tags as string[]) : undefined,
      })
      return `Captured idea ${idea.id}: "${idea.title}" (inbox)`
    },
  },
  {
    name: 'list_ideas',
    description: 'List ideas. Views: inbox (default), all, favorites, completed, archived.',
    inputSchema: schema({
      view: { type: 'string', enum: ['inbox', 'all', 'favorites', 'completed', 'archived'] },
      search: { type: 'string' },
      limit: { type: 'number', description: 'Max results (default 20).' },
    }),
    async run(args) {
      const list = await ideas.listIdeas({
        view: (str(args, 'view') ?? 'inbox') as IdeasView,
        search: str(args, 'search'),
        sort: 'newest',
      })
      const limit = num(args, 'limit') ?? 20
      if (list.length === 0) return 'No ideas match.'
      return list
        .slice(0, limit)
        .map((idea) => `${idea.id} | ${idea.title} | ${idea.status}${idea.tags.length ? ` | #${idea.tags.join(' #')}` : ''}`)
        .join('\n')
    },
  },
  {
    name: 'add_task',
    description:
      'Add a task. Lands on Today unless later is true; a Later task with a due date comes back to Today on that day. ' +
      'A Today task without a due date is dated today, so left undone it reads as overdue tomorrow. ' +
      'Priority 1 = highest, 5 = lowest, default 3 (priority only orders a list, it never moves a task).',
    inputSchema: schema(
      {
        title: { type: 'string' },
        priority: { type: 'number', description: '1–5.' },
        due: {
          type: 'string',
          description: DATE_HINT.replace('; omit for today.', "; omit for today's date on Today, no date on Later."),
        },
        later: { type: 'boolean', description: 'true = put it on Later instead of Today.' },
      },
      ['title'],
    ),
    async run(args) {
      const task = await tasks.captureTask({
        title: str(args, 'title') ?? '',
        priority: num(args, 'priority') as TaskPriority | undefined,
        dueDate: str(args, 'due'),
        when: args.later === true ? 'later' : 'today',
      })
      const due = task.dueDate ? ` due ${task.dueDate}` : ''
      return `Added task ${task.id} to ${listName(task)}: "${task.title}"${due} (priority ${task.priority})`
    },
  },
  {
    name: 'list_tasks',
    description:
      'List tasks. Views: today (default — what to do today, overdue first), later (can wait, soonest date first), ' +
      'all (every open task), completed.',
    inputSchema: schema({
      view: { type: 'string', enum: ['today', 'later', 'all', 'completed'] },
      search: { type: 'string' },
    }),
    async run(args) {
      // 'inbox' was the old capture list; its tasks now read as Today.
      const asked = str(args, 'view') ?? 'today'
      const list = await tasks.listTasks({
        view: (asked === 'inbox' ? 'today' : asked) as TasksView,
        search: str(args, 'search'),
      })
      if (list.length === 0) return 'No tasks match.'
      return list.map(taskLine).join('\n')
    },
  },
  {
    name: 'complete_task',
    description: 'Mark a task completed (or reopen a completed one) by id.',
    inputSchema: schema({ id: { type: 'string' } }, ['id']),
    async run(args) {
      const task = await tasks.toggleComplete(str(args, 'id') ?? '')
      return `"${task.title}" is now ${task.status}.`
    },
  },
  {
    name: 'add_quote',
    description: 'Save a quote worth keeping.',
    inputSchema: schema({ text: { type: 'string' }, author: { type: 'string' } }, ['text']),
    async run(args) {
      const quote = await quotes.captureQuote({ text: str(args, 'text') ?? '', author: str(args, 'author') })
      return `Saved quote ${quote.id}${quote.author ? ` — ${quote.author}` : ''}.`
    },
  },
  {
    name: 'log_habit',
    description: 'Mark a habit done (or not done) for a date, by habit name.',
    inputSchema: schema(
      {
        name: { type: 'string', description: 'Habit name, case-insensitive.' },
        date: { type: 'string', description: DATE_HINT },
        done: { type: 'boolean', description: 'Default true.' },
      },
      ['name'],
    ),
    async run(args) {
      const name = (str(args, 'name') ?? '').toLowerCase()
      const date = str(args, 'date') ?? todayKey()
      const roster = (await habits.listHabits(false)).filter((habit) => habit.active)
      const habit = roster.find((candidate) => candidate.name.toLowerCase() === name)
      if (!habit) {
        return `No habit named "${str(args, 'name')}". Active habits: ${roster.map((h) => h.name).join(', ') || '(none)'}`
      }
      const desired = args.done !== false
      const overview = await habits.getDayOverview(date)
      const current = overview.habits.find((row) => row.habit.id === habit.id)?.done ?? false
      if (current !== desired) await habits.toggleHabit(habit.id, date)
      return `"${habit.name}" is ${desired ? 'done' : 'not done'} for ${date}.`
    },
  },
  {
    name: 'log_day',
    description: "Write the Habits day log: a one-line note and/or the day's color (green = good day, red = rough day).",
    inputSchema: schema({
      note: { type: 'string' },
      color: { type: 'string', enum: ['green', 'red'] },
      date: { type: 'string', description: DATE_HINT },
    }),
    async run(args) {
      const date = str(args, 'date') ?? todayKey()
      const note = str(args, 'note')
      const color = str(args, 'color')
      if (!note && !color) return 'Nothing to log — pass a note and/or a color.'
      if (note) await habits.setNote(date, note)
      if (color === 'green' || color === 'red') await habits.setDayColor(date, color)
      return `Day log updated for ${date}.`
    },
  },
  {
    name: 'paint_hours',
    description:
      "Log where the hours went on the Schedule: paint clock hours [from..to] (0–23, inclusive) with a category. Existing paint on those hours is overwritten.",
    inputSchema: schema(
      {
        category: { type: 'string', description: 'Category name, case-insensitive.' },
        from: { type: 'number', description: 'First clock hour, 0–23.' },
        to: { type: 'number', description: 'Last clock hour, 0–23 (inclusive). Defaults to from.' },
        date: { type: 'string', description: DATE_HINT },
      },
      ['category', 'from'],
    ),
    async run(args) {
      const date = str(args, 'date') ?? todayKey()
      const wanted = (str(args, 'category') ?? '').toLowerCase()
      const categories = await schedule.listCategories()
      const category = categories.find((candidate) => candidate.name.toLowerCase() === wanted)
      if (!category) {
        return `No category named "${str(args, 'category')}". Categories: ${categories.map((c) => c.name).join(', ')}`
      }
      const from = num(args, 'from') ?? 0
      const to = num(args, 'to') ?? from
      const hours = []
      for (let hour = Math.min(from, to); hour <= Math.max(from, to); hour++) hours.push(hour)
      await schedule.paintSlots(date, hours, category.id)
      return `Painted ${hours.length}h of "${category.name}" on ${date} (hours ${Math.min(from, to)}–${Math.max(from, to)}).`
    },
  },
  {
    name: 'set_sleep',
    description: "Log last night's sleep on the Schedule ('HH:MM' clock times; the hours auto-paint).",
    inputSchema: schema(
      {
        start: { type: 'string', description: "Bedtime, e.g. '23:30'." },
        end: { type: 'string', description: "Wake time, e.g. '07:00'." },
        quality: { type: 'number', description: '1–5, optional.' },
        date: { type: 'string', description: DATE_HINT },
      },
      ['start', 'end'],
    ),
    async run(args) {
      const date = str(args, 'date') ?? todayKey()
      await schedule.setSleep(date, {
        sleepStart: str(args, 'start'),
        sleepEnd: str(args, 'end'),
        sleepQuality: num(args, 'quality'),
      })
      const minutes = sleepMinutes(str(args, 'start') ?? '', str(args, 'end') ?? '')
      return `Sleep logged for ${date}${minutes ? ` (${formatHours(minutes)})` : ''}.`
    },
  },
  {
    name: 'get_schedule_day',
    description: "One day's schedule: painted hours by category, coverage, sleep.",
    inputSchema: schema({ date: { type: 'string', description: DATE_HINT } }),
    async run(args) {
      const date = str(args, 'date') ?? todayKey()
      const [day, categories] = await Promise.all([schedule.getDay(date), schedule.listCategories(true)])
      const nameById = new Map(categories.map((category) => [category.id, category.name]))
      const runs: string[] = []
      for (let hour = 0; hour < 24; hour++) {
        const slot = day.slots[hour]
        if (slot === null) continue
        let end = hour
        while (end + 1 < 24 && day.slots[end + 1] === slot) end++
        runs.push(`${hour}:00–${end + 1}:00 ${nameById.get(slot) ?? '?'}`)
        hour = end
      }
      const logged = day.slots.filter((slot) => slot !== null).length
      const sleep =
        day.sleepStart && day.sleepEnd
          ? ` Sleep ${day.sleepStart}–${day.sleepEnd}${day.sleepQuality ? ` q${day.sleepQuality}/5` : ''}.`
          : ''
      return `${date}: ${logged}h logged.${sleep}\n${runs.join('\n') || '(nothing painted)'}`
    },
  },
  {
    name: 'add_event',
    description:
      'Put an event on the Calendar. All day unless start_time is given; end_date makes it run over several days ' +
      '(a trip, a course — the app shows how far through it is). repeat: daily, weekly (on repeat_days, several ' +
      'allowed), monthly (on the same day — a 31st falls on the last day of shorter months — or repeat_monthly: nth ' +
      "for 'the 2nd Tuesday', last for 'the last Friday', both from date) or yearly (birthdays, anniversaries); " +
      'repeat_every for every N of them, and repeat_until or repeat_count to end it. countdown: true counts the days ' +
      'down to it on the Countdowns tab and offers it to the Calendar card on the wallpaper.',
    inputSchema: schema(
      {
        title: { type: 'string' },
        date: { type: 'string', description: "The (first) day, local 'YYYY-MM-DD'; omit for today." },
        end_date: { type: 'string', description: "Last day of a multi-day event, 'YYYY-MM-DD'." },
        start_time: { type: 'string', description: "'HH:MM' (24-hour); omit for an all-day event." },
        end_time: { type: 'string', description: "'HH:MM', optional — on the last day for a multi-day event." },
        repeat: { type: 'string', enum: ['none', 'daily', 'weekly', 'monthly', 'yearly'] },
        repeat_every: { type: 'number', description: 'Every how many days, weeks, months or years (1–99). Default 1.' },
        repeat_days: {
          type: 'array',
          items: { type: 'string', enum: [...WEEKDAY_NAMES] },
          description:
            "Weekly: the weekdays, e.g. ['tue', 'thu'] — date's own weekday among them, as date is the first " +
            'occurrence. Default: the weekday of date. Every N weeks counts Monday-to-Sunday weeks.',
        },
        repeat_monthly: {
          type: 'string',
          enum: ['day', 'nth', 'last'],
          description: "Monthly: which day. Default day. 'last' needs date to be the last of its weekday that month.",
        },
        repeat_until: { type: 'string', description: "The last day an occurrence may start, 'YYYY-MM-DD'." },
        repeat_count: { type: 'number', description: 'How many times in all (1–999). Not with repeat_until.' },
        countdown: { type: 'boolean', description: 'Count down to it. Default false.' },
        notes: { type: 'string' },
      },
      ['title'],
    ),
    async run(args) {
      const startTime = str(args, 'start_time')
      const names: readonly string[] = WEEKDAY_NAMES
      const days = Array.isArray(args.repeat_days)
        ? (args.repeat_days as unknown[]).map((day) => names.indexOf(String(day).slice(0, 3).toLowerCase()))
        : undefined
      if (days?.some((day) => day < 0)) throw new Error("repeat_days takes weekday names: 'mon' … 'sun'")
      const event = await calendar.createEvent({
        title: str(args, 'title') ?? '',
        date: str(args, 'date') ?? todayKey(),
        endDate: str(args, 'end_date'),
        allDay: !startTime,
        startTime,
        endTime: str(args, 'end_time'),
        repeat: (str(args, 'repeat') ?? 'none') as EventRepeat,
        repeatEvery: num(args, 'repeat_every'),
        repeatDays: days,
        repeatMonthly: str(args, 'repeat_monthly') as MonthlyRule | undefined,
        repeatUntil: str(args, 'repeat_until'),
        repeatCount: num(args, 'repeat_count'),
        countdown: args.countdown === true,
        notes: str(args, 'notes'),
      })
      const span = event.endDate ? `${event.date}..${event.endDate}` : event.date
      const at = event.startTime ? ` at ${event.startTime}` : ''
      const rule = repeatLabel(event, { weekStartsOn: await calendar.weekStartsOn() })
      const repeat = rule ? `, ${rule.charAt(0).toLowerCase()}${rule.slice(1)}` : ''
      const counted = event.countdown ? ', counted down to' : ''
      return `Added event ${event.id}: "${event.title}" on ${span}${at}${repeat}${counted}.`
    },
  },
  {
    name: 'upcoming_events',
    description:
      "The Calendar's agenda: every event occurrence from today for the next N days (repeats expanded), then each " +
      'countdown with its days left.',
    inputSchema: schema({ days: { type: 'number', description: 'How many days ahead, today included (default 14).' } }),
    async run(args) {
      const today = todayKey()
      const days = Math.min(Math.max(Math.round(num(args, 'days') ?? 14), 1), 366)
      const [occurrences, { countdowns }, weekStartsOn] = await Promise.all([
        calendar.occurrences(today, addDays(today, days - 1)),
        calendar.getCountdowns(today),
        calendar.weekStartsOn(),
      ])
      const agenda =
        occurrences.map((occurrence) => occurrenceLine(occurrence, weekStartsOn)).join('\n') ||
        `(nothing in the next ${days} days)`
      const counted = countdowns.map((c) => `${c.event.title}: ${countdownLabel(c)} (${c.date})`).join('\n')
      return `Agenda from ${today}, ${days} days:\n${agenda}${counted ? `\nCountdowns:\n${counted}` : ''}`
    },
  },
  {
    name: 'today_overview',
    description:
      "Digest of today across modules: Today's tasks, habits, schedule coverage, today's events and the countdown on " +
      "the Calendar card. The agent's morning read.",
    inputSchema: schema({}),
    async run() {
      const today = todayKey()
      const [todayTasks, dayOverview, scheduleDay, goalRows, todayEvents, card] = await Promise.all([
        tasks.listTasks({ view: 'today' }),
        habits.getDayOverview(today),
        schedule.getDay(today),
        goals.goalSummaries('active'),
        calendar.occurrences(today, today),
        calendar.getCardOverview(today),
      ])
      const eventLine = todayEvents
        .map((o) => `${o.event.title}${o.event.allDay || !o.event.startTime ? '' : ` ${o.event.startTime}`}`)
        .join('; ')
      const { featured } = card
      const countdown = featured ? ` · counting down: ${featured.event.title}, ${countdownLabel(featured)}` : ''
      const habitLine =
        dayOverview.totalCount === 0
          ? 'no habits tracked'
          : `${dayOverview.doneCount}/${dayOverview.totalCount} habits done (open: ${
              dayOverview.habits
                .filter((row) => !row.done)
                .map((row) => row.habit.name)
                .join(', ') || 'none'
            })`
      const logged = scheduleDay.slots.filter((slot) => slot !== null).length
      return [
        `Today ${today}:`,
        `Tasks today (${todayTasks.length}): ${
          todayTasks.map((task) => `${task.title}${isOverdue(task, today) ? ' (overdue)' : ''}`).join('; ') || 'nothing'
        }`,
        `Habits: ${habitLine}`,
        `Schedule: ${logged}h painted${scheduleDay.sleepStart ? `, sleep logged` : ''}`,
        `Calendar today: ${eventLine || 'nothing'}${countdown}`,
        `Active goals: ${goalRows.map((row) => `${row.goal.title} (${row.percent}%)`).join('; ') || 'none'}`,
      ].join('\n')
    },
  },
  {
    name: 'list_goals',
    description: 'Active goals with their progress (percent of their steps and sub-steps) and the next step.',
    inputSchema: schema({}),
    async run() {
      const rows = await goals.goalSummaries('active')
      if (rows.length === 0) return 'No active goals.'
      return rows
        .map(
          (row) =>
            `${row.goal.id} | ${row.goal.title} | ${row.percent}% of ${row.stepCount} steps${row.nextMilestone ? ` | next: ${row.nextMilestone.title}` : ''}`,
        )
        .join('\n')
    },
  },
  {
    name: 'search',
    description: 'Search ideas, tasks, quotes and calendar events at once.',
    inputSchema: schema({ text: { type: 'string' } }, ['text']),
    async run(args) {
      const text = str(args, 'text') ?? ''
      const [ideaHits, taskHits, doneHits, quoteHits, eventHits] = await Promise.all([
        ideas.listIdeas({ view: 'all', search: text, sort: 'newest' }),
        tasks.listTasks({ view: 'all', search: text }),
        tasks.listTasks({ view: 'completed', search: text }),
        quotes.listQuotes({ view: 'library', search: text }),
        calendar.searchEvents(text),
      ])
      const lines = [
        ...ideaHits.slice(0, 8).map((idea) => `idea ${idea.id} | ${idea.title}`),
        ...[...taskHits, ...doneHits].slice(0, 8).map((task) => `task ${task.id} | ${task.title} | ${listName(task)}`),
        ...quoteHits.slice(0, 8).map((quote) => `quote ${quote.id} | ${quote.text.slice(0, 70)}`),
        ...eventHits.slice(0, 8).map((event) => `event ${event.id} | ${event.title} | ${event.date}`),
      ]
      return lines.join('\n') || 'No matches.'
    },
  },
]

// ---- MCP over stdio (newline-delimited JSON-RPC 2.0) -----------------------

interface RpcMessage {
  jsonrpc: '2.0'
  id?: number | string | null
  method?: string
  params?: Record<string, unknown>
}

function send(message: Record<string, unknown>) {
  process.stdout.write(`${JSON.stringify(message)}\n`)
}

const reply = (id: RpcMessage['id'], result: Record<string, unknown>) => send({ jsonrpc: '2.0', id, result })
const fail = (id: RpcMessage['id'], code: number, message: string) =>
  send({ jsonrpc: '2.0', id, error: { code, message } })

async function handle(message: RpcMessage) {
  const { id, method, params } = message
  if (!method) return
  if (method === 'initialize') {
    reply(id, {
      protocolVersion: (params?.protocolVersion as string) ?? '2025-06-18',
      capabilities: { tools: {} },
      serverInfo: { name: 'myroom', version: '1.0.0' },
    })
    return
  }
  if (method.startsWith('notifications/')) return
  if (method === 'ping') return reply(id, {})
  if (method === 'tools/list') {
    return reply(id, {
      tools: tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })),
    })
  }
  if (method === 'tools/call') {
    const name = params?.name as string
    const tool = tools.find((candidate) => candidate.name === name)
    if (!tool) return fail(id, -32602, `unknown tool: ${name}`)
    try {
      const text = await tool.run((params?.arguments as Args) ?? {})
      return reply(id, { content: [{ type: 'text', text }] })
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error)
      const hint = detail.includes('fetch failed')
        ? ` — is the MyRoom companion running at ${COMPANION_URL}? Start the desktop app or 'npm run companion'.`
        : ''
      return reply(id, { content: [{ type: 'text', text: `Error: ${detail}${hint}` }], isError: true })
    }
  }
  if (id !== undefined) fail(id, -32601, `method not found: ${method}`)
}

const lines = createInterface({ input: process.stdin, crlfDelay: Infinity })
let chain = Promise.resolve()
lines.on('line', (line) => {
  if (!line.trim()) return
  let message: RpcMessage
  try {
    message = JSON.parse(line) as RpcMessage
  } catch {
    return
  }
  // One at a time, in order — tool calls may depend on earlier writes.
  chain = chain.then(() => handle(message)).catch((error) => console.error('mcp handler error', error))
})
lines.on('close', () => process.exit(0))

console.error(`myroom mcp: serving ${tools.length} tools over ${COMPANION_URL} (stdio)`)
