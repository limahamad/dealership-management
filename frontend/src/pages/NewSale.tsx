// Application 1: Car sale (requirements S1-S4)
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import type { Customer, Vehicle } from '../api/types'
import { useApp } from '../app-context'
import CustomerPicker from '../components/CustomerPicker'
import {
  Breadcrumbs, PageHeader, Container, Header, Button, FormField, Input, ColumnLayout, KeyValue, Table,
  Alert, Checkbox, WizardSteps, SpaceBetween, Radio, useApi,
} from '../components/ui'
import Plate from '../components/Plate'
import { money, todayISO, date } from '../lib/format'

const STEPS = ['Buyer', 'Vehicle', 'Sale details', 'Review and confirm']
const HINTS = [
  'Find the customer. If they have never bought or serviced a car here, add them as a new customer.',
  'Pick the car from the inventory.',
  'Enter the price, the date, and the plate the car will be registered with.',
  'Check everything, then record the sale. The bill comes up next.',
]

interface SaleForm { SaleDate: string; SoldPrice: string; LicensePlate: string; State: string }
const name = (c: Customer | null) => (c ? `${c.FirstName} ${c.LastName}` : '')

export default function NewSale() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { flash } = useApp()
  const [step, setStep] = useState(0)
  const [buyer, setBuyer] = useState<Customer | null>(null)
  const [coBuyer, setCoBuyer] = useState<Customer | null>(null)
  const [hasCoBuyer, setHasCoBuyer] = useState(false)
  const [chosenVid, setChosenVid] = useState<number | null>(() => Number(params.get('vid')) || null)
  const [form, setForm] = useState<SaleForm>({ SaleDate: todayISO(), SoldPrice: '', LicensePlate: '', State: 'NJ' })
  const [errors, setErrors] = useState<Partial<Record<keyof SaleForm, string>>>({})
  const [stepError, setStepError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const inventory = useApi(() => api.get<Vehicle[]>('/inventory'), [])
  const vehicle = inventory.data?.find((v) => v.VID === chosenVid) ?? null

  // Pre-select the buyer from ?customer=
  useEffect(() => {
    const cid = params.get('customer')
    if (cid) api.get<Customer>(`/customers/${cid}`).then(setBuyer).catch(() => {})
  }, [params])

  const set = (k: keyof SaleForm) => (v: string) => setForm((f) => ({ ...f, [k]: v }))
  const price = Number(form.SoldPrice)
  const profit = vehicle?.Cost != null && price > 0 ? price - vehicle.Cost : null

  function validate(s: number): string | null {
    if (s === 0) {
      if (!buyer) return 'Choose the customer who is buying the car, or add a new customer.'
      if (hasCoBuyer && !coBuyer) return 'Choose the co-buyer, or untick “Add a co-buyer”.'
      if (hasCoBuyer && coBuyer?.CustomerID === buyer.CustomerID) return 'The co-buyer must be a different person.'
    }
    if (s === 1 && !vehicle) return 'Choose the car being sold.'
    if (s === 2) {
      const e: typeof errors = {}
      if (!form.SaleDate) e.SaleDate = 'Enter the sale date'
      if (!(price > 0)) e.SoldPrice = 'Enter the sold price in dollars'
      if (!form.LicensePlate.trim()) e.LicensePlate = 'Enter the license plate'
      if (!/^[A-Za-z]{2}$/.test(form.State)) e.State = 'Use the 2-letter state code, like NJ'
      setErrors(e)
      if (Object.keys(e).length) return 'Fix the fields marked in red.'
    }
    return null
  }
  const next = () => { const e = validate(step); setStepError(e); if (!e) setStep(step + 1) }

  async function submit() {
    if (!buyer || !vehicle) return
    setSaving(true); setStepError(null)
    try {
      const CustomerIDs = [buyer.CustomerID, ...(hasCoBuyer && coBuyer ? [coBuyer.CustomerID] : [])]
      const { VID, PurchaseID } = await api.post<{ VID: number; PurchaseID: number }>('/sales', { VID: vehicle.VID, CustomerIDs, ...form, SoldPrice: price })
      flash({ header: 'Sale recorded.', content: `${vehicle.Label} sold to ${name(buyer)}.` })
      navigate(`/sales/${VID}/${PurchaseID}/bill`)
    } catch (err) {
      setStepError((err as Error).message)
      setSaving(false)
    }
  }

  return (
    <>
      <Breadcrumbs items={[{ text: 'Dashboard', href: '/' }, { text: 'Inventory', href: '/inventory' }, { text: 'New sale' }]} />
      <PageHeader title="Sell a car" description={HINTS[step]} />
      <WizardSteps steps={STEPS} active={step} onSelect={setStep} />
      <div>
        <SpaceBetween size="l">
          {stepError && <Alert type="error">{stepError}</Alert>}

          {step === 0 && (
            <>
              <CustomerPicker title="Buyer" selectedId={buyer?.CustomerID} onSelect={setBuyer} />
              <Container>
                <Checkbox checked={hasCoBuyer} onChange={setHasCoBuyer} description="For example, a spouse who co-signs. Both names go on the bill.">Add a co-buyer</Checkbox>
              </Container>
              {hasCoBuyer && <CustomerPicker title="Co-buyer" selectedId={coBuyer?.CustomerID} onSelect={setCoBuyer} />}
            </>
          )}

          {step === 1 && (
            <Table
              header={<Header counter={inventory.data?.length}>On the lot</Header>}
              loading={inventory.loading} items={inventory.data} trackBy="VID"
              selectedId={chosenVid} onRowClick={(v) => setChosenVid(v.VID)} empty="No cars in inventory"
              columns={[
                { id: 'sel', header: '', cell: (v) => <Radio checked={v.VID === chosenVid} /> },
                { id: 'vid', header: 'VID', cell: (v) => <span className="num text-muted">{v.VID}</span> },
                { id: 'car', header: 'Vehicle', cell: (v) => <span className="font-semibold">{v.Label}</span>, sortValue: (v) => v.Label },
                { id: 'color', header: 'Color', cell: (v) => v.Color },
                { id: 'engine', header: 'Engine', cell: (v) => v.EngineType },
                { id: 'miles', header: 'Miles', align: 'right', cell: (v) => v.Mileage.toLocaleString() },
                { id: 'cost', header: 'Dealer cost', align: 'right', cell: (v) => money(v.Cost), sortValue: (v) => v.Cost },
              ]}
            />
          )}

          {step === 2 && (
            <Container header={<Header>Sale details</Header>}>
              <SpaceBetween size="l">
                <ColumnLayout columns={2}>
                  <FormField label="Sale date" error={errors.SaleDate}><Input type="date" value={form.SaleDate} onChange={set('SaleDate')} /></FormField>
                  <FormField label="Sold price (USD)" error={errors.SoldPrice} constraint={`What we paid for this car: ${money(vehicle?.Cost)}`}>
                    <Input type="number" min="0" step="100" value={form.SoldPrice} onChange={set('SoldPrice')} placeholder="e.g. 32500" />
                  </FormField>
                  <FormField label="License plate" error={errors.LicensePlate}><Input value={form.LicensePlate} onChange={(v) => set('LicensePlate')(v.toUpperCase())} placeholder="e.g. A12-BCD" /></FormField>
                  <FormField label="Registration state" error={errors.State}><Input value={form.State} maxLength={2} onChange={(v) => set('State')(v.toUpperCase())} /></FormField>
                </ColumnLayout>
                {profit != null && (
                  <Alert type={profit >= 0 ? 'info' : 'warning'} header={`Profit on this sale: ${money(profit)}`}>
                    {profit < 0 ? 'The price is below what we paid.' : 'Staff only. It is not printed on the customer’s bill.'}
                  </Alert>
                )}
              </SpaceBetween>
            </Container>
          )}

          {step === 3 && (
            <>
              <Container header={<Header actions={<Button variant="link" onClick={() => setStep(0)}>Edit</Button>}>Buyer</Header>}>
                <ColumnLayout columns={3}>
                  <KeyValue label="Buyer">{name(buyer)}</KeyValue>
                  <KeyValue label="Co-buyer">{hasCoBuyer ? name(coBuyer) : 'None'}</KeyValue>
                  <KeyValue label="Contact"><span className="num">{buyer?.Phone}</span>{buyer?.Email && <div>{buyer.Email}</div>}</KeyValue>
                </ColumnLayout>
              </Container>
              <Container header={<Header actions={<Button variant="link" onClick={() => setStep(1)}>Edit</Button>}>Vehicle</Header>}>
                <ColumnLayout columns={4}>
                  <KeyValue label="Vehicle">{vehicle?.Label}</KeyValue>
                  <KeyValue label="VID"><span className="num">{vehicle?.VID}</span></KeyValue>
                  <KeyValue label="Color">{vehicle?.Color}</KeyValue>
                  <KeyValue label="Dealer cost"><span className="num">{money(vehicle?.Cost)}</span></KeyValue>
                </ColumnLayout>
              </Container>
              <Container header={<Header actions={<Button variant="link" onClick={() => setStep(2)}>Edit</Button>}>Sale details</Header>}>
                <ColumnLayout columns={4}>
                  <KeyValue label="Sale date">{date(form.SaleDate)}</KeyValue>
                  <KeyValue label="Sold price"><span className="num">{money(price)}</span></KeyValue>
                  <KeyValue label="Plate"><Plate number={form.LicensePlate} state={form.State} /></KeyValue>
                  <KeyValue label="Profit"><span className="num">{money(profit)}</span></KeyValue>
                </ColumnLayout>
              </Container>
            </>
          )}

          <div className="flex justify-end gap-2 border-t border-rule pt-4">
            <Button variant="link" href="/inventory">Cancel</Button>
            {step > 0 && <Button icon="arrowLeft" onClick={() => { setStepError(null); setStep(step - 1) }}>Back</Button>}
            {step < 3 ? <Button variant="primary" onClick={next}>Continue</Button>
              : <Button variant="primary" loading={saving} onClick={submit}>Record sale</Button>}
          </div>
        </SpaceBetween>
      </div>
    </>
  )
}
