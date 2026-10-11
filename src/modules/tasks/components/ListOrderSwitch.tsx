import { Select } from '@/design/components'
import type { ListOrder } from '../settings'

/** Above Today and Later: the list's own order (named by `natural`) or "My order", which brings the grips. */
export function ListOrderSwitch({ value, onChange, natural, list }: {
  value: ListOrder
  onChange: (order: ListOrder) => void
  /** The list's own order in a few words: "Overdue first". */
  natural: string
  /** For the label: "Order of Today". */
  list: string
}) {
  return (
    <Select
      aria-label={`Order of ${list}`}
      value={value}
      onChange={(event) => onChange(event.target.value as ListOrder)}
    >
      <option value="natural">{natural}</option>
      <option value="manual">My order</option>
    </Select>
  )
}
