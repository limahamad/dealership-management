// Maps what the screens ask for onto the backend's endpoints (../backend/docs/api.md).
// The backend returns database rows; this file joins them into the shapes in types.ts.
import { get, list, write } from './http'
import { ApiError } from './errors'
import type {
  Appointment, AppointmentRow, Customer, Flag, ID, Part, PackageReplacement, PackageTest, PackageWithItems, PerformedReplacement,
  PerformedTest, Replacement, ServiceBill, ServicePackage, Source, Status, Test, Vehicle, VehicleType, WorkOrder,
} from './types'
import { hoursBetween, todayISO } from '../lib/format'
import { salesTrend } from '../lib/sales-trend'

// ---------- rows as the backend sends them ----------
interface VehicleRow { VID: ID; Mileage: number; Color: string; Interior: string; TypeID: ID }
interface SlotRow { SlotID: ID; Date: string; ScheduledTime: string; EstimatedHours: number }
interface PurchaseRow { VID: ID; PurchaseID: ID; SaleDate: string; SoldPrice: number; DealerCost: number; Profit: number }
interface Tasks { Tests: (PackageTest & { PackageID: ID })[]; Replacements: { ReplacementID: ID; ReplacementName: string; LaborHours: number; LaborRate: number; IsMandatory: Flag }[] }
interface Service {
  Appointment: AppointmentRow
  Service: { ServiceNotes: string | null } | null
  Tests: (PerformedTest & { TestName: string })[]
  Replacements: (PerformedReplacement & { ReplacementName: string })[]
  Parts: (Part & { PartsCharge: number })[]
  RequiredReplacements: { ReplacementID: ID; ReplacementName: string; IsPerformed: Flag }[]
  AdditionalTests: { TestID: ID }[]
  AdditionalReplacements: { ReplacementID: ID }[]
  Costs: { LaborCost: number; PartsCost: number; TotalServiceCost: number } | null
}

const table = <T>(name: string) => list<T>(`/records/${name}`)
const round2 = (n: number) => Math.round(n * 100) / 100
const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0)
const fullName = (c?: Customer) => (c ? `${c.FirstName} ${c.LastName}` : '')
const iso = (s: unknown) => (typeof s === 'string' && s ? { time: s.replace(' ', 'T') } : null)
const byId = <T, K extends keyof T>(rows: T[], key: K) => new Map(rows.map((r) => [r[key], r]))

// ---------- joins ----------
async function vehicles(): Promise<Map<ID, Vehicle>> {
  const [rows, types, owned, inventory] = await Promise.all([
    table<VehicleRow>('VEHICLE'), table<VehicleType>('VEHICLE_TYPE'),
    table<{ VID: ID; LicensePlate: string; State: string }>('CUSTOMER_OWNED'), table<{ VID: ID; Cost: number }>('INVENTORY'),
  ])
  const type = byId(types, 'TypeID'), plate = byId(owned, 'VID'), stock = byId(inventory, 'VID')
  return new Map(rows.map((v) => {
    const t = type.get(v.TypeID)!, o = plate.get(v.VID), i = stock.get(v.VID)
    return [v.VID, {
      ...v, ...t, Category: o ? 'CustomerOwned' : i ? 'Inventory' : null,
      LicensePlate: o?.LicensePlate ?? null, State: o?.State ?? null, Cost: i?.Cost ?? null,
      Label: `${t.ModelYear} ${t.Brand} ${t.Model}`,
    }]
  }))
}

async function vehicle(vid: ID): Promise<Vehicle> {
  const v = (await vehicles()).get(vid)
  if (!v) throw new ApiError(404, 'Vehicle not found')
  return v
}

/** Replacement jobs with their parts. With a car type, only the jobs whose parts all fit it: the backend refuses the others. */
async function replacements(typeId?: ID): Promise<Replacement[]> {
  const [jobs, parts, usedIn] = await Promise.all([
    list<Omit<Replacement, 'parts'>>('/replacements'), list<Part>('/parts'), table<{ PartID: ID; TypeID: ID }>('USED_IN'),
  ])
  const fits = new Set(usedIn.filter((u) => u.TypeID === typeId).map((u) => u.PartID))
  return jobs.map((j) => ({ ...j, parts: parts.filter((p) => p.ReplacementID === j.ReplacementID) }))
    .filter((j) => typeId == null || (j.parts.length > 0 && j.parts.every((p) => fits.has(p.PartID))))
}

async function packagesWithItems(): Promise<PackageWithItems[]> {
  const [packages, jobs] = await Promise.all([list<ServicePackage>('/packages'), replacements()])
  const job = byId(jobs, 'ReplacementID')
  return Promise.all(packages.map(async (p) => {
    const tasks = await get<Tasks>(`/packages/${p.PackageID}/tasks`)
    return { ...p, tests: tasks.Tests, replacements: tasks.Replacements.map((r): PackageReplacement => ({ ...job.get(r.ReplacementID)!, ...r })) }
  }))
}

// ---------- appointments ----------
/** What still has to be recorded before the backend accepts the pick-up (its completion rules) */
function outstanding(s: Service, tasks: Tasks, testNames: Map<ID, string>, jobNames: Map<ID, string>): string[] {
  const tests = new Set(s.Tests.map((t) => t.TestID)), jobs = new Set(s.Replacements.map((r) => r.ReplacementID))
  const needTests = [...tasks.Tests.filter((t) => t.IsMandatory), ...s.AdditionalTests].map((t) => t.TestID)
  const needJobs = [...tasks.Replacements.filter((r) => r.IsMandatory), ...s.AdditionalReplacements, ...s.RequiredReplacements].map((r) => r.ReplacementID)
  const left = [
    ...new Set(needTests.filter((id) => !tests.has(id)).map((id) => testNames.get(id)!)),
    ...s.Tests.filter((t) => t.DiagnosticResults === 'Pending').map((t) => `${t.TestName} (result pending)`),
    ...new Set(needJobs.filter((id) => !jobs.has(id)).map((id) => jobNames.get(id)!)),
  ]
  return left.length || tests.size || jobs.size ? left : ['At least one test or replacement']
}

async function names() {
  const [tests, jobs] = await Promise.all([list<Test>('/tests'), list<Replacement>('/replacements')])
  return [new Map(tests.map((t) => [t.TestID, t.TestName])), new Map(jobs.map((j) => [j.ReplacementID, j.ReplacementName]))] as const
}

/** The database has no "ready for pickup" status: a car is ready when it is in progress with nothing left to record. */
async function status(a: AppointmentRow): Promise<Status> {
  if (a.Status !== 'InProgress') return a.Status
  const [service, tasks, [tests, jobs]] = await Promise.all([get<Service>(`/services/${a.AppointmentID}`), get<Tasks>(`/packages/${a.PackageID}/tasks`), names()])
  return outstanding(service, tasks, tests, jobs).length ? 'InProgress' : 'Ready'
}

async function appointments(rows: AppointmentRow[]): Promise<Appointment[]> {
  const [slots, customers, cars, packages] = await Promise.all([list<SlotRow>('/time-slots'), list<Customer>('/customers'), vehicles(), list<ServicePackage>('/packages')])
  const slot = byId(slots, 'SlotID'), customer = byId(customers, 'CustomerID'), pkg = byId(packages, 'PackageID')
  const out = await Promise.all(rows.map(async (a) => {
    const s = slot.get(a.SlotID)!, c = customer.get(a.CustomerID)!, v = cars.get(a.VID)!
    return {
      ...a, Status: await status(a),
      SlotDate: s.Date, ScheduledTime: s.ScheduledTime.slice(0, 5), EstimatedHours: s.EstimatedHours,
      CustomerName: fullName(c), Phone: c.Phone, VehicleLabel: v.Label, LicensePlate: v.LicensePlate, State: v.State,
      PackageName: pkg.get(a.PackageID)!.PackageName,
    }
  }))
  return out.sort((a, b) => (a.SlotDate + a.ScheduledTime).localeCompare(b.SlotDate + b.ScheduledTime))
}

/** Names of the failed tests that made each replacement necessary */
async function failureReasons(s: Service): Promise<(rid: ID) => string[]> {
  const links = await list<{ TestID: ID; ReplacementID: ID }>('/failure-requirements')
  const failed = s.Tests.filter((t) => t.DiagnosticResults === 'Failed')
  return (rid) => failed.filter((t) => links.some((l) => l.TestID === t.TestID && l.ReplacementID === rid)).map((t) => t.TestName)
}

async function workOrder(id: ID): Promise<WorkOrder> {
  const s = await get<Service>(`/services/${id}`)
  const a = s.Appointment
  const [[appointment], customer, car, tasks, pkg, allTests, allJobs, reasons] = await Promise.all([
    appointments([a]), get<Customer>(`/customers/${a.CustomerID}`), vehicle(a.VID), get<Tasks>(`/packages/${a.PackageID}/tasks`),
    get<ServicePackage>(`/packages/${a.PackageID}`), list<Test>('/tests'), replacements(), failureReasons(s),
  ])
  const fitting = new Set((await replacements(car.TypeID)).map((r) => r.ReplacementID))
  const links = await list<{ TestID: ID; ReplacementID: ID }>('/failure-requirements')
  const test = byId(allTests, 'TestID'), job = byId(allJobs, 'ReplacementID')

  const testIds = new Set([...tasks.Tests, ...s.AdditionalTests, ...s.Tests].map((t) => t.TestID))
  const jobIds = new Set([...tasks.Replacements, ...s.AdditionalReplacements, ...s.RequiredReplacements, ...s.Replacements].map((r) => r.ReplacementID))
  return {
    appointment, customer, vehicle: car, package: pkg,
    ServiceNotes: s.Service?.ServiceNotes ?? '',
    Outstanding: outstanding(s, tasks, new Map(allTests.map((t) => [t.TestID, t.TestName])), new Map(allJobs.map((j) => [j.ReplacementID, j.ReplacementName]))),
    tests: [...testIds].map((tid) => {
      const planned = tasks.Tests.find((t) => t.TestID === tid)
      return {
        ...test.get(tid)!,
        Source: (planned ? 'Package' : 'Extra') as Source, IsMandatory: planned?.IsMandatory ?? 0 as Flag,
        result: s.Tests.find((t) => t.TestID === tid) ?? null,
        repairsIfFailed: links.filter((l) => l.TestID === tid).map((l) => job.get(l.ReplacementID)!.ReplacementName),
      }
    }),
    replacements: [...jobIds].map((rid) => {
      const planned = tasks.Replacements.find((r) => r.ReplacementID === rid)
      const j = job.get(rid)!
      const AddedBecause = planned ? [] : reasons(rid)
      return {
        ...j, LaborHours: planned?.LaborHours ?? j.LaborTime, LaborRate: planned?.LaborRate ?? j.LaborRate,
        Source: (planned ? 'Package' : AddedBecause.length ? 'FailedTest' : 'Extra') as Source, AddedBecause,
        IsMandatory: planned?.IsMandatory ?? 0 as Flag,
        performed: s.Replacements.find((r) => r.ReplacementID === rid) ?? null,
        Fits: fitting.has(rid),
      }
    }),
  }
}

async function serviceBill(id: ID): Promise<ServiceBill> {
  const s = await get<Service>(`/services/${id}`)
  const [[appointment], customer, car, reasons] = await Promise.all([
    appointments([s.Appointment]), get<Customer>(`/customers/${s.Appointment.CustomerID}`), vehicle(s.Appointment.VID), failureReasons(s),
  ])
  const labor = (x: { ActualLaborHours: number; ActualLaborRate: number }) => ({ Hours: x.ActualLaborHours, Rate: x.ActualLaborRate, Labor: round2(x.ActualLaborHours * x.ActualLaborRate) })
  return {
    appointment, customer, vehicle: car,
    ServiceNotes: s.Service?.ServiceNotes ?? '',
    DurationHours: appointment.DropOffTime && appointment.PickUpTime ? hoursBetween(appointment.DropOffTime, appointment.PickUpTime) : null,
    tests: s.Tests.map((t) => ({ TestID: t.TestID, Name: t.TestName, Result: t.DiagnosticResults, Notes: t.Notes, IsAdditional: t.IsAdditional, ...labor(t) })),
    replacements: s.Replacements.map((r) => {
      const parts = s.Parts.filter((p) => p.ReplacementID === r.ReplacementID)
      return {
        ReplacementID: r.ReplacementID, Name: r.ReplacementName, IsAdditional: r.IsAdditional, ...labor(r),
        AddedBecause: r.IsAdditional ? reasons(r.ReplacementID) : [],
        parts: parts.map((p) => ({ PartID: p.PartID, PartName: p.PartName, Quantity: p.Quantity, PriceCharged: p.PriceCharged, Total: p.PartsCharge })),
        PartsTotal: round2(sum(parts.map((p) => p.PartsCharge))),
      }
    }),
    LaborTotal: s.Costs?.LaborCost ?? 0, PartsTotal: s.Costs?.PartsCost ?? 0, Total: s.Costs?.TotalServiceCost ?? 0,
  }
}

/** Recording the first piece of work (or a note) starts the service */
async function startIfNeeded(id: string): Promise<Service> {
  const s = await get<Service>(`/services/${id}`)
  if (s.Appointment.Status === 'CheckedIn') await write('POST', `/services/${id}/start`)
  return s
}

// ---------- sales ----------
async function sales() {
  const [rows, makes, customers, cars] = await Promise.all([
    list<PurchaseRow>('/reports/sale-profits'), table<{ CustomerID: ID; VID: ID; PurchaseID: ID }>('MAKES'), list<Customer>('/customers'), vehicles(),
  ])
  const customer = byId(customers, 'CustomerID')
  return rows.map((p) => {
    const buyers = makes.filter((m) => m.VID === p.VID && m.PurchaseID === p.PurchaseID).map((m) => customer.get(m.CustomerID)!)
    const car = cars.get(p.VID)!
    return { ...p, Label: car.Label, vehicle: car, buyers, BuyerIDs: buyers.map((b) => b.CustomerID), Buyers: buyers.map(fullName).join(', ') }
  }).sort((a, b) => b.SaleDate.localeCompare(a.SaleDate))
}

/** The package whose service year is closest to the car's age, among those whose required parts fit the car */
async function suggestPackage(vid: ID, on: string) {
  const [v, purchases, packages] = await Promise.all([vehicle(vid), table<PurchaseRow>('PURCHASE'), packagesWithItems()])
  const fits = new Set((await replacements(v.TypeID)).map((r) => r.ReplacementID))
  const since = purchases.filter((p) => p.VID === vid).map((p) => p.SaleDate).sort().at(-1)
  const age = since ? (new Date(on).getTime() - new Date(since).getTime()) / (365.25 * 864e5) : +on.slice(0, 4) - v.ModelYear
  const years = Math.max(1, Math.ceil(age))
  const best = packages.filter((p) => p.replacements.every((r) => !r.IsMandatory || fits.has(r.ReplacementID)))
    .sort((a, b) => Math.abs(a.ServiceYear - years) - Math.abs(b.ServiceYear - years))[0]
  return best ? { PackageID: best.PackageID, PackageName: best.PackageName, AgeYears: round2(age), Basis: since ? `purchased ${since}` : `model year ${v.ModelYear}` } : null
}

// ---------- routes used by the screens ----------
type Params = Record<string, string>
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Body = Record<string, any>
type Handler = (p: Params, q: URLSearchParams, b: Body) => Promise<unknown>

const routes: [string, string, Handler][] = [
  ['GET', '/customers', async (_, q) => {
    const s = (q.get('search') ?? '').toLowerCase().trim()
    return (await list<Customer>('/customers')).filter((c) => !s || [fullName(c), c.Phone, c.Email].some((f) => (f ?? '').toLowerCase().includes(s)))
  }],
  ['GET', '/customers/:id', ({ id }) => get(`/customers/${id}`)],
  ['POST', '/customers', (_, __, b) => write('POST', '/customers', b)],
  ['GET', '/customers/:id/vehicles', async ({ id }) => {
    const [owned, cars] = await Promise.all([list<{ VID: ID; StartDate: string }>(`/customers/${id}/vehicles`), vehicles()])
    return owned.map((o) => ({ ...cars.get(o.VID)!, StartDate: o.StartDate }))
  }],

  ['GET', '/vehicle-types', () => list('/vehicle-types')],
  ['GET', '/vehicles/:vid', ({ vid }) => vehicle(+vid)],
  ['GET', '/inventory', async (_, q) => [...(await vehicles()).values()].filter((v) => v.Category === 'Inventory'
    && (!q.get('brand') || v.Brand === q.get('brand')) && (!q.get('model') || v.Model === q.get('model')) && (!q.get('year') || v.ModelYear === +q.get('year')!))],
  ['POST', '/inventory', (_, __, b) => write('POST', '/vehicles/inventory', b)],
  ['POST', '/vehicles/owned', (_, __, b) => write('POST', '/vehicles/customer-owned', {
    TypeID: +b.TypeID, Color: b.Color, Interior: b.Interior, Mileage: +b.Mileage, LicensePlate: b.LicensePlate, State: b.State,
    Owners: [b.CustomerID], StartDate: todayISO(),
  })],

  ['GET', '/sales', async (_, q) => (await sales()).filter((s) => !q.get('customer') || s.BuyerIDs.includes(+q.get('customer')!))],
  ['GET', '/sales/:vid/:pid/bill', async ({ vid, pid }) => {
    const sale = (await sales()).find((s) => s.VID === +vid && s.PurchaseID === +pid)
    if (!sale) throw new ApiError(404, 'Sale not found')
    return sale
  }],
  ['POST', '/sales', (_, __, b) => write('POST', '/sales', {
    VID: b.VID, Buyers: b.CustomerIDs, SaleDate: b.SaleDate, SoldPrice: String(b.SoldPrice), LicensePlate: b.LicensePlate, State: b.State,
  })],

  ['GET', '/packages', () => packagesWithItems()],
  ['POST', '/packages', (_, __, b) => write('POST', '/packages', b)],
  ['GET', '/packages/suggest', (_, q) => suggestPackage(+q.get('vid')!, q.get('date') ?? todayISO())],
  ['GET', '/tests', () => list('/tests')],
  ['POST', '/tests', (_, __, b) => write('POST', '/tests', b)],
  ['GET', '/replacements', (_, q) => replacements(q.get('type') ? +q.get('type')! : undefined)],
  ['POST', '/replacements', (_, __, b) => write('POST', '/replacements', b)],
  ['GET', '/parts', async () => {
    const [parts, types, usedIn] = await Promise.all([list<Part>('/parts'), list<VehicleType>('/vehicle-types'), table<{ PartID: ID; TypeID: ID }>('USED_IN')])
    return parts.map((p) => ({ ...p, Fits: types.filter((t) => usedIn.some((u) => u.PartID === p.PartID && u.TypeID === t.TypeID)) }))
  }],
  ['GET', '/timeslots', async (_, q) => {
    const from = q.get('date') ?? q.get('from'), to = q.get('date')
    const rows = await list<SlotRow & { RemainingCapacity: number | null }>(`/reports/slot-availability?date_from=${from}${to ? `&date_to=${to}` : ''}`)
    return rows.map((s) => ({ SlotID: s.SlotID, SlotDate: s.Date, ScheduledTime: s.ScheduledTime.slice(0, 5), EstimatedHours: s.EstimatedHours, Booked: s.RemainingCapacity === 0 }))
      .filter((s) => q.get('free') !== '1' || !s.Booked)
  }],

  ['GET', '/appointments', async (_, q) => {
    const rows = await list<AppointmentRow>(`/appointments${q.get('customer') ? `?CustomerID=${q.get('customer')}` : ''}`)
    return (await appointments(rows)).filter((a) => (!q.get('date') || a.SlotDate === q.get('date')) && (!q.get('status') || a.Status === q.get('status')))
  }],
  ['POST', '/appointments', (_, __, b) => write('POST', '/appointments', {
    CustomerID: b.CustomerID, VID: b.VID, SlotID: b.SlotID, PackageID: b.PackageID, AdditionalTests: b.ExtraTestIDs, AdditionalReplacements: b.ExtraReplacementIDs,
  })],
  ['POST', '/appointments/:id/checkin', ({ id }, _, b) => { const t = iso(b.DropOffTime); return write('POST', `/appointments/${id}/check-in`, t ? { DropOffTime: t.time } : {}) }],
  ['POST', '/appointments/:id/cancel', ({ id }) => write('POST', `/appointments/${id}/cancel`)],
  ['POST', '/appointments/:id/checkout', ({ id }, _, b) => { const t = iso(b.PickUpTime); return write('POST', `/services/${id}/complete`, t ? { PickUpTime: t.time } : {}) }],

  ['GET', '/appointments/:id/workorder', ({ id }) => workOrder(+id)],
  ['GET', '/appointments/:id/bill', ({ id }) => serviceBill(+id)],
  ['PUT', '/appointments/:id/notes', async ({ id }, _, b) => { await startIfNeeded(id); return write('PUT', `/services/${id}`, { ServiceNotes: b.ServiceNotes.trim() || null }) }],
  // Extra work is put on the plan first and recorded like everything else once it is done
  ['POST', '/appointments/:id/extra/:kind', ({ id, kind }, _, b) => write('POST', `/appointments/${id}/additional-${kind}`, b)],
  ['DELETE', '/appointments/:id/extra/:kind/:task', ({ id, kind, task }) => write('DELETE', `/appointments/${id}/additional-${kind}/${task}`)],
  ['PUT', '/appointments/:id/tests/:tid', async ({ id, tid }, _, b) => {
    const s = await startIfNeeded(id)
    const body = { DiagnosticResults: b.DiagnosticResults, ActualLaborHours: String(b.ActualLaborHours), ActualLaborRate: String(b.ActualLaborRate), Notes: b.Notes?.trim() || null }
    return s.Tests.some((t) => t.TestID === +tid) ? write('PUT', `/services/${id}/tests/${tid}`, body) : write('POST', `/services/${id}/tests`, { TestID: +tid, ...body })
  }],
  ['PUT', '/appointments/:id/replacements/:rid', async ({ id, rid }, _, b) => {
    const s = await startIfNeeded(id)
    const body = { ActualLaborHours: String(b.ActualLaborHours), ActualLaborRate: String(b.ActualLaborRate) }
    return s.Replacements.some((r) => r.ReplacementID === +rid) ? write('PUT', `/services/${id}/replacements/${rid}`, body) : write('POST', `/services/${id}/replacements`, { ReplacementID: +rid, ...body })
  }],
  ['DELETE', '/appointments/:id/:kind/:task', ({ id, kind, task }) => write('DELETE', `/services/${id}/${kind}/${task}`)],

  ['GET', '/reports/sales', async (_, q) => {
    const start = q.get('start')
    const end = q.get('end')
    const rows = (await sales()).filter((s) => s.SaleDate >= (start || '0000') && s.SaleDate <= (end || '9999'))
    const byType = [...Map.groupBy(rows, (s) => s.vehicle.TypeID).values()].map((g) => {
      const { TypeID, Brand, Model, ModelYear } = g[0].vehicle
      const Profit = round2(sum(g.map((s) => s.Profit)))
      return { TypeID, Brand, Model, ModelYear, CarsSold: g.length, Revenue: round2(sum(g.map((s) => s.SoldPrice))), Profit, AvgProfit: round2(Profit / g.length) }
    }).sort((a, b) => b.Profit - a.Profit)
    if (q.get('include') !== 'trend') return byType
    return { rows: byType, trend: salesTrend(rows, start || rows.at(-1)?.SaleDate || todayISO(), end || rows[0]?.SaleDate || todayISO()) }
  }],
  ['GET', '/reports/customers', async () => {
    const [customers, spending, bought, visits] = await Promise.all([
      list<Customer>('/customers'), list<{ CustomerID: ID; PurchaseSpending: number }>('/reports/customer-spending'), sales(), list<AppointmentRow>('/appointments'),
    ])
    const spent = byId(spending, 'CustomerID')
    return customers.map((c) => {
      const buys = bought.filter((s) => s.BuyerIDs.includes(c.CustomerID)), appts = visits.filter((a) => a.CustomerID === c.CustomerID)
      return {
        ...c, Name: fullName(c),
        LastPurchaseDate: buys[0]?.SaleDate ?? null, VehiclesPurchased: buys.length,
        // A car bought together counts for each buyer by their share, as in the backend's spending report
        TotalSpent: round2(spent.get(c.CustomerID)?.PurchaseSpending ?? 0), TotalProfit: round2(sum(buys.map((s) => s.Profit / s.BuyerIDs.length))),
        LastAppointmentBooked: appts.map((a) => a.BookingDate).sort().at(-1) ?? null,
        LastServiceDate: appts.flatMap((a) => a.DropOffTime?.slice(0, 10) ?? []).sort().at(-1) ?? null,
      }
    })
  }],
  ['GET', '/reports/service-durations', async () => {
    const [rows, minutes] = await Promise.all([list<AppointmentRow>('/appointments?Status=Completed'), list<{ AppointmentID: ID; DurationMinutes: number }>('/reports/appointment-durations')])
    const took = byId(minutes, 'AppointmentID')
    return (await appointments(rows)).map((a) => ({ ...a, DurationHours: took.get(a.AppointmentID)!.DurationMinutes / 60 })).sort((a, b) => b.PickUpTime!.localeCompare(a.PickUpTime!))
  }],
]

function match(pattern: string, path: string): Params | null {
  const p = pattern.split('/'), s = path.split('/')
  if (p.length !== s.length || !p.every((x, i) => x.startsWith(':') || x === s[i])) return null
  return Object.fromEntries(p.flatMap((x, i) => (x.startsWith(':') ? [[x.slice(1), s[i]]] : [])))
}

export async function backendRequest(method: string, url: string, body: unknown): Promise<unknown> {
  const [path, query] = url.split('?')
  for (const [m, pattern, handler] of routes) {
    const params = m === method ? match(pattern, path) : null
    if (params) return handler(params, new URLSearchParams(query), (body ?? {}) as Body)
  }
  throw new ApiError(404, `No route ${method} ${path}`)
}
