import { expect, it } from 'vitest'
import { toCsv } from './csv'

it('quotes what needs it and keeps formulas as text', () => {
  expect(toCsv([['Name', 'n'], ['a "b", c', -2], ['=1+1', true], [' @x', undefined], ['two\nlines', 0]]))
    .toBe('Name,n\r\n"a ""b"", c",-2\r\n\'=1+1,true\r\n\' @x,\r\n"two\nlines",0\r\n')
})
