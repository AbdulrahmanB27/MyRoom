import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { formatShortDate } from '@/core/utils/dates'
import { History } from './statsUi'
import { uploadLikeRate } from './youtubeStats'

// The history chart is pure. Do not initialize a desktop host to render it in Node.
vi.mock('@/core/runtime/RuntimeProvider', () => ({ useStorage: vi.fn() }))
vi.mock('@/core/desktop/firstPaint', () => ({}))

it('keeps hidden likes and zero-view uploads out of the denominator, counting visible zero likes', () => {
  const hidden = { likes: null, views: 900 }
  expect(uploadLikeRate([hidden, { likes: 10, views: 100 }, { likes: 0, views: 100 }, { likes: 4, views: 0 }]))
    .toEqual({ rate: 5, included: 2, views: 200 })
  expect(uploadLikeRate([hidden, { likes: 0, views: 0 }])).toEqual({ rate: null, included: 0, views: 0 })
  expect(uploadLikeRate([{ likes: 0, views: 30 }]).rate).toBe(0)
})

it('charts signed changes between actual dated observations with no invented samples', () => {
  const samples = [
    { day: '2026-05-01', values: { visits: 100 } },
    { day: '2026-05-02', values: { visits: 80 } },
    { day: '2026-05-03', values: { visits: 60 } },
    { day: '2026-05-07', values: { visits: 100 } },
  ]
  const html = renderToStaticMarkup(<History item={{ key: 'a', name: 'A', samples }} figures={[{ key: 'visits', label: 'Visits' }]} accent="blue" />)
  expect(html.match(/role="listitem"/g)).toHaveLength(3)
  expect(html).toContain('−20')
  expect(html).toContain(formatShortDate('2026-05-03') + ' to ' + formatShortDate('2026-05-07') + ': +40')
  expect(html).toContain('No reading on 3 days')
  expect(html).toContain('Total ±0')
})

it('shows concurrent players as individual readings without adding them together', () => {
  const samples = [{ day: '2026-05-01', values: { playing: 22 } }, { day: '2026-05-03', values: { playing: 9 } }]
  const html = renderToStaticMarkup(<History item={{ key: 'a', name: 'A', samples }} figures={[{ key: 'playing', label: 'Playing' }]} accent="blue" />)
  expect(html).toContain('Concurrent players at each reading')
  expect(html).toContain('No reading on 1 day')
  expect(html).not.toContain('Total 31')
})
