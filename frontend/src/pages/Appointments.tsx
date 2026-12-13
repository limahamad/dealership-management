// Screen 7: appointments for a day
import { Link, useSearchParams } from 'react-router-dom'
import { api, qs } from '../api'
import type { Appointment, Status } from '../api/types'
import { useApptActions } from '../components/ApptActions'
import { Breadcrumbs, PageHeader, Table, Header, Button, Input, Select, SegmentedControl, AppointmentStatus, useApi } from '../components/ui'
import Plate from '../components/Plate'
import type { Column } from '../components/ui'
import { time, date, todayISO, addDays, hours } from '../lib/format'

const STATUSES: [Status, string][] = [['Scheduled', 'Scheduled'], ['CheckedIn', 'Checked in'], ['InProgress', 'In service'], ['Ready', 'Ready for pickup'], ['Completed', 'Picked up'], ['Cancelled', 'Cancelled']]

export default function Appointments() {
  const [params, setParams] = useSearchParams()
  const status = params.get('status') || ''
  const view = params.get('view') || (status ? 'all' : 'day')
  const day = params.get('date') || todayISO()
  const update = (p: Record<string, string>) => setParams(Object.fromEntries(Object.entries({ view, date: day, status, ...p }).filter(([, v]) => v)))

  const list = useApi(() => api.get<Appointment[]>(`/appointments${qs({ date: view === 'day' ? day : '', status })}`), [view, day, status])
  const { buttons, modal } = useApptActions(list.reload)

  return (
    <>
      <Breadcrumbs items={[{ text: 'Dashboard', href: '/' }, { text: 'Appointments' }]} />
      <PageHeader title="Appointments" description="Check cars in when they arrive and check them out when the customer picks them up."
        actions={<Button variant="primary" href="/appointments/new">Book appointment</Button>} />
      <Table
        header={<Header counter={list.data?.length}>{view === 'day' ? `Appointments on ${date(day)}` : 'All appointments'}</Header>}
        filter={
          <div className="flex flex-wrap items-center gap-3">
            <SegmentedControl value={view as 'day' | 'all'} onChange={(v) => update({ view: v })} options={[{ value: 'day', label: 'One day' }, { value: 'all', label: 'All dates' }]} />
            {view === 'day' && (
              <div className="flex items-center gap-1">
                <Button variant="link" icon="arrowLeft" onClick={() => update({ date: addDays(day, -1) })} title="Previous day" />
                <Input type="date" value={day} onChange={(v) => update({ date: v })} className="w-44" />
                <Button variant="link" icon="arrowRight" onClick={() => update({ date: addDays(day, 1) })} title="Next day" />
                {day !== todayISO() && <Button variant="link" onClick={() => update({ date: todayISO() })}>Today</Button>}
              </div>
            )}
            <Select className="w-48" value={status} onChange={(v) => update({ status: v })} placeholder="Any status" options={STATUSES.map(([value, label]) => ({ value, label }))} />
          </div>
        }
        loading={list.loading}
        items={list.data}
        trackBy="AppointmentID"
        empty={view === 'day' ? 'No appointments on this day' : 'No appointments'}
        columns={([
          { id: 'id', header: 'No.', cell: (a) => <Link className="num link" to={`/appointments/${a.AppointmentID}`}>#{a.AppointmentID}</Link>, sortValue: (a) => a.AppointmentID },
          ...(view === 'all' ? [{ id: 'date', header: 'Date', cell: (a: Appointment) => date(a.SlotDate), sortValue: (a: Appointment) => a.SlotDate + a.ScheduledTime }] : []),
          { id: 'time', header: 'Time', cell: (a) => <span className="num">{time(a.ScheduledTime)}</span>, sortValue: (a) => a.ScheduledTime },
          { id: 'est', header: 'Est.', cell: (a) => hours(a.EstimatedHours) },
          { id: 'cust', header: 'Customer', cell: (a) => <Link className="link" to={`/customers/${a.CustomerID}`}>{a.CustomerName}</Link>, sortValue: (a) => a.CustomerName },
          { id: 'car', header: 'Vehicle', cell: (a) => <>{a.VehicleLabel}<div className="mt-1"><Plate number={a.LicensePlate} state={a.State} /></div></> },
          { id: 'pkg', header: 'Package', cell: (a) => a.PackageName },
          { id: 'status', header: 'Status', cell: (a) => <AppointmentStatus status={a.Status} />, sortValue: (a) => a.Status },
          { id: 'act', header: 'Actions', cell: (a) => <div className="-my-1.5 -ml-1.5 flex flex-wrap gap-1">{buttons(a, { compact: true })}</div> },
        ] as Column<Appointment>[])}
      />
      {modal}
    </>
  )
}

