// Screen 9: Technician work order (requirements V5, V6, V8)
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, qs } from '../api'
import type { DiagnosticResult, Replacement, Test, WorkOrder as WO, WorkOrderReplacement, WorkOrderTest } from '../api/types'
import { useApp } from '../app-context'
import {
  Breadcrumbs, PageHeader, Container, Header, ColumnLayout, KeyValue, AppointmentStatus, SpaceBetween, ErrorAlert,
  Button, Input, Select, Textarea, Alert, Badge, SourceBadge, RESULT_LABEL, Spinner, StatusIndicator, Label, useApi,
} from '../components/ui'
import Plate from '../components/Plate'
import { money, hours, dateTime } from '../lib/format'

// Segmented Pass / Pending / Fail picker. Pending means the result is not in yet.
const RESULTS: { value: DiagnosticResult; on: string }[] = [
  { value: 'Passed', on: 'bg-brand text-accent-ink' },
  { value: 'Pending', on: 'bg-amber-soft text-amber' },
  { value: 'Failed', on: 'bg-accent text-accent-ink' },
]

interface TestForm { DiagnosticResults: DiagnosticResult | ''; ActualLaborHours: string | number; ActualLaborRate: string | number; Notes: string }

function TestRow({ t, apptId, editable, onSaved }: { t: WorkOrderTest; apptId: string; editable: boolean; onSaved: () => void}) {
  const r = t.result
  const [form, setForm] = useState<TestForm>({
    DiagnosticResults: r?.DiagnosticResults ?? '',
    ActualLaborHours: r?.ActualLaborHours ?? t.LaborHours,
    ActualLaborRate: r?.ActualLaborRate ?? t.LaborRate,
    Notes: r?.Notes ?? '',
  })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const dirty = !r || form.DiagnosticResults !== r.DiagnosticResults || +form.ActualLaborHours !== r.ActualLaborHours || +form.ActualLaborRate !== r.ActualLaborRate || (form.Notes || '') !== (r.Notes || '')
  const set = (k: keyof TestForm) => (v: string) => setForm((f) => ({ ...f, [k]: v }))

  async function save() {
    if (!form.DiagnosticResults) { setErr('Choose Pass, Pending or Fail'); return }
    setBusy(true); setErr(null)
    try {
      await api.put(`/appointments/${apptId}/tests/${t.TestID}`, form)
      onSaved()
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  async function remove() {
    setErr(null)
    try { await api.del(`/appointments/${apptId}/extra/tests/${t.TestID}`); onSaved() } catch (e) { setErr((e as Error).message) }
  }

  const failed = (r?.DiagnosticResults ?? form.DiagnosticResults) === 'Failed'
  return (
    <div className="border-b border-rule py-4 last:border-b-0">
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1.4fr_auto_90px_90px_1.2fr_5.5rem]">
        <div>
          <div className="font-semibold">{t.TestName}</div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <SourceBadge source={t.Source} />
            {!t.IsMandatory && t.Source === 'Package' && <Badge>Optional</Badge>}
            <span className="text-sm text-muted">Book time {hours(t.LaborHours)}</span>
          </div>
        </div>
        <div>
          <Label>Result</Label>
          <div className="inline-flex overflow-hidden rounded-card border border-field bg-sheet">
            {RESULTS.map((o) => (
              <button key={o.value} type="button" disabled={!editable} onClick={() => set('DiagnosticResults')(o.value)}
                aria-pressed={form.DiagnosticResults === o.value}
                className={`min-h-[34px] px-3 outline-offset-[-3px] active:translate-y-px ${form.DiagnosticResults === o.value ? `${o.on} font-semibold` : editable ? 'hover:bg-paper-2' : 'opacity-55'}`}>{RESULT_LABEL[o.value]}</button>
            ))}
          </div>
        </div>
        <div><Label>Hours</Label><Input type="number" step="0.1" min="0" value={form.ActualLaborHours} onChange={set('ActualLaborHours')} disabled={!editable} /></div>
        <div><Label>Rate $/h</Label><Input type="number" step="5" min="0" value={form.ActualLaborRate} onChange={set('ActualLaborRate')} disabled={!editable} /></div>
        <div><Label>Notes</Label><Input value={form.Notes} onChange={set('Notes')} disabled={!editable} placeholder="e.g. Pads at 2mm" /></div>
        <div className="lg:pt-6">
          {editable && (dirty
            ? <Button loading={busy} onClick={save}>{r ? 'Update' : 'Save'}</Button>
            : <StatusIndicator type="success">Saved</StatusIndicator>)}
          {editable && !r && t.Source === 'Extra' && <Button variant="link" onClick={remove}>Remove</Button>}
          {!editable && r && <StatusIndicator type="success">Recorded</StatusIndicator>}
        </div>
      </div>
      {err && <div className="mt-2 text-accent">{err}</div>}
      {failed && r && t.repairsIfFailed.length > 0 && (
        <div className="mt-3">
          <Alert type="warning" header={`This test failed. Added to step 2: ${t.repairsIfFailed.join(', ')}.`}>The customer's summary shows the repair was added because of this test.</Alert>
        </div>
      )}
    </div>
  )
}

function ReplacementRow({ r, apptId, editable, onSaved }: { r: WorkOrderReplacement; apptId: string; editable: boolean; onSaved: () => void }) {
  const p = r.performed
  const [form, setForm] = useState<{ ActualLaborHours: string | number; ActualLaborRate: string | number }>({ ActualLaborHours: p?.ActualLaborHours ?? r.LaborHours, ActualLaborRate: p?.ActualLaborRate ?? r.LaborRate })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const dirty = p && (+form.ActualLaborHours !== p.ActualLaborHours || +form.ActualLaborRate !== p.ActualLaborRate)
  const partsTotal = r.parts.reduce((s, x) => s + x.Quantity * x.PriceCharged, 0)

  async function save() {
    setBusy(true); setErr(null)
    try {
      await api.put(`/appointments/${apptId}/replacements/${r.ReplacementID}`, form)
      onSaved()
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  /** Undo recorded work, or with "extra/" take added work off the plan again */
  async function remove(from = '') {
    setBusy(true); setErr(null)
    try { await api.del(`/appointments/${apptId}/${from}replacements/${r.ReplacementID}`); onSaved() } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <div className="border-b border-rule py-4 last:border-b-0">
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1.4fr_1.6fr_90px_90px_7.5rem]">
        <div>
          <div className="font-semibold">{r.ReplacementName}</div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <SourceBadge source={r.Source} because={r.AddedBecause} />
            {!r.IsMandatory && r.Source === 'Package' && <Badge>Optional</Badge>}
            <span className="text-sm text-muted">Book time {hours(r.LaborHours)}</span>
          </div>
        </div>
        <div>
          <Label>Parts for this car</Label>
          {r.parts.length ? r.parts.map((x) => (
            <div key={x.PartID} className="flex justify-between gap-2"><span>{x.Quantity} × {x.PartName}</span><span className="num text-ink-2">{money(x.Quantity * x.PriceCharged)}</span></div>
          )) : <span className="text-muted">No parts listed</span>}
          {!r.Fits && <div className="text-sm text-accent">These parts do not fit this car, so this job cannot be recorded.</div>}
          {r.parts.length > 1 && <div className="mt-0.5 flex justify-between border-t border-rule pt-0.5 font-semibold"><span>Parts</span><span className="num">{money(partsTotal)}</span></div>}
        </div>
        <div><Label>Hours</Label><Input type="number" step="0.1" min="0" value={form.ActualLaborHours} onChange={(v) => setForm({ ...form, ActualLaborHours: v })} disabled={!editable} /></div>
        <div><Label>Rate $/h</Label><Input type="number" step="5" min="0" value={form.ActualLaborRate} onChange={(v) => setForm({ ...form, ActualLaborRate: v })} disabled={!editable} /></div>
        <div className="flex flex-wrap items-center gap-2 lg:pt-6">
          {!p && editable && r.Fits && <Button loading={busy} onClick={save}>Mark done</Button>}
          {!p && !editable && <StatusIndicator type="pending">Not done</StatusIndicator>}
          {p && dirty && editable && <Button loading={busy} onClick={save}>Update</Button>}
          {p && !dirty && <StatusIndicator type="success">Done</StatusIndicator>}
          {p && editable && <Button variant="link" onClick={() => remove()}>Undo</Button>}
          {!p && editable && r.Source === 'Extra' && <Button variant="link" onClick={() => remove('extra/')}>Remove</Button>}
        </div>
      </div>
      {err && <div className="mt-2 text-accent">{err}</div>}
    </div>
  )
}

export default function WorkOrder() {
  const { id = '' } = useParams()
  const { flash } = useApp()
  const wo = useApi(() => api.get<WO>(`/appointments/${id}/workorder`), [id])
  const tests = useApi(() => api.get<Test[]>('/tests'), [])
  const typeId = wo.data?.vehicle.TypeID
  const repls = useApi(() => (typeId ? api.get<Replacement[]>(`/replacements${qs({ type: typeId })}`) : Promise.resolve([])), [typeId])
  const [addTest, setAddTest] = useState('')
  const [addRepl, setAddRepl] = useState('')
  const [notes, setNotes] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (wo.error) return <ErrorAlert error={wo.error} />
  if (!wo.data) return <Spinner />
  const { appointment: a, vehicle: v, customer: c, package: p } = wo.data
  const editable = ['CheckedIn', 'InProgress', 'Ready'].includes(a.Status)
  const noteText = notes ?? wo.data.ServiceNotes

  const doneTests = wo.data.tests.filter((t) => t.result)
  const doneRepl = wo.data.replacements.filter((r) => r.performed)
  const labor = doneTests.reduce((s, t) => s + t.result!.ActualLaborHours * t.result!.ActualLaborRate, 0)
    + doneRepl.reduce((s, r) => s + r.performed!.ActualLaborHours * r.performed!.ActualLaborRate, 0)
  const parts = doneRepl.reduce((s, r) => s + r.parts.reduce((x, pt) => x + pt.Quantity * pt.PriceCharged, 0), 0)

  async function addExtra(kind: 'tests' | 'replacements', body: object) {
    setError(null)
    try {
      await api.post(`/appointments/${id}/extra/${kind}`, body)
      setAddTest(''); setAddRepl(''); wo.reload()
    } catch (e) { setError((e as Error).message) }
  }
  async function saveNotes() {
    try { await api.put(`/appointments/${id}/notes`, { ServiceNotes: noteText }); setNotes(null); wo.reload(); flash({ header: 'Notes saved.' }) } catch (e) { setError((e as Error).message) }
  }
  const data = wo.data
  const testOptions = (tests.data ?? []).filter((t) => !data.tests.some((x) => x.TestID === t.TestID)).map((t) => ({ value: t.TestID, label: t.TestName }))
  const replOptions = (repls.data ?? []).filter((r) => !data.replacements.some((x) => x.ReplacementID === r.ReplacementID)).map((r) => ({ value: r.ReplacementID, label: r.ReplacementName }))

  return (
    <SpaceBetween size="l">
      <div>
        <Breadcrumbs items={[{ text: 'Dashboard', href: '/' }, { text: 'Work orders', href: '/workorders' }, { text: `#${id}` }]} />
        <PageHeader title={<>Work order <span className="num">#{id}</span></>} info={<AppointmentStatus status={a.Status} />}
          description={p.PackageName}
          actions={<>
            <Button href={`/appointments/${id}`}>Appointment</Button>
            {a.Status !== 'Scheduled' && a.Status !== 'Cancelled' && <Button href={`/appointments/${id}/bill`}>Service summary</Button>}
          </>} />
      </div>

      {a.Status === 'Scheduled' && <Alert type="info" header="This car has not been checked in yet.">The service desk checks the car in when it arrives. Then you can record work here.</Alert>}
      {a.Status === 'Ready' && <Alert type="success" header="All required work is recorded.">The service desk can check the car out. You can still change or add work until then.</Alert>}
      {a.Status === 'InProgress' && <Alert type="info" header="Left to do before pickup">{data.Outstanding.join(', ')}</Alert>}
      {error && <Alert type="error" onDismiss={() => setError(null)}>{error}</Alert>}

      {/* The docket: which car this is, whose it is, when it came in */}
      <section className="section flex flex-wrap items-center gap-x-10 gap-y-5">
        <Plate number={v.LicensePlate} state={v.State} size="large" />
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl">{v.Label}</h2>
          <div className="mt-3 grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
            <KeyValue label="Engine and tires">{v.EngineType}<div className="font-normal">{v.TireType}</div></KeyValue>
            <KeyValue label="Mileage"><span className="num">{v.Mileage.toLocaleString()}</span></KeyValue>
            <KeyValue label="Owner"><Link className="link" to={`/customers/${c.CustomerID}`}>{c.FirstName} {c.LastName}</Link></KeyValue>
            <KeyValue label="Dropped off">{dateTime(a.DropOffTime)}</KeyValue>
          </div>
        </div>
      </section>

      <Container disableContentPaddings header={<Header counter={`${doneTests.length} of ${wo.data.tests.length} done`} description="Record each test result. A failed test adds the repair it calls for to step 2.">Step 1: Tests</Header>}
        footer={editable && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">Add another test</span>
            <Select className="w-72" value={addTest} onChange={setAddTest} placeholder="Choose a test" options={testOptions} />
            <Button disabled={!addTest} icon="add" onClick={() => addExtra('tests', { TestID: +addTest })}>Add</Button>
          </div>
        )}>
        <div className="border-t border-rule">
          {wo.data.tests.map((t) => (
            <TestRow key={`${t.TestID}-${t.result?.DiagnosticResults}-${t.result?.ActualLaborHours}`} t={t} apptId={id} editable={editable} onSaved={wo.reload} />
          ))}
        </div>
      </Container>

      <Container disableContentPaddings header={<Header counter={`${doneRepl.length} of ${wo.data.replacements.length} done`} description="Work added on top of the package is marked, and shown separately on the customer's summary.">Step 2: Replacements</Header>}
        footer={editable && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">Add other work</span>
            <Select className="w-72" value={addRepl} onChange={setAddRepl} placeholder="Choose a replacement" options={replOptions} />
            <Button disabled={!addRepl} icon="add" onClick={() => addExtra('replacements', { ReplacementID: +addRepl })}>Add</Button>
          </div>
        )}>
        <div className="border-t border-rule">
          {wo.data.replacements.map((r) => (
            <ReplacementRow key={`${r.ReplacementID}-${!!r.performed}-${r.performed?.ActualLaborHours}`} r={r} apptId={id} editable={editable} onSaved={wo.reload} />
          ))}
        </div>
      </Container>

      <ColumnLayout columns={2}>
        <Container header={<Header description="Printed on the customer's bill">Step 3: Service notes</Header>}>
          <SpaceBetween size="s">
            <Textarea value={noteText} onChange={setNotes} rows={4} disabled={!editable} placeholder="What you found and what you did" />
            {editable && <div><Button disabled={notes == null} onClick={saveNotes}>Save notes</Button></div>}
          </SpaceBetween>
        </Container>
        <Container header={<Header description="Updates as work is recorded">Charges so far</Header>}>
          <table className="w-full">
            <tbody>
              <tr className="border-b border-rule"><td className="py-2">Labor</td><td className="py-2 text-right num">{money(labor)}</td></tr>
              <tr className="border-b border-rule"><td className="py-2">Parts</td><td className="py-2 text-right num">{money(parts)}</td></tr>
              <tr><td className="py-2 text-lg font-semibold">Total</td><td className="figure pt-3 text-right">{money(labor + parts)}</td></tr>
            </tbody>
          </table>
          {editable && <p className="mt-3 text-sm text-muted">Only work that has been recorded is charged.</p>}
        </Container>
      </ColumnLayout>
    </SpaceBetween>
  )
}
