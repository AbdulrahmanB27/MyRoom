import { formatNumber } from '@/design/charts'

export const signed = (value: number) => (value > 0 ? '+' : value < 0 ? '−' : '±') + formatNumber(Math.abs(value))
export const percent = (value: number, digits = 1) => value.toLocaleString(undefined, { style: 'percent', maximumFractionDigits: digits })

export function duration(minutes: number) {
  const whole = Math.round(minutes)
  if (whole < 60) return whole + 'm'
  return Math.floor(whole / 60).toLocaleString() + 'h' + (whole % 60 && whole < 1200 ? ' ' + (whole % 60) + 'm' : '')
}
