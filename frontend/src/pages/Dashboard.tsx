import { Link } from 'react-router-dom'
import { api } from '../api'
import type { Appointment, Sale, Vehicle } from '../api/types'
import { useApp, ROLES } from '../app-context'
import type { Role } from '../app-context'
import { Header, PageHeader, Button, Table, AppointmentStatus, Stat, Radio, SpaceBetween, ErrorAlert, useApi } from '../components/ui'
import Plate from '../components/Plate'
import { dollars, time, todayISO, date, dateTime, longDay } from '../lib/format'

const QUICK: Record<Role, [string, string][]> = {
  sales: [['Sell a car', '/sales/new'], ['Browse inventory', '/inventory'], ['Find a customer', '/customers']],
  desk: [['Book an appointment', '/appointments/new'], ["Today's appointments", '/appointments'], ['Find a customer', '/customers']],
  tech: [['Open work orders', '/workorders'], ['Service packages', '/catalog']],
  manager: [['Sales statistics', '/reports/sales'], ['Customer report', '/reports/customers'], ['Service durations', '/reports/service-durations']],
}

const IN_SHOP = ['CheckedIn', 'InProgress', 'Ready']
const car = (a: Appointment) => <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">{a.VehicleLabel} <Plate number={a.LicensePlate} state={a.State} /></span>

export default function Dashboard() {
  const { role, setRole } = useApp()
  const today = todayISO()
  const all = useApi(() => api.get<Appointment[]>('/appointments'), [])
  const inv = useApi(() => api.get<Vehicle[]>('/inventory'), [])
  const sales = useApi(() => api.get<Sale[]>('/sales'), [])

  const appts = all.data ?? []
  const inShop = appts.filter((a) => IN_SHOP.includes(a.Status))
  const todays = appts.filter((a) => a.SlotDate === today)
  const upcoming = appts.filter((a) => a.SlotDate > today && a.Status === 'Scheduled').slice(0, 5)
  const list = todays.length ? todays : upcoming
  const year = today.slice(0, 4)
  const ytd = (sales.data ?? []).filter((s) => s.SaleDate.startsWith(year))
  const showSales = role === 'manager' || role === 'sales'

  return (
    <>
      <PageHeader title={longDay(today)}
        actions={QUICK[role].map(([t, h], i) => <Button key={h} href={h} variant={i === 0 ? 'primary' : 'normal'}>{t}</Button>)} />

      <div className="grid grid-cols-1 gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <SpaceBetween size="xl">
          <ErrorAlert error={all.error} />
          <Table
            header={<Header counter={all.data ? inShop.length : null}>Cars in the shop</Header>}
            loading={all.loading} items={all.data && inShop} trackBy="AppointmentID"
            empty="No cars here right now. They show up once the service desk checks them in."
            columns={[
              { id: 'car', header: 'Car', cell: car },
              { id: 'cust', header: 'Customer', cell: (a) => a.CustomerName },
              { id: 'in', header: 'Dropped off', cell: (a) => dateTime(a.DropOffTime) },
              { id: 'status', header: 'Status', cell: (a) => <AppointmentStatus status={a.Status} /> },
              { id: 'act', header: '', cell: (a) => <Link className="num link whitespace-nowrap" to={`/appointments/${a.AppointmentID}/workorder`}>Work order #{a.AppointmentID}</Link> },
            ]}
          />
          <Table
            header={<Header counter={all.data ? list.length : null} description={todays.length || !all.data ? undefined : 'Nothing is booked for today. These come next.'}
              actions={<Button href="/appointments/new">Book appointment</Button>}>{todays.length ? "Today's appointments" : 'Next appointments'}</Header>}
            loading={all.loading} items={all.data && list} trackBy="AppointmentID" empty="Nothing booked yet."
            columns={[
              { id: 'time', header: 'Time', cell: (a) => <span className="num whitespace-nowrap">{todays.length ? '' : `${date(a.SlotDate)}, `}{time(a.ScheduledTime)}</span> },
              { id: 'car', header: 'Car', cell: car },
              { id: 'cust', header: 'Customer', cell: (a) => a.CustomerName },
              { id: 'pkg', header: 'Package', cell: (a) => a.PackageName },
              { id: 'status', header: 'Status', cell: (a) => <AppointmentStatus status={a.Status} /> },
              { id: 'id', header: '', cell: (a) => <Link className="num link" to={`/appointments/${a.AppointmentID}`}>#{a.AppointmentID}</Link> },
            ]}
          />
        </SpaceBetween>

        <div className="flex flex-col gap-10">
          <section className="section">
            <div className="grid grid-cols-2 gap-x-6 gap-y-6">
              <Stat label="Cars on the lot" value={inv.data?.length ?? '…'} href="/inventory" />
              <Stat label="Ready for pickup" value={all.data ? appts.filter((a) => a.Status === 'Ready').length : '…'} href="/appointments?status=Ready" />
              {showSales && <>
                <Stat label={`Sold in ${year}`} value={sales.data ? ytd.length : '…'} href="/sales" />
                <Stat label="Sold, all time" value={sales.data?.length ?? '…'} href="/sales" />
                <Stat label={`Revenue, ${year}`} value={sales.data ? dollars(ytd.reduce((s, x) => s + x.SoldPrice, 0)) : '…'} />
                <Stat label={`Profit, ${year}`} value={sales.data ? dollars(ytd.reduce((s, x) => s + x.Profit, 0)) : '…'} href="/reports/sales" />
              </>}
            </div>
          </section>

          <section className="section">
            <Header description="The menu changes to match.">Your job today</Header>
            <div className="mt-3 border-t border-rule">
              {(Object.keys(ROLES) as Role[]).map((k) => (
                <button key={k} type="button" aria-pressed={role === k} onClick={() => setRole(k)}
                  className={`flex w-full items-start gap-2.5 border-b border-rule py-2.5 text-left active:translate-y-px ${role === k ? '' : 'hover:bg-paper-2'}`}>
                  <span className="mt-[3px]"><Radio checked={role === k} /></span>
                  <span><span className={role === k ? 'font-semibold' : ''}>{ROLES[k].label}</span><span className="block text-sm text-muted">{ROLES[k].description}</span></span>
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
    </>
  )
}
