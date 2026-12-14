import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { api } from '../api'
import type { VehicleType } from '../api/types'
import { Alert, Button, Checkbox, ColumnLayout, ErrorAlert, FormField, Input, Modal, SpaceBetween, Spinner, useApi } from './ui'

const DECIMAL = { type: 'number', min: 0, max: 9999999999.99, step: '0.01', required: true }
const newPart = (key: number) => ({ key, PartName: '', Quantity: '1', UnitPrice: '', PriceCharged: '' })

interface Props {
  kind: 'test' | 'replacement'
  onDismiss: () => void
  onCreated: (name: string) => void
}

export default function ServiceCatalogForm({ kind, onDismiss, onCreated }: Props) {
  const replacement = kind === 'replacement'
  const [name, setName] = useState('')
  const [laborHours, setLaborHours] = useState('')
  const [laborRate, setLaborRate] = useState('')
  const [parts, setParts] = useState(() => replacement ? [newPart(0)] : [])
  const nextPartKey = useRef(1)
  const [typeIds, setTypeIds] = useState<number[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const types = useApi(() => replacement ? api.get<VehicleType[]>('/vehicle-types') : Promise.resolve([]), [replacement])

  function updatePart(key: number, change: Partial<ReturnType<typeof newPart>>) {
    setParts((items) => items.map((part) => part.key === key ? { ...part, ...change } : part))
  }

  function addPart() {
    const part = newPart(nextPartKey.current++)
    setParts((items) => [...items, part])
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const label = name.trim()
    if (!label) {
      setError(replacement ? 'Enter a replacement name.' : 'Enter a test name.')
      return
    }
    if (replacement && (!typeIds.length || parts.some((part) => !part.PartName.trim()))) {
      setError('Enter a name for every part and select at least one compatible vehicle type.')
      return
    }

    setError(null)
    setSaving(true)
    try {
      if (replacement) {
        await api.post('/replacements', {
          ReplacementName: label, LaborTime: laborHours, LaborRate: laborRate, CompatibleTypeIDs: typeIds,
          Parts: parts.map(({ PartName, Quantity, UnitPrice, PriceCharged }) => ({
            PartName: PartName.trim(), Quantity: Number(Quantity), UnitPrice, PriceCharged,
          })),
        })
      } else {
        await api.post('/tests', { TestName: label, LaborHours: laborHours, LaborRate: laborRate })
      }
      onCreated(label)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal visible size={replacement ? 'large' : 'medium'} header={replacement ? 'Add replacement' : 'Add test'}
      onDismiss={() => { if (!saving) onDismiss() }}>
      <form onSubmit={save}>
        <SpaceBetween>
          {error && <Alert type="error">{error}</Alert>}
          <fieldset disabled={saving} className="m-0 min-w-0 border-0 p-0">
            <SpaceBetween>
              <FormField label={replacement ? 'Replacement name' : 'Test name'}>
                <Input name={replacement ? 'ReplacementName' : 'TestName'} value={name} onChange={setName} maxLength={120} required autoFocus />
              </FormField>
              <ColumnLayout columns={2}>
                <FormField label="Labor hours"><Input name="LaborHours" {...DECIMAL} value={laborHours} onChange={setLaborHours} /></FormField>
                <FormField label="Labor rate (USD/h)"><Input name="LaborRate" {...DECIMAL} value={laborRate} onChange={setLaborRate} /></FormField>
              </ColumnLayout>
              {replacement && <>
                <fieldset className="m-0 min-w-0 border-0 p-0">
                  <legend className="mb-2 font-semibold">Parts</legend>
                  {parts.map((part, index) => (
                    <div key={part.key} className="mb-3 rounded-card border border-rule p-3">
                      <ColumnLayout columns={2}>
                        <FormField label="Part name"><Input name={`PartName-${index}`} value={part.PartName} maxLength={120}
                          onChange={(PartName) => updatePart(part.key, { PartName })} required /></FormField>
                        <FormField label="Quantity"><Input name={`Quantity-${index}`} type="number" min={1} max={2147483647} step={1}
                          value={part.Quantity} onChange={(Quantity) => updatePart(part.key, { Quantity })} required /></FormField>
                        <FormField label="Unit cost (USD)"><Input name={`UnitPrice-${index}`} {...DECIMAL}
                          value={part.UnitPrice} onChange={(UnitPrice) => updatePart(part.key, { UnitPrice })} /></FormField>
                        <FormField label="Customer price per unit (USD)"><Input name={`PriceCharged-${index}`} {...DECIMAL}
                          value={part.PriceCharged} onChange={(PriceCharged) => updatePart(part.key, { PriceCharged })} /></FormField>
                      </ColumnLayout>
                      {parts.length > 1 && <Button variant="link" onClick={() => setParts((items) => items.filter((item) => item.key !== part.key))}>Remove part</Button>}
                    </div>
                  ))}
                  <Button icon="add" onClick={addPart}>Add another part</Button>
                </fieldset>
                <fieldset className="m-0 min-w-0 border-0 p-0">
                  <legend className="mb-1 font-semibold">Compatible vehicles</legend>
                  <p className="mb-2 text-sm text-muted">Select the vehicle types that fit every part in this job.</p>
                  <ErrorAlert error={types.error} />
                  {types.loading ? <Spinner /> : <div className="max-h-40 space-y-2 overflow-y-auto">
                    {types.data?.length === 0 && <p className="text-sm text-muted">Add a vehicle type before creating this job.</p>}
                    {(types.data ?? []).map((type) => <Checkbox key={type.TypeID} checked={typeIds.includes(type.TypeID)}
                      onChange={(checked) => setTypeIds((ids) => checked ? [...ids, type.TypeID] : ids.filter((id) => id !== type.TypeID))}>
                      {type.ModelYear} {type.Brand} {type.Model} {type.EngineType && `(${type.EngineType})`}
                    </Checkbox>)}
                  </div>}
                </fieldset>
              </>}
            </SpaceBetween>
          </fieldset>
          <div className="flex justify-end gap-2">
            <Button variant="link" disabled={saving} onClick={onDismiss}>Cancel</Button>
            <Button type="submit" variant="primary" loading={saving} disabled={replacement && !types.data?.length}>
              {replacement ? 'Save replacement' : 'Save test'}
            </Button>
          </div>
        </SpaceBetween>
      </form>
    </Modal>
  )
}
