import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { BarChart } from './BarChart'
import { RankList } from './report'

it('draws losses below zero even when every value is negative', () => {
  const data = [-12, -8].map(value => ({ key: String(value), label: 'Day', value }))
  const html = renderToStaticMarkup(<BarChart label="Balance" data={data} accent="blue" format={String} />)
  expect(html.match(/var\(--color-danger\)/g)).toHaveLength(2)
  expect(html).toContain('Total -20. Low -12. High -8.')
  expect(html).not.toContain('Nothing yet')
})

it('ranks negative list entries to the left of a shared zero axis', () => {
  const rows = [-10, 30].map(value => ({ key: String(value), name: 'Item', value }))
  const html = renderToStaticMarkup(<RankList label="Entries" accent="blue" rows={rows} />)
  expect(html).toContain('left:0%;width:25%')
  expect(html).toContain('left:25%;width:75%')
  expect(html).not.toContain('width:-')
})
