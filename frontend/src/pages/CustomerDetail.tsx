import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import type { Customer, OwnedVehicle, CustomerReportRow, Appointment, Sale } from '../api/types'
import { Breadcrumbs, PageHeader, Container, Header, ColumnLayout, KeyValue, Table, Button, AppointmentStatus, SpaceBetween, ErrorAlert, useApi } from '../components/ui'
import Plate from '../components/Plate'
import { money, date, time } from '../lib/format'

export default function CustomerDetail() {
  const { id = '' } = useParams()
  const c = useApi(() => api.get<Customer>(`/customers/${id}`), [id])
  const vehicles = useApi(() => api.get<OwnedVehicle[]>(`/customers/${id}/vehicles`), [id])
  const report = useApi(() => api.get<CustomerReportRow[]>('/reports/customers'), [])
  const appts = useApi(() => api.get<Appointment[]>(`/appointments?customer=${id}`), [id])
  const sales = useApi(() => api.get<Sale[]>(`/sales?customer=${id}`), [id])

  if (c.error) return <ErrorAlert error={c.error} />
  const cust = c.data
  const name = cust ? `${cust.FirstName} ${cust.LastName}` : '…'
  const stats = report.data?.find((r) => r.CustomerID === +id)

  return (
    <SpaceBetween size="l">
      <div>
        <Breadcrumbs items={[{ text: 'Dashboard', href: '/' }, { text: 'Customers', href: '/customers' }, { text: name }]} />
        <PageHeader title={name}
          actions={<><Button href={`/appointments/new?customer=${id}`}>Book service</Button><Button variant="primary" href={`/sales/new?customer=${id}`}>Sell a car</Button></>} />
      </div>

      <Container header={<Header>Contact</Header>}>
        <ColumnLayout columns={4} borders>
          <KeyValue label="Customer ID"><span className="num">{cust?.CustomerID}</span></KeyValue>
          <KeyValue label="Phone"><span className="num">{cust?.Phone}</span></KeyValue>
          <KeyValue label="Email">{cust?.Email && <a className="link" href={`mailto:${cust.Email}`}>{cust.Email}</a>}</KeyValue>
          <KeyValue label="Address">{cust?.Address}</KeyValue>
        </ColumnLayout>
      </Container>

      <Container header={<Header description="The analyst questions, answered for this customer">At a glance</Header>}>
        <ColumnLayout columns={4} borders>
          <KeyValue label="Last car bought">{stats?.LastPurchaseDate ? date(stats.LastPurchaseDate) : 'Never'}</KeyValue>
          <KeyValue label="Cars bought"><span className="num">{stats?.VehiclesPurchased}</span></KeyValue>
          <KeyValue label="Total spent"><span className="num">{stats && money(stats.TotalSpent)}</span></KeyValue>
          <KeyValue label="Last appointment booked">{stats?.LastAppointmentBooked ? date(stats.LastAppointmentBooked) : 'Never'}</KeyValue>
        </ColumnLayout>
      </Container>

      <Table
        header={<Header counter={vehicles.data?.length}>Cars</Header>}
        loading={vehicles.loading} items={vehicles.data} trackBy="VID" empty="No cars on file"
        columns={[
          { id: 'vid', header: 'VID', cell: (v) => <span className="num text-muted">{v.VID}</span> },
          { id: 'car', header: 'Vehicle', cell: (v) => <span className="font-semibold">{v.Label}</span> },
          { id: 'color', header: 'Color', cell: (v) => v.Color },
          { id: 'plate', header: 'Plate', cell: (v) => <Plate number={v.LicensePlate} state={v.State} /> },
          { id: 'miles', header: 'Mileage', align: 'right', cell: (v) => v.Mileage.toLocaleString() },
          { id: 'since', header: 'Owner since', cell: (v) => date(v.StartDate) },
        ]}
      />

      <Table
        header={<Header counter={sales.data?.length}>Purchases</Header>}
        loading={sales.loading} items={sales.data} trackBy={(s) => `${s.VID}-${s.PurchaseID}`} empty="Hasn't bought a car from us yet"
        columns={[
          { id: 'date', header: 'Sale date', cell: (s) => date(s.SaleDate) },
          { id: 'car', header: 'Vehicle', cell: (s) => s.Label },
          { id: 'buyers', header: 'Buyers', cell: (s) => s.Buyers },
          { id: 'price', header: 'Sold price', align: 'right', cell: (s) => money(s.SoldPrice) },
          { id: 'bill', header: '', cell: (s) => <Link className="link" to={`/sales/${s.VID}/${s.PurchaseID}/bill`}>Bill</Link> },
        ]}
      />

      <Table
        header={<Header counter={appts.data?.length}>Service visits</Header>}
        loading={appts.loading} items={appts.data} trackBy="AppointmentID" empty="No service appointments"
        columns={[
          { id: 'id', header: 'No.', cell: (a) => <Link className="num link" to={`/appointments/${a.AppointmentID}`}>#{a.AppointmentID}</Link> },
          { id: 'date', header: 'Date', cell: (a) => `${date(a.SlotDate)}, ${time(a.ScheduledTime)}` },
          { id: 'car', header: 'Vehicle', cell: (a) => a.VehicleLabel },
          { id: 'pkg', header: 'Package', cell: (a) => a.PackageName },
          { id: 'status', header: 'Status', cell: (a) => <AppointmentStatus status={a.Status} /> },
        ]}
      />
    </SpaceBetween>
  )
}
