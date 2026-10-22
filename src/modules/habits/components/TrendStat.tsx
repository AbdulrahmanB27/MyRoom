/** One number of the Trends summary: a flat tile (shadows are for widgets and dialogs), label above, hint below. */
export function TrendStat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-panel border border-line bg-surface px-4 py-3">
      <span className="block text-xs font-medium text-ink-soft">{label}</span>
      <span className="mt-1 block text-2xl font-semibold tabular-nums">{value}</span>
      {hint && <span className="mt-0.5 block text-xs text-ink-faint">{hint}</span>}
    </div>
  )
}
