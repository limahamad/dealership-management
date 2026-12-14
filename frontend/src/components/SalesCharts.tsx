import type { SalesReportRow, SalesTotals, SalesTrend } from '../api/types'
import { money } from '../lib/format'
import { Container, Header, SegmentedControl } from './ui'

const LABELS: Record<keyof SalesTotals, string> = { Profit: 'Profit', Revenue: 'Revenue', CarsSold: 'Cars sold' }
const METRICS = (Object.keys(LABELS) as (keyof SalesTotals)[]).map((value) => ({ value, label: LABELS[value] }))
const compactMoney = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2 })

type TrendProps = { trend: SalesTrend; metric: keyof SalesTotals; onMetricChange: (metric: keyof SalesTotals) => void }

function chartScale(values: number[], minimumStep: number) {
  const low = Math.min(0, ...values)
  const high = Math.max(0, ...values)
  const roughStep = (high - low) / 4 || minimumStep
  const magnitude = 10 ** Math.floor(Math.log10(roughStep))
  const multiplier = [1, 2, 5, 10].find((candidate) => candidate * magnitude >= roughStep) ?? 10
  const step = Math.max(minimumStep, multiplier * magnitude)
  const min = Math.floor(low / step)
  const max = Math.max(Math.ceil(high / step), min + 1)
  return { low: min * step, high: max * step, ticks: Array.from({ length: max - min + 1 }, (_, i) => (min + i) * step) }
}

function OverTime({ trend, metric, onMetricChange }: TrendProps) {
  const { points } = trend
  const values = points.map((point) => point[metric])
  const scale = chartScale(values, metric === 'CarsSold' ? 1 : 0.01)
  const plot = { left: 71, top: 12, width: 569, height: 153 }
  const y = (value: number) => plot.top + (scale.high - value) * plot.height / (scale.high - scale.low)
  const baseline = y(0)
  const step = plot.width / points.length
  const barWidth = Math.min(36, step * 0.62)
  const format = (value: number) => metric === 'CarsSold' ? value.toLocaleString('en-US') : money(value)
  const labelStep = Math.max(1, Math.ceil(points.length / 5))

  return (
    <Container className="min-w-0" header={<Header description={`${trend.interval} totals for the selected dates.`}>Sales over time</Header>}>
      <div className="mb-3" role="group" aria-label="Sales trend measure">
        <SegmentedControl value={metric} onChange={onMetricChange} options={METRICS} />
      </div>
      <div className="overflow-x-auto">
        <svg viewBox="0 0 656 200" className="block w-full min-w-[440px]" role="img" aria-label={`${LABELS[metric]} over time`}>
          <desc>Bars show the total for each period. Losses extend below zero. Exact values are listed below the chart.</desc>
          {scale.ticks.map((value) => (
            <g key={value}>
              <line x1={plot.left} x2={plot.left + plot.width} y1={y(value)} y2={y(value)}
                className={value === 0 ? 'stroke-field' : 'stroke-rule'} strokeWidth={value === 0 ? 1.5 : 1} />
              <text x={plot.left - 10} y={y(value)} textAnchor="end" dominantBaseline="middle" className="fill-muted text-[12px]">
                {metric === 'CarsSold' ? value.toLocaleString('en-US') : compactMoney.format(value)}
              </text>
            </g>
          ))}
          {points.map((point, index) => {
            const value = point[metric]
            const x = plot.left + (index + 0.5) * step
            return (
              <g key={point.Label}>
                <title>{`${point.Label}: ${format(value)}`}</title>
                <rect x={x - step / 2} y={plot.top} width={step} height={plot.height + 23} fill="transparent" />
                {value !== 0 && <rect x={x - barWidth / 2} y={Math.min(y(value), baseline)} width={barWidth}
                  height={Math.abs(y(value) - baseline)} rx={Math.min(2, barWidth / 4)} className={value < 0 ? 'fill-accent' : 'fill-brand'} />}
                {index % labelStep === 0 && <text x={x} y={plot.top + plot.height + 23} className="fill-muted text-[12px]"
                  textAnchor={x < plot.left + 34 ? 'start' : x > plot.left + plot.width - 34 ? 'end' : 'middle'}>{point.Label}</text>}
              </g>
            )
          })}
        </svg>
      </div>
      <details className="mt-2 text-sm">
        <summary className="link cursor-pointer">View chart values</summary>
        <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
          {points.map((point) => <div className="contents" key={point.Label}><dt>{point.Label}</dt><dd className="num text-right">{format(point[metric])}</dd></div>)}
        </dl>
      </details>
    </Container>
  )
}

function ProfitByType({ rows }: { rows: SalesReportRow[] }) {
  const ranked = [...rows].sort((a, b) => Math.abs(b.Profit) - Math.abs(a.Profit)).slice(0, 6)
  const low = Math.min(0, ...ranked.map((row) => row.Profit))
  const high = Math.max(0, ...ranked.map((row) => row.Profit))
  const position = (value: number) => (value - low) * 100 / (high - low || 1)
  const zero = position(0)

  return (
    <Container className="min-w-0" header={<Header description={rows.length > 6 ? 'The six car types with the largest gains or losses.' : undefined}>Profit by car type</Header>}>
      <ol className="list-none space-y-4 p-0">
        {ranked.map((row) => (
          <li key={row.TypeID}>
            <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
              <span className="font-semibold">{row.ModelYear} {row.Brand} {row.Model}</span>
              <span className={`num shrink-0 ${row.Profit < 0 ? 'text-accent' : 'text-brand-dark'}`}>{money(row.Profit)}</span>
            </div>
            <div className="relative h-2.5 rounded-pill bg-paper-3" aria-hidden="true">
              <div className={`absolute h-full rounded-pill ${row.Profit < 0 ? 'bg-accent' : 'bg-brand'}`}
                style={{ left: `${Math.min(zero, position(row.Profit))}%`, width: `${Math.abs(position(row.Profit) - zero)}%` }} />
              <div className="absolute inset-y-0 w-px -translate-x-1/2 bg-field" style={{ left: `${zero}%` }} />
            </div>
          </li>
        ))}
      </ol>
      {low < 0 && <p className="mt-3 text-sm text-muted">Losses extend left of zero.</p>}
    </Container>
  )
}

export default function SalesCharts({ rows, ...trendProps }: TrendProps & { rows: SalesReportRow[] }) {
  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <OverTime {...trendProps} />
      <ProfitByType rows={rows} />
    </div>
  )
}
