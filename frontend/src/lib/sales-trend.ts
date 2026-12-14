import type { Sale, SalesTrend } from '../api/types'

const DAY = 86_400_000
const dayIndex = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY
const yearIndex = (date: string) => Number(date.slice(0, 4))
const monthIndex = (date: string) => yearIndex(date) * 12 + Number(date.slice(5, 7)) - 1
const dayLabel = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' })
const months = Array.from({ length: 12 }, (_, index) => monthLabel.format(Date.UTC(2000, index, 1)))

export function salesTrend(sales: Pick<Sale, 'SaleDate' | 'SoldPrice' | 'Profit'>[], start: string, end: string): SalesTrend {
  const unit = dayIndex(end) - dayIndex(start) < 31 ? 'day' : monthIndex(end) - monthIndex(start) < 48 ? 'month' : 'year'
  const indexFor = unit === 'day' ? dayIndex : unit === 'month' ? monthIndex : yearIndex
  const first = indexFor(start)
  const last = indexFor(end)
  const step = unit === 'year' ? Math.max(1, Math.ceil((last - first + 1) / 36)) : 1
  const interval = unit === 'day' ? 'Daily' : unit === 'month' ? 'Monthly' : step === 1 ? 'Yearly' : `Every ${step} years`
  const points: SalesTrend['points'] = []
  for (let i = first; i <= last; i += step) {
    const Label = unit === 'day' ? dayLabel.format(i * DAY)
      : unit === 'month' ? `${months[i % 12]} ${Math.floor(i / 12)}`
        : step === 1 || i === last ? String(i) : `${i}–${Math.min(last, i + step - 1)}`
    points.push({ Label, CarsSold: 0, Revenue: 0, Profit: 0 })
  }
  for (const sale of sales) {
    const point = points[Math.floor((indexFor(sale.SaleDate) - first) / step)]
    point.CarsSold++
    point.Revenue += Math.round(sale.SoldPrice * 100)
    point.Profit += Math.round(sale.Profit * 100)
  }
  return {
    interval,
    points: points.map((point) => ({ ...point, Revenue: point.Revenue / 100, Profit: point.Profit / 100 })),
  }
}
