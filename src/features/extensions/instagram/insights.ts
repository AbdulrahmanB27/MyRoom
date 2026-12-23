import { isDateKey } from '@/core/utils/dates'

export const breakdown = ['likes', 'comments', 'shares', 'saves'] as const
export const measures = ['reach', 'views', 'impressions', ...breakdown] as const
export type Measure = typeof measures[number]
export type Counts = Partial<Record<Measure, number>>
export interface Post {
  day: string
  title: string
  counts: Counts
}

export const labels: Record<Measure, string> = {
  reach: 'Reach', views: 'Views', impressions: 'Impressions', likes: 'Likes',
  comments: 'Comments', shares: 'Shares', saves: 'Saves',
}

export const template = [
  'Post ID,Description,Publish time,Reach,Views,Impressions,Likes,Comments,Shares,Saves',
  '1001,"Studio tour, part one",2026-04-01,800,1240,1180,70,9,6,11',
  '1002,Weekend photos,2026-04-03,520,710,680,41,4,3,5',
].join('\r\n') + '\r\n'

const aliases = {
  day: ['publish time', 'publish date', 'published at', 'published date', 'date published', 'date posted', 'created time', 'timestamp', 'date', 'day'],
  id: ['post id', 'media id', 'instagram post id', 'id'],
  title: ['description', 'caption', 'post caption', 'title', 'post title', 'post'],
  reach: ['reach', 'accounts reached', 'post reach', 'total reach'],
  views: ['views', 'video views', 'plays', 'reel plays', 'total views', 'view count'],
  impressions: ['impressions', 'total impressions', 'post impressions'],
  likes: ['likes', 'like count', 'likes count', 'post likes'],
  comments: ['comments', 'comment count', 'comments count', 'post comments'],
  saves: ['saves', 'saved', 'save count', 'post saves'],
  shares: ['shares', 'share count', 'post shares'],
}

const maxRows = 20_000
const maxBytes = 8 * 1024 * 1024
const maxTitle = 120
const maxCount = 100_000_000_000

// Parse fields as text. In particular, a caption is never evaluated, rendered as
// HTML, turned into a link, or written into a spreadsheet download.
function rows(text: string, delimiter: string) {
  const result: string[][] = []
  let current: string[] = []
  let value = ''
  let quoted = false
  let closed = false
  for (let i = 0; i <= text.length; i++) {
    const char = text[i]
    if (quoted) {
      if (char === undefined) throw new Error('An opening quote is missing its closing quote.')
      if (char !== '"') value += char
      else if (text[i + 1] === '"') { value += '"'; i++ }
      else { quoted = false; closed = true }
    } else if (char === delimiter || char === '\n' || char === undefined) {
      current.push(value.trim())
      if (current.length > 256) throw new Error('Choose a CSV with at most 256 columns.')
      value = ''
      closed = false
      if (char !== delimiter) {
        if (current.some(Boolean)) result.push(current)
        if (result.length > maxRows + 1) throw new Error('Choose a report with at most 20,000 data rows.')
        current = []
      }
    } else if (closed) {
      if (char.trim()) throw new Error('Unexpected text after a closing quote. Check the CSV format.')
    } else if (char === '"') {
      if (value.trim()) throw new Error('Enclose captions containing quotation marks in quotes. Double any quotes inside the caption.')
      quoted = true
      value = ''
    } else value += char
  }
  return result
}

function columns(header: string[]) {
  const names = header.map((name) => name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim())
  function index(key: keyof typeof aliases) {
    for (const alias of aliases[key]) {
      const match = names.indexOf(alias)
      if (match !== -1) return match
    }
    return -1
  }
  const day = index('day')
  const metrics = measures.map((key) => ({ key, at: index(key) })).filter((entry) => entry.at >= 0)
  if (day < 0 || !metrics.length) return
  return { day, id: index('id'), title: index('title'), metrics }
}

function readHeader(text: string) {
  let start = 0
  // Allow leading report titles, empty lines or Excel's sep= declaration.
  for (let line = 0; line < 12; line++) {
    const end = text.indexOf('\n', start)
    const first = text.slice(start, end < 0 ? text.length : end)
    if (first.length > 32_768) break
    for (const separator of [',', ';', '\t']) {
      if (!first.includes(separator)) continue
      let header: string[]
      try { header = rows(first, separator)[0] } catch { continue }
      if (!header) continue
      const fields = columns(header)
      if (fields) return { fields, width: header.length, start, separator, line }
    }
    if (end < 0) break
    start = end + 1
  }
  throw new Error('Include Publish time or Date and at least one supported metric. Download the example for the column names.')
}

function dayOf(value: string, dayFirst: boolean) {
  // Preserve the calendar date printed by the export even if a timestamp includes an offset.
  const date = value.split(/[T ](?=\d{1,2}:\d{2})/, 1)[0]
  const full = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(date)
  const short = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(date)
  if (!full && !short) return
  const year = full ? full[1] : short![3]
  const month = full ? full[2] : short![dayFirst ? 2 : 1]
  const day = full ? full[3] : short![dayFirst ? 1 : 2]
  const key = [year, month.padStart(2, '0'), day.padStart(2, '0')].join('-')
  return isDateKey(key) ? key : undefined
}

function validCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= maxCount
}

function count(value: string) {
  if (!/^(?:\d+|\d{1,3}(?:[,\s]\d{3})+)(?:\.0+)?$/.test(value)) return
  const number = Number(value.replace(/[,\s]/g, ''))
  return validCount(number) ? number : undefined
}

export function parseInsights(input: string, dayFirst = false): Post[] {
  if (input.length > maxBytes || input.includes('\0')) throw new Error('Choose a text CSV of up to 8 MB.')
  const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const { fields, start, line, separator, width } = readHeader(text)
  const records = rows(text.slice(start), separator).slice(1)
  if (!records.length) throw new Error('The CSV has headings but no data rows.')
  const ids = new Set<string>()
  return records.map((record, index) => {
    const position = 'Row ' + (line + index + 2)
    if (record.length !== width) throw new Error(position + ' has a different number of columns from the header.')
    const day = dayOf(record[fields.day], dayFirst)
    if (!day) throw new Error(position + ' needs a valid date. Check the date order or use YYYY-MM-DD.')
    const id = record[fields.id]
    if (id && ids.has(id)) throw new Error(position + ' repeats a post ID. Use one row per post to avoid double counting.')
    if (id) ids.add(id)
    const title = (record[fields.title] || (id && 'Post ' + id) || 'Row ' + (index + 1))
      .replace(/\s+/g, ' ').slice(0, maxTitle)
    const counts: Counts = {}
    for (const { key, at } of fields.metrics) {
      const value = record[at]
      if (!value || /^(?:--?|—|–|n\/?a|null)$/i.test(value)) continue
      const number = count(value)
      if (number === undefined) throw new Error(position + ' needs a whole, nonnegative number for ' + labels[key] + '.')
      counts[key] = number
    }
    if (!Object.keys(counts).length) throw new Error(position + ' needs at least one metric.')
    return { day, title, counts }
  })
}

export async function readInsights(file: File, dayFirst = false) {
  if (!/\.csv$/i.test(file.name) || file.size > maxBytes) throw new Error('Choose a .csv file of up to 8 MB.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  const encoding = bytes[0] === 255 && bytes[1] === 254 ? 'utf-16le'
    : bytes[0] === 254 && bytes[1] === 255 ? 'utf-16be' : 'utf-8'
  let text: string
  try {
    text = new TextDecoder(encoding, { fatal: true }).decode(bytes)
  } catch {
    throw new Error('Save the file as a UTF-8 CSV and try again.')
  }
  return parseInsights(text, dayFirst)
}

/** Backup contents are untrusted. Reject partial or malformed reports as a unit. */
export function validReport(posts: unknown): posts is Post[] {
  return Array.isArray(posts) && posts.length > 0 && posts.length <= maxRows && posts.every((p) =>
    p && isDateKey(p.day) && typeof p.title === 'string' && p.title.length <= maxTitle &&
    p.counts && typeof p.counts === 'object' && !Array.isArray(p.counts) &&
    Object.keys(p.counts).length && Object.entries(p.counts).every(([key, value]) =>
      measures.includes(key as Measure) && validCount(value)))
}

/** Interactions by reach for one row, or undefined unless it has reach and all four action counts. */
export function rateOf({ counts }: Post) {
  if (!counts.reach || !breakdown.every((key) => counts[key] !== undefined)) return
  return breakdown.reduce((total, key) => total + counts[key]!, 0) / counts.reach
}

export function summarize(posts: Post[], from = '', to = '') {
  const selected = posts.filter(({ day }) => (!from || day >= from) && (!to || day <= to))
    .sort((a, b) => a.day.localeCompare(b.day))
  const totals: Counts = {}
  const available: Counts = {}
  let interactions = 0
  let withInteractions = 0
  let ratedRows = 0
  let ratedReach = 0
  let ratedInteractions = 0
  for (const { counts } of selected) {
    for (const key of measures) {
      if (counts[key] === undefined) continue
      totals[key] = (totals[key] ?? 0) + counts[key]
      available[key] = (available[key] ?? 0) + 1
    }
    const sum = breakdown.reduce((total, key) => total + (counts[key] ?? 0), 0)
    if (breakdown.some((key) => counts[key] !== undefined)) withInteractions++
    interactions += sum
    if (counts.reach && breakdown.every((key) => counts[key] !== undefined)) {
      ratedRows++
      ratedReach += counts.reach
      ratedInteractions += sum
    }
  }
  return {
    selected, totals, available, interactions: withInteractions ? interactions : undefined,
    ratedRows, engagementRate: ratedReach ? ratedInteractions / ratedReach : undefined,
  }
}
