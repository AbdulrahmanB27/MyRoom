import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { parseInsights, readInsights, summarize, template, validReport } from './insights'
import { collection, readReport, saveReport } from './storage'

describe('offline Instagram CSV import', () => {
  it('parses a Meta-style per-post export, keeps publish dates and leaves account metadata out', () => {
    const rows = parseInsights([
      '\uFEFFPost ID,Account ID,Description,Publish time,Date,Reach,Likes,Comments,Shares,Saves,Views,Permalink',
      '17891000000000001,private-user,"A ""quoted"", caption\r\non two lines",04/27/2026 12:34,Lifetime,"1,250",0,5,2,3,"2,041",https://example.org',
      '17891000000000002,private-user,,2026-04-28T23:30:00-08:00,Lifetime,0,,--,N/A,—,7,https://example.org',
    ].join('\r\n'))
    expect(rows).toEqual([
      { day: '2026-04-27', title: 'A "quoted", caption on two lines', counts: { reach: 1250, likes: 0, comments: 5, shares: 2, saves: 3, views: 2041 } },
      { day: '2026-04-28', title: 'Post 17891000000000002', counts: { reach: 0, views: 7 } },
    ])
  })

  it('recognizes aliases, a report title, semicolon-separated columns, and explicit day-first dates', () => {
    const content = 'sep=;\nInstagram content\nDate;Accounts reached;Like count;Saved;Video views\n02/03/2026;2 345;17;4;2400.0'
    expect(parseInsights(content)[0].day).toBe('2026-02-03')
    expect(parseInsights(content, true)[0]).toMatchObject({
      day: '2026-03-02', counts: { reach: 2345, likes: 17, saves: 4, views: 2400 },
    })
  })

  it('reads tab-separated UTF-16 exports and rejects invalid files without an upload', async () => {
    const raw = '\uFEFFDate\tViews\n2026-02-28\t25'
    const file = new File([new Uint16Array([...raw].map((char) => char.charCodeAt(0)))], 'report.CSV')
    expect((await readInsights(file))[0].counts.views).toBe(25)
    await expect(readInsights(new File([template], 'not-a-csv.html'))).rejects.toThrow('.csv')
    await expect(readInsights(new File([new Uint8Array([255, 255, 255])], 'invalid.csv'))).rejects.toThrow('UTF-8')
  })

  it('keeps text and formulas inert, rejects formulas in metric fields and never puts captions in the sample download', () => {
    const title = '=1+1 <img src=x onerror=alert(1)>'
    const [post] = parseInsights('Date,Caption,Likes\n2026-01-01,' + title + ',3')
    expect(post.title).toBe(title)
    expect(template).not.toContain(title)
    expect(() => parseInsights('Date,Likes\n2026-01-01,=3+4')).toThrow('Likes')
  })

  it.each([
    ['Title,Views\nPost,1', 'Publish time'],
    ['Date,Caption\n2026-02-01,Hello', 'supported metric'],
    ['Date,Views', 'no data'],
    ['Date,Views\n2026-02-30,3', 'valid date'],
    ['Date,Views\n2026-02-20,bad', 'Views'],
    ['Date,Views\n2026-02-20,-3', 'Views'],
    ['Date,Views\n2026-02-20,1.1', 'Views'],
    ['Date,Views\n2026-02-20,999999999999999999', 'Views'],
    ['Date,Views\n2026-02-20,', 'at least one metric'],
    ['Date,Views\n2026-02-20,3,000', 'number of columns'],
    ['Date,Views\n2026-02-20,"3', 'closing quote'],
    ['Date,Views,Post ID\n2026-02-20,3,123\n2026-02-21,5,123', 'repeats a post ID'],
  ])('refuses invalid reports atomically (%#)', (input, problem) => {
    expect(() => parseInsights(input)).toThrow(problem)
  })
})

describe('Instagram local report', () => {
  it('uses inclusive date filters, sums reach by row and weights engagement by reach', () => {
    const posts = parseInsights(template)
    const all = summarize(posts)
    expect(all.totals).toEqual({ reach: 1320, views: 1950, impressions: 1860, likes: 111, comments: 13, shares: 9, saves: 16 })
    expect(all.interactions).toBe(149)
    expect(all.engagementRate).toBeCloseTo(149 / 1320)
    expect(summarize(posts, '2026-04-03', '2026-04-03').totals.views).toBe(710)
    expect(summarize(posts, '2026-04-04').selected).toHaveLength(0)
  })

  it('distinguishes missing metrics from zero and excludes incomplete or zero-reach rows from engagement rates', () => {
    const report = summarize(parseInsights([
      'Date,Reach,Likes,Comments,Shares,Saves',
      '2026-04-01,0,50,0,0,0',
      '2026-04-02,200,20,,,',
      '2026-04-03,100,4,0,1,0',
    ].join('\n')))
    expect(report.available.saves).toBe(2)
    expect(report.totals.saves).toBe(0)
    expect(report.totals.views).toBeUndefined()
    expect(report.interactions).toBe(75)
    expect(report.ratedRows).toBe(1)
    expect(report.engagementRate).toBeCloseTo(0.05)
    expect(summarize(parseInsights('Date,Views\n2026-04-10,0')).interactions).toBeUndefined()
  })

  it('persists only an explicit save, replaces one snapshot and refuses stale updates', async () => {
    const storage = createMemoryStorage()
    const posts = parseInsights(template)
    expect((await readReport(storage)).posts).toBeUndefined()
    await saveReport(storage, undefined, posts)
    const first = await readReport(storage)
    expect(first.posts).toEqual(posts)
    await expect(saveReport(storage, undefined, posts.slice(1))).rejects.toThrow('changed')
    await saveReport(storage, first.version, posts.slice(1))
    const next = await readReport(storage)
    expect(next.posts).toHaveLength(1)
    expect((await storage.exportData()).collections[collection]).toHaveLength(1)
    await saveReport(storage, next.version)
    expect((await readReport(storage)).posts).toBeUndefined()
  })

  it('leaves existing data untouched when a replacement is invalid and rejects malformed backups', async () => {
    const storage = createMemoryStorage()
    const posts = parseInsights(template)
    await saveReport(storage, undefined, posts)
    const saved = await readReport(storage)
    expect(validReport([{ ...posts[0], counts: { likes: '99' } }])).toBe(false)
    expect(validReport([{ ...posts[0], counts: { bogus: 99 } }])).toBe(false)
    await expect(saveReport(storage, saved.version, [])).rejects.toThrow('Invalid report')
    expect((await readReport(storage)).posts).toEqual(posts)
  })
})
