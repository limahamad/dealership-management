// Talks to the Flask backend. The dev server forwards /api to it and adds the API key (vite.config.ts),
// so the key never reaches the browser.
import { ApiError } from './errors'

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE'
type Row = Record<string, unknown>

// The backend sends exact decimals as strings ("22000.00"); the screens work with numbers.
const DECIMALS = new Set([
  'Cost', 'SoldPrice', 'DealerCost', 'Profit', 'EstimatedHours', 'LaborHours', 'LaborTime', 'LaborRate',
  'ActualLaborHours', 'ActualLaborRate', 'UnitPrice', 'PriceCharged', 'PartsCharge', 'LaborCost', 'PartsCost',
  'TestLaborCost', 'ReplacementLaborCost', 'TotalServiceCost', 'PurchaseSpending', 'ServiceSpending', 'TotalSpending',
])

async function send(method: Method, path: string, body?: unknown): Promise<{ data: unknown; pagination?: { has_more: boolean } }> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => null)
  if (res?.status === 204) return { data: null }
  const text = await res?.text()
  if (!res || !text) throw new ApiError(503, 'Can’t reach the backend. Check that it is running, then reload the page.')
  const json = JSON.parse(text, (k, v) => (DECIMALS.has(k) && typeof v === 'string' ? Number(v) : v))
  if (json.error?.code === 'login_required') window.dispatchEvent(new Event('login-required')) // the login expired
  if (!res.ok) throw new ApiError(res.status, json.error?.message ?? `Request failed (${res.status})`)
  return json
}

// Several parts of a page ask for the same table at once; they share one request.
const inFlight = new Map<string, Promise<unknown>>()

function shared<T>(key: string, load: () => Promise<T>): Promise<T> {
  const running = inFlight.get(key) as Promise<T> | undefined
  if (running) return running
  const p = load().finally(() => { if (inFlight.get(key) === p) inFlight.delete(key) })
  inFlight.set(key, p)
  return p
}

export const get = <T>(path: string) => shared(path, async () => (await send('GET', path)).data as T)

/** Every row of a list endpoint. The backend returns at most 500 rows per page. */
export const list = <T = Row>(path: string) => shared(`all ${path}`, async () => {
  const rows: T[] = []
  for (;;) {
    const page = await send('GET', `${path}${path.includes('?') ? '&' : '?'}limit=500&offset=${rows.length}`)
    rows.push(...(page.data as T[]))
    if (!page.pagination?.has_more) return rows
  }
})

export async function write<T = unknown>(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  try { return (await send(method, path, method === 'DELETE' ? undefined : body ?? {})).data as T } finally { inFlight.clear() }
}
