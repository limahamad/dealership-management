// Service duration report: analyst question A6
import { Link } from 'react-router-dom'
import { api } from '../api'
import type { DurationRow } from '../api/types'
import { Breadcrumbs, PageHeader, Table, Header, Container, ColumnLayout, SpaceBetween, Stat, useApi } from '../components/ui'
import { dateTime, duration, hours } from '../lib/format'

export default function DurationReport() {
  const report = useApi(() => api.get<DurationRow[]>('/reports/service-durations'), [])
  const rows = report.data ?? []
  const avg = rows.length ? rows.reduce((s, r) => s + r.DurationHours, 0) / rows.length : 0
  const longest = rows.reduce<DurationRow | null>((m, r) => (r.DurationHours > (m?.DurationHours ?? -1) ? r : m), null)

  return (
    <SpaceBetween size="l">
      <div>
        <Breadcrumbs items={[{ text: 'Dashboard', href: '/' }, { text: 'Reports' }, { text: 'Service durations' }]} />
        <PageHeader title="Service durations" description="How long each service took, from car drop-off to car pick-up (analyst question A6)." />
      </div>
      <Container header={<Header>Summary</Header>}>
        <ColumnLayout columns={3} borders>
          <Stat label="Completed visits" value={rows.length} />
          <Stat label="Average time at dealer" value={duration(avg)} />
          <Stat label="Longest visit" value={longest ? duration(longest.DurationHours) : 'None yet'} sub={longest && `#${longest.AppointmentID}, ${longest.CustomerName}`} />
        </ColumnLayout>
      </Container>
      <Table
        header={<Header counter={rows.length}>Visits</Header>}
        loading={report.loading} items={report.data && rows} trackBy="AppointmentID" empty="No finished visits yet"
        columns={[
          { id: 'id', header: 'No.', cell: (r) => <Link className="num link" to={`/appointments/${r.AppointmentID}`}>#{r.AppointmentID}</Link>, sortValue: (r) => r.AppointmentID },
          { id: 'cust', header: 'Customer', cell: (r) => r.CustomerName, sortValue: (r) => r.CustomerName },
          { id: 'car', header: 'Vehicle', cell: (r) => r.VehicleLabel },
          { id: 'pkg', header: 'Package', cell: (r) => r.PackageName },
          { id: 'in', header: 'Drop-off', cell: (r) => dateTime(r.DropOffTime), sortValue: (r) => r.DropOffTime },
          { id: 'out', header: 'Pick-up', cell: (r) => dateTime(r.PickUpTime), sortValue: (r) => r.PickUpTime },
          { id: 'est', header: 'Estimated', align: 'right', cell: (r) => hours(r.EstimatedHours), sortValue: (r) => r.EstimatedHours },
          { id: 'dur', header: 'Actual duration', align: 'right', cell: (r) => <span className="font-semibold">{duration(r.DurationHours)}</span>, sortValue: (r) => r.DurationHours },
        ]}
      />
    </SpaceBetween>
  )
}
