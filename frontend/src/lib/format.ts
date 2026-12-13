type Maybe<T> = T | null | undefined

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
export const money = (n: Maybe<number>) => (n == null ? 'n/a' : usd.format(n))

const parse = (s: string) => new Date(s.length === 10 ? `${s}T00:00` : s.replace(' ', 'T'))

const dFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
export const date = (s: Maybe<string>) => (s ? dFmt.format(parse(s)) : 'Not yet')

const dtFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
export const dateTime = (s: Maybe<string>) => (s ? dtFmt.format(parse(s)) : 'Not yet')

/** "13:00" -> "1:00 PM" */
export const time = (hhmm: Maybe<string>) => {
  if (!hhmm) return 'n/a'
  const [h, m] = hhmm.split(':').map(Number)
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

export const hours = (h: Maybe<number>) => (h == null ? 'n/a' : `${+h.toFixed(2)} h`)
export const duration = (h: Maybe<number>) => {
  if (h == null) return 'n/a'
  const mins = Math.round(h * 60)
  return `${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, '0')} min`
}

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const todayISO = () => iso(new Date())
export const nowLocalInput = () => { const d = new Date(); return `${iso(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}` }
/** datetime-local input value -> API "YYYY-MM-DD HH:MM" */
export const fromInput = (v: string) => (v ? v.replace('T', ' ') : null)
export const addDays = (isoDate: string, n: number) => { const d = parse(isoDate); d.setDate(d.getDate() + n); return iso(d) }
/** Hours between two API datetimes */
export const hoursBetween = (a: string, b: string) => (parse(b).getTime() - parse(a).getTime()) / 36e5

const wholeUsd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
/** "$71,300", for big summary figures */
export const dollars = (n: number) => wholeUsd.format(n)
const dayFmt = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
/** "Saturday, December 12" */
export const longDay = (s: string) => dayFmt.format(parse(s))
