/** Minutes between two 'HH:MM' clock times, crossing midnight if needed. */
export function sleepMinutes(start: string, end: string): number | undefined {
  const parse = (value: string): number | undefined => {
    const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim())
    if (!match) return undefined
    const hours = Number(match[1])
    const minutes = Number(match[2])
    if (hours > 23 || minutes > 59) return undefined
    return hours * 60 + minutes
  }
  const startMin = parse(start)
  const endMin = parse(end)
  if (startMin === undefined || endMin === undefined) return undefined
  return (endMin - startMin + 24 * 60) % (24 * 60)
}

export function formatHours(minutes: number): string {
  const hours = minutes / 60
  return `${hours.toFixed(hours % 1 === 0 ? 0 : 1)}h`
}
