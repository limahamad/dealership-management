// Screen 10: Detailed service bill (requirements V8, V9)
import { useParams } from 'react-router-dom'
import { api } from '../api'
import type { BillTest, BillReplacement, ServiceBill as Bill } from '../api/types'
import BillHeader from '../components/BillHeader'
import { Breadcrumbs, PageHeader, Button, Sheet, ErrorAlert, Spinner, Alert, useApi } from '../components/ui'
import Plate from '../components/Plate'
import { money, date, dateTime, duration, time } from '../lib/format'

const Added = ({ children }: { children: string }) => <div className="text-sm font-semibold text-amber print:text-ink">{children}</div>

function Section({ title, tests, replacements }: { title: string; tests: BillTest[]; replacements: BillReplacement[] }) {
  if (!tests.length && !replacements.length) return null
  return (
    <>
      <tr><td colSpan={5} className="pt-5 pb-1 text-sm font-semibold">{title}</td></tr>
      {tests.map((t) => (
        <tr key={`t${t.TestID}`} className="border-b border-rule align-top">
          <td className="py-2">{t.Name}{!!t.IsAdditional && <Added>Added to the package</Added>}<div className="text-sm text-muted">Test result: <b className={t.Result === 'Failed' ? 'text-accent' : 'text-ink'}>{t.Result}</b>{t.Notes && `. ${t.Notes}`}</div></td>
          <td className="py-2 text-right num">{t.Hours}</td>
          <td className="py-2 text-right num">{money(t.Rate)}</td>
          <td className="py-2 text-right num">{money(t.Labor)}</td>
          <td className="py-2 text-right num"></td>
        </tr>
      ))}
      {replacements.map((r) => (
        <tr key={`r${r.ReplacementID}`} className="border-b border-rule align-top">
          <td className="py-2">{r.Name}
            {!!r.IsAdditional && <Added>{r.AddedBecause.length ? `Added because ${r.AddedBecause.join(' and ')} failed` : 'Added to the package'}</Added>}
            {r.parts.map((p) => <div key={p.PartID} className="text-sm text-muted">{p.Quantity} × {p.PartName} @ {money(p.PriceCharged)}</div>)}
          </td>
          <td className="py-2 text-right num">{r.Hours}</td>
          <td className="py-2 text-right num">{money(r.Rate)}</td>
          <td className="py-2 text-right num">{money(r.Labor)}</td>
          <td className="py-2 text-right num">{money(r.PartsTotal)}</td>
        </tr>
      ))}
    </>
  )
}

export default function ServiceBill() {
  const { id = '' } = useParams()
  const bill = useApi(() => api.get<Bill>(`/appointments/${id}/bill`), [id])
  const b = bill.data
  const a = b?.appointment
  const additional = [...(b?.tests ?? []), ...(b?.replacements ?? [])].filter((x) => x.IsAdditional).reduce((s, x) => s + x.Labor + ('PartsTotal' in x ? x.PartsTotal : 0), 0)

  return (
    <>
      <Breadcrumbs items={[{ text: 'Dashboard', href: '/' }, { text: 'Appointments', href: '/appointments' }, { text: `#${id}`, href: `/appointments/${id}` }, { text: 'Service summary' }]} />
      <div className="no-print">
        <PageHeader title="Service summary" description="Everything done on this visit, with prices. Print it for the customer at pick-up."
          actions={<Button variant="primary" icon="print" onClick={() => window.print()}>Print summary</Button>} />
      </div>
      <ErrorAlert error={bill.error} />
      {bill.loading && !b ? <Spinner /> : b && a && (
        <>
          {a.Status !== 'Completed' && <div className="no-print mb-4"><Alert type="warning" header="Draft">The car has not been picked up yet. Totals may still change.</Alert></div>}
          <Sheet className="max-w-4xl">
            <div>
              <BillHeader title="Service invoice" number={`S-${a.AppointmentID}`} dateLabel="Date" dateValue={date(a.PickUpTime || a.SlotDate)} />

              <div className="mt-6 grid gap-6 sm:grid-cols-3 print:grid-cols-3">
                <div>
                  <div className="mb-1 text-sm text-muted">Customer</div>
                  <div className="font-semibold">{b.customer.FirstName} {b.customer.LastName}</div>
                  <div>{b.customer.Address}</div>
                  <div className="text-ink-2">{b.customer.Phone}</div>
                </div>
                <div>
                  <div className="mb-1 text-sm text-muted">Vehicle</div>
                  <div className="font-semibold">{b.vehicle.Label}</div>
                  <div className="my-1"><Plate number={b.vehicle.LicensePlate} state={b.vehicle.State} /></div>
                  <div className="text-ink-2">VID {b.vehicle.VID}, {b.vehicle.Mileage.toLocaleString()} mi</div>
                </div>
                <div>
                  <div className="mb-1 text-sm text-muted">Visit</div>
                  <div>{a.PackageName}</div>
                  <div className="text-ink-2">Booked {date(a.SlotDate)}, {time(a.ScheduledTime)}</div>
                  <div className="text-ink-2">In: {dateTime(a.DropOffTime)}</div>
                  <div className="text-ink-2">Out: {dateTime(a.PickUpTime)}</div>
                  {b.DurationHours != null && <div className="font-semibold">Time at dealer: {duration(b.DurationHours)}</div>}
                </div>
              </div>

              <table className="mt-6 w-full text-sm">
                <thead>
                  <tr className="border-b-2 border-ink text-left">
                    <th className="py-2">Description</th><th className="py-2 text-right">Hours</th><th className="py-2 text-right">Rate</th><th className="py-2 text-right">Labor</th><th className="py-2 text-right">Parts</th>
                  </tr>
                </thead>
                <tbody>
                  <Section title={`Package: ${a.PackageName}`} tests={b.tests.filter((t) => !t.IsAdditional)} replacements={b.replacements.filter((r) => !r.IsAdditional)} />
                  <Section title="Additional work, not part of the package" tests={b.tests.filter((t) => t.IsAdditional)} replacements={b.replacements.filter((r) => r.IsAdditional)} />
                </tbody>
              </table>

              <div className="mt-6 flex justify-end">
                <table className="w-72">
                  <tbody>
                    <tr><td className="py-1">Labor</td><td className="py-1 text-right num">{money(b.LaborTotal)}</td></tr>
                    <tr><td className="py-1">Parts</td><td className="py-1 text-right num">{money(b.PartsTotal)}</td></tr>
                    {additional > 0 && <tr className="text-sm text-muted"><td className="pb-2">Of which additional work</td><td className="pb-2 text-right num">{money(additional)}</td></tr>}
                    <tr className="border-t-2 border-ink"><td className="py-2 text-lg font-semibold">Total due</td><td className="figure pt-3 text-right">{money(b.Total)}</td></tr>
                  </tbody>
                </table>
              </div>

              {b.ServiceNotes && (
                <div className="mt-6 rounded-card border border-rule p-3">
                  <div className="mb-1 text-sm text-muted">Technician notes</div>
                  {b.ServiceNotes}
                </div>
              )}
              <p className="mt-8 text-center text-sm text-muted">Thank you for servicing your car with AutoCare.</p>
            </div>
          </Sheet>
        </>
      )}
    </>
  )
}
