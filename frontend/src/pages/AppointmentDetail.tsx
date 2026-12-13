import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import type { Status, WorkOrder } from '../api/types'
import { useApptActions } from '../components/ApptActions'
import { Breadcrumbs, PageHeader, Container, Header, ColumnLayout, KeyValue, AppointmentStatus, SpaceBetween, ErrorAlert, Table, TestResult, SourceBadge, WizardSteps, useApi } from '../components/ui'
import Plate from '../components/Plate'
import { date, time, dateTime, hours, duration, hoursBetween } from '../lib/format'

const FLOW: Status[] = ['Scheduled', 'CheckedIn', 'InProgress', 'Ready', 'Completed']
const FLOW_LABEL: Partial<Record<Status, string>> = { Scheduled: 'Booked', CheckedIn: 'Checked in', InProgress: 'In service', Ready: 'Ready for pickup', Completed: 'Picked up' }

export default function AppointmentDetail() {
  const { id = '' } = useParams()
  const wo = useApi(() => api.get<WorkOrder>(`/appointments/${id}/workorder`), [id])
  const { buttons, modal } = useApptActions(wo.reload)
  if (wo.error) return <ErrorAlert error={wo.error} />
  const a = wo.data?.appointment
  const v = wo.data?.vehicle
  const stage = a ? FLOW.indexOf(a.Status) : -1
  const dur = a?.DropOffTime && a?.PickUpTime ? hoursBetween(a.DropOffTime, a.PickUpTime) : null

  return (
    <SpaceBetween size="l">
      <div>
        <Breadcrumbs items={[{ text: 'Dashboard', href: '/' }, { text: 'Appointments', href: '/appointments' }, { text: `#${id}` }]} />
        <PageHeader title={<>Appointment <span className="num">#{id}</span></>} info={a && <AppointmentStatus status={a.Status} />} actions={a && buttons(a)} />
      </div>

      {a && a.Status !== 'Cancelled' && (
        <WizardSteps steps={FLOW.map((f) => FLOW_LABEL[f] ?? f)} active={stage} />
      )}

      <Container header={<Header>Details</Header>}>
        <ColumnLayout columns={4} borders>
          <SpaceBetween>
            <KeyValue label="Customer">{a && <Link className="link" to={`/customers/${a.CustomerID}`}>{a.CustomerName}</Link>}</KeyValue>
            <KeyValue label="Phone"><span className="num">{a?.Phone}</span></KeyValue>
          </SpaceBetween>
          <SpaceBetween>
            <KeyValue label="Vehicle">{v?.Label}</KeyValue>
            <KeyValue label="Plate">{v && <Plate number={v.LicensePlate} state={v.State} />}</KeyValue>
          </SpaceBetween>
          <SpaceBetween>
            <KeyValue label="Booked for">{a && `${date(a.SlotDate)}, ${time(a.ScheduledTime)}`}</KeyValue>
            <KeyValue label="Estimated time">{hours(a?.EstimatedHours)}</KeyValue>
            <KeyValue label="Booked on">{date(a?.BookingDate)}</KeyValue>
          </SpaceBetween>
          <SpaceBetween>
            <KeyValue label="Dropped off">{dateTime(a?.DropOffTime)}</KeyValue>
            <KeyValue label="Picked up">{dateTime(a?.PickUpTime)}</KeyValue>
            <KeyValue label="Time at dealer">{dur != null ? duration(dur) : null}</KeyValue>
          </SpaceBetween>
        </ColumnLayout>
      </Container>

      <Table
        header={<Header description={wo.data?.package.PackageName}>Tests</Header>}
        loading={wo.loading} items={wo.data?.tests} trackBy="TestID"
        columns={[
          { id: 'name', header: 'Test', cell: (t) => t.TestName },
          { id: 'src', header: 'Source', cell: (t) => <SourceBadge source={t.Source} /> },
          { id: 'est', header: 'Labor time', align: 'right', cell: (t) => hours(t.LaborHours) },
          { id: 'res', header: 'Result', cell: (t) => <TestResult result={t.result?.DiagnosticResults} /> },
        ]}
      />
      <Table
        header={<Header>Replacements</Header>}
        loading={wo.loading} items={wo.data?.replacements} trackBy="ReplacementID"
        columns={[
          { id: 'name', header: 'Replacement', cell: (r) => r.ReplacementName },
          { id: 'src', header: 'Source', cell: (r) => <SourceBadge source={r.Source} because={r.AddedBecause} /> },
          { id: 'est', header: 'Labor time', align: 'right', cell: (r) => hours(r.LaborHours) },
          { id: 'done', header: 'Done', cell: (r) => r.performed ? <span className="font-semibold">Done</span> : <span className="text-muted">Not yet</span> },
        ]}
      />
      {modal}
    </SpaceBetween>
  )
}
