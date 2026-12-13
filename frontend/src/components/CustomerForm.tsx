// "Add customer" modal, used by Customers, New sale and Book appointment (requirement S2)
import { useState } from 'react'
import { api } from '../api'
import type { Customer } from '../api/types'
import { Modal, Button, FormField, Input, ColumnLayout, Alert, SpaceBetween } from './ui'

type Form = Omit<Customer, 'CustomerID' | 'Address' | 'Phone' | 'Email'> & { Address: string; Phone: string; Email: string }
const EMPTY: Form = { FirstName: '', LastName: '', Phone: '', Email: '', Address: '' }

interface Props {
  visible: boolean
  onDismiss: () => void
  onCreated: (c: Customer) => void
}

export default function CustomerForm({ visible, onDismiss, onCreated }: Props) {
  const [form, setForm] = useState<Form>(EMPTY)
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const set = (k: keyof Form) => (v: string) => setForm((f) => ({ ...f, [k]: v }))

  const close = () => { setForm(EMPTY); setErrors({}); setServerError(null); onDismiss() }

  async function save() {
    const e: typeof errors = {}
    if (!form.FirstName.trim()) e.FirstName = 'Enter a first name'
    if (!form.LastName.trim()) e.LastName = 'Enter a last name'
    if (!/^\S+@\S+\.\S+$/.test(form.Email)) e.Email = 'Enter a valid email, like name@example.com'
    if (!/^\+?\d[\d ()-]{5,30}$/.test(form.Phone.trim())) e.Phone = 'Enter a phone number, like 973-555-0100'
    if (!form.Address.trim()) e.Address = 'Enter an address'
    setErrors(e)
    if (Object.keys(e).length) return
    setSaving(true); setServerError(null)
    try {
      onCreated(await api.post<Customer>('/customers', form))
      setForm(EMPTY)
    } catch (err) {
      setServerError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal visible={visible} onDismiss={close} header="New customer"
      footer={<><Button variant="link" onClick={close}>Cancel</Button><Button variant="primary" loading={saving} onClick={save}>Save customer</Button></>}>
      <SpaceBetween>
        {serverError && <Alert type="error">{serverError}</Alert>}
        <ColumnLayout columns={2}>
          <FormField label="First name" error={errors.FirstName}><Input value={form.FirstName} onChange={set('FirstName')} autoFocus /></FormField>
          <FormField label="Last name" error={errors.LastName}><Input value={form.LastName} onChange={set('LastName')} /></FormField>
          <FormField label="Phone" error={errors.Phone}><Input value={form.Phone} onChange={set('Phone')} placeholder="973-555-0100" /></FormField>
          <FormField label="Email" error={errors.Email}><Input value={form.Email} onChange={set('Email')} placeholder="name@example.com" /></FormField>
        </ColumnLayout>
        <FormField label="Address" error={errors.Address}><Input value={form.Address} onChange={set('Address')} placeholder="Street, city, state, ZIP" /></FormField>
      </SpaceBetween>
    </Modal>
  )
}
