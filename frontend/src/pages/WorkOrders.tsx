// Technician queue: cars checked in or in service
import { Link } from 'react-router-dom'
import { api } from '../api'
import type { Appointment } from '../api/types'
import { Breadcrumbs, PageHeader, Table, Header, Button, AppointmentStatus, useApi } from '../components/ui'
import Plate from '../components/Plate'
import { dateTime, date, time } from '../lib/format'

const IN_SHOP = ['CheckedIn', 'InProgress', 'Ready']

export default function WorkOrders() {
  const list = useApi(() => api.get<Appointment[]>('/appointments').then((xs) => xs.filter((a) => IN_SHOP.includes(a.Status))), [])
  return (
    <>
      <Breadcrumbs items={[{ text: 'Dashboard', href: '/' }, { text: 'Work orders' }]} />
      <PageHeader title="Work orders" description="Cars that are at the dealer. Open a work order to record tests and replacements." />
      <Table
        header={<Header counter={list.data?.length}>Cars in the shop</Header>}
        loading={list.loading} items={list.data} trackBy="AppointmentID"
        empty="No cars are checked in right now"
        columns={[
          { id: 'id', header: 'No.', cell: (a) => <Link className="num link" to={`/appointments/${a.AppointmentID}/workorder`}>#{a.AppointmentID}</Link> },
          { id: 'car', header: 'Vehicle', cell: (a) => <>{a.VehicleLabel}<div className="mt-1"><Plate number={a.LicensePlate} state={a.State} /></div></> },
          { id: 'cust', header: 'Customer', cell: (a) => a.CustomerName },
          { id: 'pkg', header: 'Package', cell: (a) => a.PackageName },
          { id: 'slot', header: 'Booked for', cell: (a) => `${date(a.SlotDate)}, ${time(a.ScheduledTime)}` },
          { id: 'in', header: 'Dropped off', cell: (a) => dateTime(a.DropOffTime), sortValue: (a) => a.DropOffTime },
          { id: 'status', header: 'Status', cell: (a) => <AppointmentStatus status={a.Status} /> },
          { id: 'act', header: '', cell: (a) => <Button href={`/appointments/${a.AppointmentID}/workorder`}>Open</Button> },
        ]}
      />
    </>
  )
}
