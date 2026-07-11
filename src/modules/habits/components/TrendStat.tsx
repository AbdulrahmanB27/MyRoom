import { Card } from '@/design/components'

export function TrendStat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card className="p-4">
      <span className="block text-xs font-medium text-ink-soft">{label}</span>
      <span className="mt-1 block text-2xl font-semibold tabular-nums">{value}</span>
      {hint && <span className="mt-0.5 block text-xs text-ink-soft/80">{hint}</span>}
    </Card>
  )
}
