// Application 3: Sale statistics (T1, T2)
import { useState } from 'react'
import { api, qs } from '../api'
import type { SalesReportData, SalesTotals } from '../api/types'
import SalesCharts from '../components/SalesCharts'
import { Breadcrumbs, PageHeader, Container, Header, FormField, Input, Button, Table, ColumnLayout, SpaceBetween, Alert, Stat, useApi } from '../components/ui'
import { money, dollars, date, todayISO } from '../lib/format'

const PRESETS: [string, () => [string, string]][] = [
  ['This year', () => [`${todayISO().slice(0, 4)}-01-01`, todayISO()]],
  ['Last year', () => { const y = +todayISO().slice(0, 4) - 1; return [`${y}-01-01`, `${y}-12-31`] }],
  ['Last 12 months', () => { const d = new Date(); d.setFullYear(d.getFullYear() - 1); return [d.toISOString().slice(0, 10), todayISO()] }],
  ['All time', () => ['2000-01-01', todayISO()]],
]

export default function SalesReport() {
  const [start, setStart] = useState('2023-01-01')
  const [end, setEnd] = useState(todayISO())
  const [range, setRange] = useState({ start: '2023-01-01', end: todayISO() })
  const [metric, setMetric] = useState<keyof SalesTotals>('Profit')
  const [err, setErr] = useState<string | null>(null)
  const report = useApi(() => api.get<SalesReportData>(`/reports/sales${qs({ ...range, include: 'trend' })}`), [range.start, range.end])

  const run = (s = start, e = end) => {
    if (!s || !e) return setErr('Enter both dates.')
    if (s > e) return setErr('The begin date must be on or before the end date.')
    setErr(null); setRange({ start: s, end: e })
  }
  const rows = report.data?.rows ?? []
  const tot = rows.reduce((t, r) => ({ n: t.n + r.CarsSold, rev: t.rev + r.Revenue, p: t.p + r.Profit }), { n: 0, rev: 0, p: 0 })
  const max = Math.max(1, ...rows.map((r) => r.Profit))

  return (
    <SpaceBetween size="l">
      <div>
        <Breadcrumbs items={[{ text: 'Dashboard', href: '/' }, { text: 'Reports' }, { text: 'Sales statistics' }]} />
        <PageHeader title="Sales statistics" description="Enter a begin date and an end date to see how many cars were sold and the profit made for each car type (same make, model and year)." />
      </div>

      <Container header={<Header>Period</Header>}>
        <SpaceBetween>
          <div className="flex flex-wrap items-end gap-4">
            <div className="w-48"><FormField label="Begin date"><Input type="date" value={start} onChange={setStart} /></FormField></div>
            <div className="w-48"><FormField label="End date"><Input type="date" value={end} onChange={setEnd} /></FormField></div>
            <Button variant="primary" onClick={() => run()}>Run report</Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map(([label, f]) => <Button key={label} variant="link" onClick={() => { const [s, e] = f(); setStart(s); setEnd(e); run(s, e) }}>{label}</Button>)}
          </div>
          {err && <Alert type="error">{err}</Alert>}
        </SpaceBetween>
      </Container>

      <Container header={<Header description={`${date(range.start)} to ${date(range.end)}`}>Summary</Header>}>
        <ColumnLayout columns={4} borders>
          <Stat label="Cars sold" value={tot.n} />
          <Stat label="Revenue" value={dollars(tot.rev)} />
          <Stat label="Profit" value={dollars(tot.p)} />
          <Stat label="Average profit per car" value={dollars(tot.n ? tot.p / tot.n : 0)} />
        </ColumnLayout>
      </Container>

      {!report.loading && report.data && rows.length > 0 && <SalesCharts rows={rows} trend={report.data.trend} metric={metric} onMetricChange={setMetric} />}

      <Table
        header={<Header counter={rows.length}>By car type</Header>}
        loading={report.loading} items={report.data && rows} trackBy="TypeID"
        empty="No cars were sold in this period"
        totals={{ type: 'Total', sold: tot.n, rev: money(tot.rev), profit: money(tot.p), avg: money(tot.n ? tot.p / tot.n : 0) }}
        columns={[
          { id: 'type', header: 'Car type (make, model, year)', cell: (r) => <span className="font-semibold">{r.Brand} {r.Model} {r.ModelYear}</span>, sortValue: (r) => `${r.Brand} ${r.Model} ${r.ModelYear}` },
          { id: 'sold', header: 'Cars sold', align: 'right', cell: (r) => r.CarsSold, sortValue: (r) => r.CarsSold },
          { id: 'rev', header: 'Revenue', align: 'right', cell: (r) => money(r.Revenue), sortValue: (r) => r.Revenue },
          { id: 'profit', header: 'Profit', align: 'right', cell: (r) => <span className="font-semibold">{money(r.Profit)}</span>, sortValue: (r) => r.Profit },
          { id: 'avg', header: 'Avg. profit / car', align: 'right', cell: (r) => money(r.AvgProfit), sortValue: (r) => r.AvgProfit },
          { id: 'bar', header: 'Share of profit', cell: (r) => (
            <div className="flex items-center gap-2">
              <div className="h-2.5 w-40 rounded-pill bg-paper-3"><div className="h-2.5 rounded-pill bg-brand" style={{ width: `${Math.max(0, r.Profit / max) * 100}%` }} /></div>
              <span className="num text-sm text-muted">{tot.p ? Math.round((r.Profit / tot.p) * 100) : 0}%</span>
            </div>
          ) },
        ]}
      />
    </SpaceBetween>
  )
}
