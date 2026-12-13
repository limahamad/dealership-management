// Screen 6: Book a service appointment (requirements V1-V4)
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api, qs } from '../api'
import type { Customer, OwnedVehicle, Vehicle, VehicleType, Slot, PackageWithItems, PackageSuggestion, Test, Replacement } from '../api/types'
import { useApp } from '../app-context'
import CustomerPicker from '../components/CustomerPicker'
import {
  Breadcrumbs, PageHeader, Container, Header, Button, FormField, Input, Select, ColumnLayout, KeyValue, Table,
  Alert, Checkbox, WizardSteps, SpaceBetween, Badge, Spinner, ChoiceCard, Radio, useApi,
} from '../components/ui'
import Plate from '../components/Plate'
import { money, date, time, hours, todayISO, addDays } from '../lib/format'

const STEPS = ['Choose customer', 'Choose vehicle', 'Pick a time', 'Choose service', 'Review and book']
type CarForm = { TypeID: string; Color: string; Interior: string; Mileage: string; LicensePlate: string; State: string }
const NEW_CAR: CarForm = { TypeID: '', Color: '', Interior: '', Mileage: '', LicensePlate: '', State: 'NJ' }

export default function BookAppointment() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { flash } = useApp()
  const [step, setStep] = useState(0)
  const [customer, setCustomer] = useState<Customer | null>(null)
  const [vehicle, setVehicle] = useState<Vehicle | null>(null)
  const [addingCar, setAddingCar] = useState(false)
  const [car, setCar] = useState(NEW_CAR)
  const [carErrors, setCarErrors] = useState<Partial<Record<keyof CarForm, string>>>({})
  const [day, setDay] = useState(addDays(todayISO(), 1))
  const [slot, setSlot] = useState<Slot | null>(null)
  const [packageId, setPackageId] = useState('')
  const [suggestion, setSuggestion] = useState<PackageSuggestion | null>(null)
  const [extraTests, setExtraTests] = useState<number[]>([])
  const [extraRepl, setExtraRepl] = useState<number[]>([])
  const [stepError, setStepError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const cid = params.get('customer')
    if (cid) api.get<Customer>(`/customers/${cid}`).then(setCustomer).catch(() => {})
  }, [params])

  const cid = customer?.CustomerID
  const vehicles = useApi(() => (cid ? api.get<OwnedVehicle[]>(`/customers/${cid}/vehicles`) : Promise.resolve([] as OwnedVehicle[])), [cid])
  const types = useApi(() => api.get<VehicleType[]>('/vehicle-types'), [])
  const slots = useApi(() => api.get<Slot[]>(`/timeslots${qs({ date: day })}`), [day])
  const upcoming = useApi(() => api.get<Slot[]>(`/timeslots?from=${todayISO()}&free=1`), [])
  const packages = useApi(() => api.get<PackageWithItems[]>('/packages?include=items'), [])
  const tests = useApi(() => api.get<Test[]>('/tests'), [])
  const repls = useApi(() => api.get<Replacement[]>(`/replacements${qs({ type: vehicle?.TypeID })}`), [vehicle?.TypeID])

  // Suggest a package from the car's age (V4)
  useEffect(() => {
    if (!vehicle || !slot) return
    api.get<PackageSuggestion | null>(`/packages/suggest?vid=${vehicle.VID}&date=${slot.SlotDate}`).then((s) => {
      setSuggestion(s)
      if (s) setPackageId((p) => p || String(s.PackageID))
    })
  }, [vehicle, slot])

  const pkg = packages.data?.find((p) => p.PackageID === +packageId)
  // Only packages whose required parts fit this car can be finished
  const fits = (p: PackageWithItems) => p.replacements.every((r) => !r.IsMandatory || repls.data?.some((x) => x.ReplacementID === r.ReplacementID))
  const inPkgTests = new Set(pkg?.tests.map((t) => t.TestID))
  const inPkgRepl = new Set(pkg?.replacements.map((r) => r.ReplacementID))
  const toggle = (list: number[], setList: (l: number[]) => void, id: number) => setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id])

  async function saveCar() {
    const e: typeof carErrors = {}
    if (!car.TypeID) e.TypeID = 'Choose the make, model and year'
    if (!car.LicensePlate.trim()) e.LicensePlate = 'Enter the license plate'
    if (!/^[A-Za-z]{2}$/.test(car.State)) e.State = 'Use the 2-letter state code'
    if (!car.Color.trim()) e.Color = 'Enter the color'
    if (!car.Interior.trim()) e.Interior = 'Enter the interior, like Black cloth'
    if (!/^\d+$/.test(car.Mileage)) e.Mileage = 'Enter the mileage as a whole number'
    setCarErrors(e)
    if (Object.keys(e).length) return
    try {
      const { VID } = await api.post<{ VID: number }>('/vehicles/owned', { ...car, CustomerID: cid })
      await vehicles.reload()
      const v = await api.get<Vehicle>(`/vehicles/${VID}`)
      setVehicle(v); setExtraRepl([]); setAddingCar(false); setCar(NEW_CAR); setStepError(null)
    } catch (err) {
      setStepError((err as Error).message)
    }
  }

  function validate(s: number): string | null {
    if (s === 0 && !customer) return 'Choose the customer, or add a new one.'
    if (s === 1 && !vehicle) return 'Choose the car to be serviced, or add the customer’s car.'
    if (s === 2 && !slot) return 'Choose a free time slot.'
    if (s === 3 && !pkg) return 'Choose a service package.'
    return null
  }
  const next = () => { const e = validate(step); setStepError(e); if (!e) setStep(step + 1) }

  async function submit() {
    if (!customer || !vehicle || !slot) return
    setSaving(true); setStepError(null)
    try {
      const { AppointmentID } = await api.post<{ AppointmentID: number }>('/appointments', {
        CustomerID: cid, VID: vehicle.VID, SlotID: slot.SlotID, PackageID: +packageId,
        ExtraTestIDs: extraTests.filter((id) => !inPkgTests.has(id)), ExtraReplacementIDs: extraRepl.filter((id) => !inPkgRepl.has(id)),
      })
      flash({ header: `Appointment #${AppointmentID} booked.`, content: `${customer.FirstName} ${customer.LastName}, ${date(slot.SlotDate)} at ${time(slot.ScheduledTime)}.` })
      navigate(`/appointments/${AppointmentID}`)
    } catch (err) {
      setStepError((err as Error).message); setSaving(false)
    }
  }

  const estHours = slot ? slot.EstimatedHours : null

  return (
    <>
      <Breadcrumbs items={[{ text: 'Dashboard', href: '/' }, { text: 'Appointments', href: '/appointments' }, { text: 'Book appointment' }]} />
      <WizardSteps steps={STEPS} active={step} onSelect={setStep} />
      <div>
        <div>
          <PageHeader title={STEPS[step]} description={[
            'Find the car owner. New customers can be added here.',
            'Pick the car to service. Cars bought elsewhere can be added too.',
            'Choose a free time. Each time shows how long the dealer expects the service to take.',
            'The package that matches the car’s age is pre-selected. Add any extra tests or repairs the customer asks for.',
            'Check the details and book.',
          ][step]} />
          <SpaceBetween size="l">
            {stepError && <Alert type="error">{stepError}</Alert>}

            {step === 0 && <CustomerPicker title="Car owner" selectedId={cid} onSelect={(c) => { setCustomer(c); setVehicle(null); setExtraRepl([]); setPackageId(''); setSuggestion(null) }} />}

            {step === 1 && (
              <>
                <Table
                  header={<Header counter={vehicles.data?.length} description={`Cars owned by ${customer?.FirstName} ${customer?.LastName}`}
                    actions={<Button icon="add" onClick={() => setAddingCar(true)}>Add a car not bought here</Button>}>Vehicles</Header>}
                  loading={vehicles.loading} items={vehicles.data} trackBy="VID" selectedId={vehicle?.VID}
                  onRowClick={(v) => { setVehicle(v); setExtraRepl([]); setPackageId(''); setSuggestion(null) }}
                  empty="This customer has no cars on file. Add their car."
                  columns={[
                    { id: 'sel', header: '', cell: (v) => <Radio checked={v.VID === vehicle?.VID} /> },
                    { id: 'car', header: 'Vehicle', cell: (v) => <span className="font-semibold">{v.Label}</span> },
                    { id: 'engine', header: 'Engine', cell: (v) => v.EngineType },
                    { id: 'color', header: 'Color', cell: (v) => v.Color },
                    { id: 'plate', header: 'Plate', cell: (v) => <Plate number={v.LicensePlate} state={v.State} /> },
                    { id: 'miles', header: 'Mileage', align: 'right', cell: (v) => v.Mileage.toLocaleString() },
                  ]}
                />
                {addingCar && (
                  <Container header={<Header description="For cars the dealer did not sell. The car is added to this customer.">Add a car</Header>}>
                    <SpaceBetween>
                      <ColumnLayout columns={3}>
                        <FormField label="Make, model and year" error={carErrors.TypeID}>
                          <Select value={car.TypeID} onChange={(v) => setCar({ ...car, TypeID: v })} placeholder="Choose…"
                            options={(types.data ?? []).map((t) => ({ value: t.TypeID, label: `${t.ModelYear} ${t.Brand} ${t.Model} (${t.EngineType})` }))} />
                        </FormField>
                        <FormField label="License plate" error={carErrors.LicensePlate}><Input value={car.LicensePlate} onChange={(v) => setCar({ ...car, LicensePlate: v.toUpperCase() })} /></FormField>
                        <FormField label="State" error={carErrors.State}><Input value={car.State} maxLength={2} onChange={(v) => setCar({ ...car, State: v.toUpperCase() })} /></FormField>
                        <FormField label="Color" error={carErrors.Color}><Input value={car.Color} onChange={(v) => setCar({ ...car, Color: v })} /></FormField>
                        <FormField label="Interior" error={carErrors.Interior}><Input value={car.Interior} onChange={(v) => setCar({ ...car, Interior: v })} /></FormField>
                        <FormField label="Mileage" error={carErrors.Mileage}><Input type="number" min="0" value={car.Mileage} onChange={(v) => setCar({ ...car, Mileage: v })} /></FormField>
                      </ColumnLayout>
                      <div className="flex justify-end gap-2">
                        <Button variant="link" onClick={() => setAddingCar(false)}>Cancel</Button>
                        <Button variant="primary" onClick={saveCar}>Add car</Button>
                      </div>
                    </SpaceBetween>
                  </Container>
                )}
              </>
            )}

            {step === 2 && (
              <>
                <Container header={<Header actions={
                  <div className="flex items-center gap-1">
                    <Button variant="link" icon="arrowLeft" title="Previous day" onClick={() => setDay(addDays(day, -1))} />
                    <Input type="date" value={day} onChange={setDay} className="w-44" />
                    <Button variant="link" icon="arrowRight" title="Next day" onClick={() => setDay(addDays(day, 1))} />
                  </div>}>Times on {date(day)}</Header>}>
                  {slots.loading ? <Spinner /> : !slots.data?.length ? (
                    <p className="text-muted">The shop has no time slots on this day. Pick another date or one of the next available times below.</p>
                  ) : (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {slots.data.map((s) => {
                        const sel = slot?.SlotID === s.SlotID
                        return (
                          <ChoiceCard key={s.SlotID} disabled={s.Booked} selected={sel} onClick={() => setSlot(s)} className="p-3">
                            <div className={`num text-base font-semibold ${s.Booked ? 'line-through' : ''}`}>{time(s.ScheduledTime)}</div>
                            <div className="text-sm text-muted">{s.Booked ? 'Booked' : `Est. ${hours(s.EstimatedHours)}`}</div>
                          </ChoiceCard>
                        )
                      })}
                    </div>
                  )}
                </Container>
                <Container header={<Header description="The soonest free times">Next available</Header>}>
                  <div className="flex flex-wrap gap-2">
                    {(upcoming.data ?? []).slice(0, 10).map((s) => (
                      <Button key={s.SlotID} variant={slot?.SlotID === s.SlotID ? 'primary' : 'normal'} onClick={() => { setDay(s.SlotDate); setSlot(s) }}>
                        {date(s.SlotDate)}, {time(s.ScheduledTime)}
                      </Button>
                    ))}
                  </div>
                </Container>
              </>
            )}

            {step === 3 && (
              <>
                {suggestion && (
                  <Alert type="info" header={`Suggested: ${suggestion.PackageName}`}>
                    The car is about {Math.max(0, suggestion.AgeYears).toFixed(1)} years old ({suggestion.Basis}), so this package is pre-selected. You can choose another one.
                  </Alert>
                )}
                <Container header={<Header>Service package</Header>}>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {(packages.data ?? []).map((p) => {
                      const sel = +packageId === p.PackageID
                      return (
                        <ChoiceCard key={p.PackageID} selected={sel} disabled={!fits(p)} onClick={() => setPackageId(String(p.PackageID))}>
                          <div className="flex items-center gap-2">
                            <Radio checked={sel} />
                            <span className="font-semibold">{p.PackageName}</span>
                            {suggestion?.PackageID === p.PackageID && <Badge color="amber">Suggested</Badge>}
                          </div>
                          <p className="mt-1 pl-[22px] text-sm text-muted">{p.Description}</p>
                          <p className="mt-1 pl-[22px] text-sm text-ink-2">{fits(p) ? `${p.tests.length} tests, ${p.replacements.length} replacements` : 'The parts in this package do not fit this car.'}</p>
                        </ChoiceCard>
                      )
                    })}
                  </div>
                </Container>
                {pkg && (
                  <Container header={<Header description="What the package includes, with labor time for each item">{pkg.PackageName}: contents</Header>}>
                    <ColumnLayout columns={2} borders>
                      <div>
                        <div className="mb-1 text-sm text-muted">Tests</div>
                        {pkg.tests.map((t) => (
                          <div key={t.TestID} className="flex justify-between border-b border-rule py-1.5 last:border-0">
                            <span>{t.TestName} {!t.IsMandatory && <Badge>Optional</Badge>}</span><span className="text-muted">{hours(t.LaborHours)}</span>
                          </div>
                        ))}
                      </div>
                      <div>
                        <div className="mb-1 text-sm text-muted">Parts replaced</div>
                        {pkg.replacements.map((r) => (
                          <div key={r.ReplacementID} className="flex justify-between border-b border-rule py-1.5 last:border-0">
                            <span>{r.ReplacementName} {!r.IsMandatory && <Badge>Optional</Badge>}</span><span className="text-muted">{hours(r.LaborHours)}</span>
                          </div>
                        ))}
                      </div>
                    </ColumnLayout>
                  </Container>
                )}
                <Container header={<Header description="Optional. Extra work the customer asked for when booking.">Extra services</Header>}>
                  <ColumnLayout columns={2} borders>
                    <SpaceBetween size="s">
                      <div className="font-semibold">Extra tests</div>
                      {(tests.data ?? []).filter((t) => !inPkgTests.has(t.TestID)).map((t) => (
                        <Checkbox key={t.TestID} checked={extraTests.includes(t.TestID)} onChange={() => toggle(extraTests, setExtraTests, t.TestID)}
                          description={`${hours(t.LaborHours)} at ${money(t.LaborRate)}/h`}>{t.TestName}</Checkbox>
                      ))}
                    </SpaceBetween>
                    <SpaceBetween size="s">
                      <div className="font-semibold">Extra replacements</div>
                      {(repls.data ?? []).filter((r) => !inPkgRepl.has(r.ReplacementID)).map((r) => (
                        <Checkbox key={r.ReplacementID} checked={extraRepl.includes(r.ReplacementID)} onChange={() => toggle(extraRepl, setExtraRepl, r.ReplacementID)}
                          description={`${hours(r.LaborTime)} labor + parts`}>{r.ReplacementName}</Checkbox>
                      ))}
                    </SpaceBetween>
                  </ColumnLayout>
                </Container>
              </>
            )}

            {step === 4 && (
              <>
                <Container header={<Header actions={<Button variant="link" onClick={() => setStep(0)}>Edit</Button>}>Customer and vehicle</Header>}>
                  <ColumnLayout columns={3}>
                    <KeyValue label="Customer">{customer?.FirstName} {customer?.LastName}</KeyValue>
                    <KeyValue label="Phone"><span className="num">{customer?.Phone}</span></KeyValue>
                    <KeyValue label="Vehicle">{vehicle?.Label} <Plate number={vehicle?.LicensePlate} state={vehicle?.State} /></KeyValue>
                  </ColumnLayout>
                </Container>
                <Container header={<Header actions={<Button variant="link" onClick={() => setStep(2)}>Edit</Button>}>Time</Header>}>
                  <ColumnLayout columns={3}>
                    <KeyValue label="Date">{slot && date(slot.SlotDate)}</KeyValue>
                    <KeyValue label="Drop-off time">{slot && time(slot.ScheduledTime)}</KeyValue>
                    <KeyValue label="Estimated service time">{hours(estHours)}</KeyValue>
                  </ColumnLayout>
                </Container>
                <Container header={<Header actions={<Button variant="link" onClick={() => setStep(3)}>Edit</Button>}>Service</Header>}>
                  <ColumnLayout columns={3}>
                    <KeyValue label="Package">{pkg?.PackageName}</KeyValue>
                    <KeyValue label="Extra tests">{extraTests.length ? extraTests.map((id) => tests.data?.find((t) => t.TestID === id)?.TestName).join(', ') : 'None'}</KeyValue>
                    <KeyValue label="Extra replacements">{extraRepl.length ? extraRepl.map((id) => repls.data?.find((r) => r.ReplacementID === id)?.ReplacementName).join(', ') : 'None'}</KeyValue>
                  </ColumnLayout>
                </Container>
              </>
            )}

            <div className="flex justify-end gap-2 border-t border-rule pt-4">
              <Button variant="link" href="/appointments">Cancel</Button>
              {step > 0 && <Button icon="arrowLeft" onClick={() => { setStepError(null); setStep(step - 1) }}>Back</Button>}
              {step < 4 ? <Button variant="primary" onClick={next}>Continue</Button>
                : <Button variant="primary" loading={saving} onClick={submit}>Book appointment</Button>}
            </div>
          </SpaceBetween>
        </div>
      </div>
    </>
  )
}
