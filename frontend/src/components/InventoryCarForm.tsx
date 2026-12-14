import { useState } from 'react'
import type { FormEvent } from 'react'
import { api } from '../api'
import type { VehicleType } from '../api/types'
import { Alert, Button, ColumnLayout, FormField, Input, Modal, SpaceBetween } from './ui'

const EMPTY = { Brand: '', Model: '', ModelYear: '', Color: '', Interior: '', Mileage: '', Cost: '' }
const normalized = (value: string) => value.trim().toLowerCase()

interface Props {
  types: VehicleType[]
  onDismiss: () => void
  onCreated: (vid: number) => void
}

export default function InventoryCarForm({ types, onDismiss, onCreated }: Props) {
  const [form, setForm] = useState({ ...EMPTY, EngineType: null as string | null, TireType: null as string | null })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (key: keyof typeof form) => (value: string) => setForm((current) => ({ ...current, [key]: value }))
  const matches = types.filter((type) => type.ModelYear === Number(form.ModelYear)
    && normalized(type.Brand) === normalized(form.Brand) && normalized(type.Model) === normalized(form.Model))
  const match = matches.length === 1 ? matches[0] : null
  const engine = form.EngineType ?? match?.EngineType ?? ''
  const tires = form.TireType ?? match?.TireType ?? ''

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const Color = form.Color.trim()
    const Interior = form.Interior.trim()
    const VehicleType = {
      Brand: form.Brand.trim(), Model: form.Model.trim(), ModelYear: Number(form.ModelYear),
      EngineType: engine.trim(), TireType: tires.trim(),
    }
    if (!VehicleType.Brand || !VehicleType.Model || !VehicleType.EngineType || !VehicleType.TireType || !Color || !Interior) {
      setError('Fill in the make, model, engine type, tire type, color, and interior.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const { VID } = await api.post<{ VID: number }>('/inventory', {
        VehicleType, Color, Interior, Mileage: Number(form.Mileage), Cost: form.Cost,
      })
      onCreated(VID)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal visible header="Add car to inventory" onDismiss={() => { if (!saving) onDismiss() }}>
      <form onSubmit={save}>
        <SpaceBetween>
          {error && <Alert type="error">{error}</Alert>}
          <ColumnLayout columns={3}>
            <FormField label="Make"><Input name="Brand" value={form.Brand} onChange={set('Brand')} maxLength={80} required autoFocus disabled={saving} /></FormField>
            <FormField label="Model"><Input name="Model" value={form.Model} onChange={set('Model')} maxLength={80} required disabled={saving} /></FormField>
            <FormField label="Model year"><Input name="ModelYear" type="number" min={1886} max={2100} step={1} value={form.ModelYear} onChange={set('ModelYear')} required disabled={saving} /></FormField>
          </ColumnLayout>
          <ColumnLayout columns={2}>
            <FormField label="Engine type"><Input name="EngineType" value={engine} onChange={set('EngineType')} placeholder="e.g. Hybrid" maxLength={80} required disabled={saving} /></FormField>
            <FormField label="Tire type"><Input name="TireType" value={tires} onChange={set('TireType')} placeholder="e.g. 205/55 R16" maxLength={80} required disabled={saving} /></FormField>
            <FormField label="Color"><Input name="Color" value={form.Color} onChange={set('Color')} maxLength={80} required disabled={saving} /></FormField>
            <FormField label="Interior"><Input name="Interior" value={form.Interior} onChange={set('Interior')} maxLength={120} required disabled={saving} /></FormField>
            <FormField label="Mileage (mi)"><Input name="Mileage" type="number" min={0} max={2147483647} step={1} value={form.Mileage} onChange={set('Mileage')} required disabled={saving} /></FormField>
            <FormField label="Dealer cost (USD)"><Input name="Cost" type="number" min={0} max={9999999999.99} step="0.01" value={form.Cost} onChange={set('Cost')} required disabled={saving} /></FormField>
          </ColumnLayout>
          <div className="flex justify-end gap-2">
            <Button variant="link" disabled={saving} onClick={onDismiss}>Cancel</Button>
            <Button type="submit" variant="primary" loading={saving}>Add car</Button>
          </div>
        </SpaceBetween>
      </form>
    </Modal>
  )
}
