/**
 * The shared charts (docs/DESIGN_SYSTEM.md → "Charts"): small, dependency-
 * free, drawn from the tokens so they read in light and dark, each with a
 * text alternative, none animated. A module's dashboard insight is built
 * from these.
 */
export { BarChart, type BarChartProps, type BarDatum } from './BarChart'
export { Sparkline, type SparklineProps } from './Sparkline'
export { Heatmap, type HeatmapProps } from './Heatmap'
export { RingStat, type RingStatProps } from './RingStat'
export { StatTile, type StatTileProps, type StatDelta } from './StatTile'
export { SegmentedBar, type SegmentedBarProps, type Segment } from './SegmentedBar'
export { formatNumber, SERIES, OTHER } from './shared'
export { bucketDays, bucketUnit, byWeekday, localDay, type BucketUnit } from './periods'
export { RangePicker, RankList, Section, Stats, type Ranked } from './report'
