// Sale bill (requirement S4)
import { useParams } from 'react-router-dom'
import { api } from '../api'
import type { SaleBill as Bill } from '../api/types'
import BillHeader from '../components/BillHeader'
import { Breadcrumbs, PageHeader, Button, Sheet, ErrorAlert, Spinner, useApi } from '../components/ui'
import { money, date } from '../lib/format'

export default function SaleBill() {
  const { vid = '', pid = '' } = useParams()
  const bill = useApi(() => api.get<Bill>(`/sales/${vid}/${pid}/bill`), [vid, pid])
  const b = bill.data
  const v = b?.vehicle

  return (
    <>
      <Breadcrumbs items={[{ text: 'Dashboard', href: '/' }, { text: 'Sales history', href: '/sales' }, { text: `Bill ${vid}-${pid}` }]} />
      <div className="no-print">
        <PageHeader title="Bill of sale" description="Print this and hand it to the customer."
          actions={<><Button href="/sales/new">Sell another car</Button><Button variant="primary" icon="print" onClick={() => window.print()}>Print</Button></>} />
      </div>
      <ErrorAlert error={bill.error} />
      {bill.loading && !b ? <Spinner /> : b && v && (
        <Sheet className="max-w-3xl">
          <div>
            <BillHeader title="Bill of sale" number={`${b.VID}-${b.PurchaseID}`} dateLabel="Sale date" dateValue={date(b.SaleDate)} />

            <div className="mt-6 grid gap-6 sm:grid-cols-2 print:grid-cols-2">
              <div>
                <div className="mb-1 text-sm text-muted">Sold to</div>
                {b.buyers.map((c) => (
                  <div key={c.CustomerID} className="mb-2">
                    <div className="font-semibold">{c.FirstName} {c.LastName}</div>
                    <div>{c.Address}</div>
                    <div className="text-ink-2"><span className="num">{c.Phone}</span>{c.Email && `, ${c.Email}`}</div>
                  </div>
                ))}
              </div>
              <div>
                <div className="mb-1 text-sm text-muted">Vehicle</div>
                <div className="font-semibold">{v.Label}</div>
                <table className="mt-1 text-sm">
                  <tbody>
                    {([['Vehicle ID', v.VID], ['Color', v.Color], ['Interior', v.Interior], ['Engine', v.EngineType], ['Tires', v.TireType], ['Mileage', v.Mileage.toLocaleString()], ['Plate', `${v.LicensePlate} (${v.State})`]] as const).map(([k, val]) => (
                      <tr key={k}><td className="pr-4 text-muted">{k}</td><td>{val}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <table className="mt-8 w-full">
              <thead><tr className="border-b-2 border-ink text-left"><th className="py-2 font-semibold">Description</th><th className="py-2 text-right font-semibold">Amount</th></tr></thead>
              <tbody>
                <tr className="border-b border-rule"><td className="py-3">{v.Label}, {v.Color} (VID {v.VID})</td><td className="num py-3 text-right">{money(b.SoldPrice)}</td></tr>
              </tbody>
              <tfoot><tr><td className="pt-3 text-right text-lg font-semibold">Total</td><td className="figure pt-4 text-right">{money(b.SoldPrice)}</td></tr></tfoot>
            </table>

            <div className="mt-16 grid grid-cols-2 gap-10 text-muted">
              <div className="border-t border-ink pt-1">Customer signature</div>
              <div className="border-t border-ink pt-1">Dealer representative</div>
            </div>
            <p className="mt-6 text-center text-sm text-muted">Thanks for buying with us. Bring it back for its 1-year service.</p>
          </div>
        </Sheet>
      )}
    </>
  )
}
