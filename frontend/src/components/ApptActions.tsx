// Status-driven actions for an appointment: check in (screen 8), cancel, work order, check out (screen 10)
import { useState } from 'react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import type { Appointment } from '../api/types'
import { useApp } from '../app-context'
import { Button, Modal, FormField, Input, Alert, SpaceBetween, KeyValue, ColumnLayout } from './ui'
import Plate from './Plate'
import { nowLocalInput, fromInput, time, date, dateTime } from '../lib/format'

type Kind = 'checkin' | 'cancel' | 'checkout'
const TITLES: Record<Kind, string> = { checkin: 'Check in car', cancel: 'Cancel appointment', checkout: 'Check out car' }
const CONFIRM: Record<Kind, string> = { checkin: 'Check in', cancel: 'Cancel appointment', checkout: 'Check out and print summary' }

export function useApptActions(onChanged?: () => void) {
  const [dialog, setDialog] = useState<{ kind: Kind; appt: Appointment } | null>(null)
  const [when, setWhen] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const { flash } = useApp()
  const navigate = useNavigate()

  const open = (kind: Kind, appt: Appointment) => { setDialog({ kind, appt }); setWhen(nowLocalInput()); setError(null) }
  const close = () => setDialog(null)

  async function confirm() {
    if (!dialog) return
    const { kind, appt } = dialog
    setBusy(true); setError(null)
    try {
      if (kind === 'checkin') {
        await api.post(`/appointments/${appt.AppointmentID}/checkin`, { DropOffTime: fromInput(when) })
        flash({ header: `Appointment #${appt.AppointmentID} checked in.`, content: 'The technician can now open the work order.' })
      } else if (kind === 'cancel') {
        await api.post(`/appointments/${appt.AppointmentID}/cancel`)
        flash({ type: 'info', header: `Appointment #${appt.AppointmentID} cancelled.` })
      } else {
        await api.post(`/appointments/${appt.AppointmentID}/checkout`, { PickUpTime: fromInput(when) })
        flash({ header: `Car picked up. Print the service summary for ${appt.CustomerName}.` })
        navigate(`/appointments/${appt.AppointmentID}/bill`)
      }
      close(); onChanged?.()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const a = dialog?.appt
  const modal = (
    <Modal visible={!!dialog} onDismiss={close} header={dialog ? TITLES[dialog.kind] : ''} size="small"
      footer={dialog && <><Button variant="link" onClick={close}>Back</Button>
        <Button variant={dialog.kind === 'cancel' ? 'danger' : 'primary'} loading={busy} onClick={confirm}>{CONFIRM[dialog.kind]}</Button></>}>
      {a && dialog && (
        <SpaceBetween>
          {error && <Alert type="error">{error}</Alert>}
          <ColumnLayout columns={2}>
            <KeyValue label="Customer">{a.CustomerName}</KeyValue>
            <KeyValue label="Vehicle">{a.VehicleLabel} <Plate number={a.LicensePlate} state={a.State} /></KeyValue>
            <KeyValue label="Booked for">{date(a.SlotDate)}, {time(a.ScheduledTime)}</KeyValue>
            <KeyValue label="Package">{a.PackageName}</KeyValue>
            {dialog.kind === 'checkout' && <KeyValue label="Dropped off">{dateTime(a.DropOffTime)}</KeyValue>}
          </ColumnLayout>
          {dialog.kind === 'checkin' && <FormField label="Drop-off time" description="When the customer left the car. Defaults to now."><Input type="datetime-local" value={when} onChange={setWhen} /></FormField>}
          {dialog.kind === 'checkout' && <FormField label="Pick-up time" description="When the customer collects the car. Defaults to now."><Input type="datetime-local" value={when} onChange={setWhen} /></FormField>}
          {dialog.kind === 'cancel' && <p>The time slot becomes free for other customers. This cannot be undone.</p>}
        </SpaceBetween>
      )}
    </Modal>
  )

  function buttons(appt: Appointment, { compact = false } = {}): ReactNode {
    const id = appt.AppointmentID
    const main = compact ? 'link' : 'primary'
    const other = compact ? 'link' : 'normal'
    switch (appt.Status) {
      case 'Scheduled': return <><Button variant={main} onClick={() => open('checkin', appt)}>Check in</Button><Button variant="link" onClick={() => open('cancel', appt)}>Cancel</Button></>
      case 'CheckedIn':
      case 'InProgress': return <Button variant={main} href={`/appointments/${id}/workorder`}>Open work order</Button>
      case 'Ready': return <><Button variant={main} onClick={() => open('checkout', appt)}>Check out</Button><Button variant={other} href={`/appointments/${id}/workorder`}>Work order</Button></>
      case 'Completed': return <Button variant={other} icon={compact ? undefined : 'print'} href={`/appointments/${id}/bill`}>Service summary</Button>
      default: return null
    }
  }

  return { buttons, modal }
}
