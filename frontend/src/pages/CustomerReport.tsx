// Customer CRM report: the analyst questions A1-A5 and A7
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import type { CustomerReportRow } from '../api/types'
import { Breadcrumbs, PageHeader, Table, Header, Button, TextFilter, Container, useApi } from '../components/ui'
import { money, date } from '../lib/format'

const QUESTIONS = [
  ['A1', 'How recently did each customer purchase a vehicle?', 'Last purchase'],
  ['A2', 'How many vehicles has each customer purchased?', 'Vehicles bought'],
  ['A3', 'How much has each customer spent on vehicle purchases?', 'Total spent'],
  ['A4', 'How much profit has each customer provided?', 'Total profit'],
  ['A5', 'How recently did each customer make a service appointment?', 'Last appointment booked'],
  ['A7', 'How can we contact a customer?', 'Phone, Email'],
]

function toCSV(rows: CustomerReportRow[]) {
  const cols: (keyof CustomerReportRow)[] = ['CustomerID', 'Name', 'Phone', 'Email', 'Address', 'LastPurchaseDate', 'VehiclesPurchased', 'TotalSpent', 'TotalProfit', 'LastAppointmentBooked', 'LastServiceDate']
  const esc = (v: unknown) => `"${String(v ?? '').replaceAll('"', '""')}"`
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n')
}

export default function CustomerReport() {
  const [filter, setFilter] = useState('')
  const report = useApi(() => api.get<CustomerReportRow[]>('/reports/customers'), [])
  const f = filter.toLowerCase()
  const items = (report.data ?? []).filter((r) => !f || `${r.Name} ${r.Phone} ${r.Email}`.toLowerCase().includes(f))

  function download() {
    const url = URL.createObjectURL(new Blob([toCSV(items)], { type: 'text/csv' }))
    Object.assign(document.createElement('a'), { href: url, download: 'customer-report.csv' }).click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <Breadcrumbs items={[{ text: 'Dashboard', href: '/' }, { text: 'Reports' }, { text: 'Customer report' }]} />
      <PageHeader title="Customer report" description="One row per customer, for marketing campaigns. Click a column heading to sort."
        actions={<Button onClick={download}>Download CSV</Button>} />
      <div className="mb-6">
        <Container header={<Header description="Each column answers one of these questions">Questions this report answers</Header>}>
          <div className="grid grid-cols-1 gap-x-8 gap-y-1.5 md:grid-cols-2">
            {QUESTIONS.map(([id, q, col]) => <div key={id}><span className="num mr-1 font-semibold">{id}</span> {q} <span className="text-muted">({col})</span></div>)}
          </div>
        </Container>
      </div>
      <Table
        header={<Header counter={items.length}>Customers</Header>}
        filter={<TextFilter value={filter} onChange={setFilter} placeholder="Find by name, phone or email" />}
        loading={report.loading} items={report.data && items} trackBy="CustomerID"
        columns={[
          { id: 'name', header: 'Customer', cell: (r) => <Link className="link font-semibold whitespace-nowrap" to={`/customers/${r.CustomerID}`}>{r.Name}</Link>, sortValue: (r) => r.Name },
          { id: 'contact', header: 'Contact (A7)', cell: (r) => <><span className="num">{r.Phone}</span><div className="text-sm text-muted">{r.Email}</div></> },
          { id: 'last', header: 'Last purchase (A1)', cell: (r) => r.LastPurchaseDate ? date(r.LastPurchaseDate) : <span className="text-muted">Never</span>, sortValue: (r) => r.LastPurchaseDate },
          { id: 'n', header: 'Vehicles bought (A2)', align: 'right', cell: (r) => r.VehiclesPurchased, sortValue: (r) => r.VehiclesPurchased },
          { id: 'spent', header: 'Total spent (A3)', align: 'right', cell: (r) => money(r.TotalSpent), sortValue: (r) => r.TotalSpent },
          { id: 'profit', header: 'Total profit (A4)', align: 'right', cell: (r) => money(r.TotalProfit), sortValue: (r) => r.TotalProfit },
          { id: 'appt', header: 'Last appt. booked (A5)', cell: (r) => r.LastAppointmentBooked ? date(r.LastAppointmentBooked) : <span className="text-muted">Never</span>, sortValue: (r) => r.LastAppointmentBooked },
        ]}
      />
    </>
  )
}
