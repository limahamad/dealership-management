import { useState } from 'react'
import type { FormEvent } from 'react'
import { api } from '../api'
import type { Replacement, ServicePackage, Test } from '../api/types'
import { Alert, Button, Checkbox, ColumnLayout, FormField, Input, Modal, SpaceBetween, Textarea } from './ui'

type TestChoice = { TestID: number; IsMandatory: boolean }
type ReplacementChoice = { ReplacementID: number; IsMandatory: boolean; LaborHours: string; LaborRate: string }

interface Props {
  tests: Test[]
  replacements: Replacement[]
  onDismiss: () => void
  onCreated: (pkg: ServicePackage) => void
}

function withChoice<T>(current: Map<number, T>, id: number, value?: T) {
  const next = new Map(current)
  if (value === undefined) next.delete(id)
  else next.set(id, value)
  return next
}

export default function ServicePackageForm({ tests, replacements, onDismiss, onCreated }: Props) {
  const [name, setName] = useState('')
  const [year, setYear] = useState('')
  const [description, setDescription] = useState('')
  const [testChoices, setTestChoices] = useState(() => new Map<number, TestChoice>())
  const [replacementChoices, setReplacementChoices] = useState(() => new Map<number, ReplacementChoice>())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    if (!name.trim()) {
      setError('Enter a package name.')
      return
    }
    if (!testChoices.size && !replacementChoices.size) {
      setError('Choose at least one test or replacement job.')
      return
    }

    setError(null)
    setSaving(true)
    try {
      const pkg = await api.post<ServicePackage>('/packages', {
        PackageName: name.trim(), ServiceYear: Number(year), Description: description.trim() || null,
        Tests: [...testChoices.values()], Replacements: [...replacementChoices.values()],
      })
      onCreated(pkg)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal visible size="large" header="Add service package" onDismiss={() => { if (!saving) onDismiss() }}>
      <form onSubmit={save}>
        <SpaceBetween>
          {error && <Alert type="error">{error}</Alert>}
          <fieldset disabled={saving} className="m-0 min-w-0 border-0 p-0">
            <SpaceBetween>
              <ColumnLayout columns={2}>
                <FormField label="Package name"><Input name="PackageName" value={name} onChange={setName} maxLength={120} required autoFocus /></FormField>
                <FormField label="Vehicle age (years)"><Input name="ServiceYear" type="number" min={0} max={2147483647} step={1} value={year} onChange={setYear} required /></FormField>
              </ColumnLayout>
              <FormField label="Description" secondary="Optional"><Textarea name="Description" value={description} onChange={setDescription} maxLength={2000} rows={2} /></FormField>
              <p className="text-sm text-muted">Choose at least one test or replacement. Uncheck Required for optional work.</p>
              <ColumnLayout columns={2} borders>
                <fieldset className="m-0 min-w-0 border-0 p-0">
                  <legend className="mb-2 font-semibold">Tests</legend>
                  <div className="max-h-64 overflow-y-auto pr-2">
                    {!tests.length && <p className="text-sm text-muted">No tests available.</p>}
                    {tests.map((test) => {
                      const id = test.TestID
                      const choice = testChoices.get(id)
                      return (
                        <div key={id} className="border-b border-rule py-2 last:border-b-0">
                          <Checkbox checked={!!choice} onChange={(selected) => setTestChoices((current) =>
                            withChoice(current, id, selected ? { TestID: id, IsMandatory: true } : undefined))}>{test.TestName}</Checkbox>
                          {choice && <div className="ml-6 mt-2 text-sm">
                            <Checkbox checked={choice.IsMandatory} onChange={(required) => setTestChoices((current) =>
                              withChoice(current, id, { ...choice, IsMandatory: required }))}>Required</Checkbox>
                          </div>}
                        </div>
                      )
                    })}
                  </div>
                </fieldset>
                <fieldset className="m-0 min-w-0 border-0 p-0">
                  <legend className="mb-2 font-semibold">Replacement jobs</legend>
                  <div className="max-h-64 overflow-y-auto pr-2">
                    {!replacements.length && <p className="text-sm text-muted">No replacement jobs available.</p>}
                    {replacements.map((replacement) => {
                      const id = replacement.ReplacementID
                      const choice = replacementChoices.get(id)
                      const update = (change: Partial<ReplacementChoice>) => {
                        if (choice) setReplacementChoices((current) => withChoice(current, id, { ...choice, ...change }))
                      }
                      return (
                        <div key={id} className="border-b border-rule py-2 last:border-b-0">
                          <Checkbox checked={!!choice} onChange={(selected) => setReplacementChoices((current) =>
                            withChoice(current, id, selected ? { ReplacementID: id, IsMandatory: true,
                              LaborHours: String(replacement.LaborTime), LaborRate: String(replacement.LaborRate) } : undefined))}>
                            {replacement.ReplacementName}
                          </Checkbox>
                          {choice && <div className="ml-6 mt-2 space-y-2 text-sm">
                            <Checkbox checked={choice.IsMandatory} onChange={(required) => update({ IsMandatory: required })}>Required</Checkbox>
                            <ColumnLayout columns={2}>
                              <FormField label="Labor hours"><Input name={`hours-${id}`} type="number" min={0} max={9999999999.99} step="0.01"
                                value={choice.LaborHours} onChange={(value) => update({ LaborHours: value })} required /></FormField>
                              <FormField label="Labor rate (USD/h)"><Input name={`rate-${id}`} type="number" min={0} max={9999999999.99} step="0.01"
                                value={choice.LaborRate} onChange={(value) => update({ LaborRate: value })} required /></FormField>
                            </ColumnLayout>
                          </div>}
                        </div>
                      )
                    })}
                  </div>
                </fieldset>
              </ColumnLayout>
            </SpaceBetween>
          </fieldset>
          <div className="flex justify-end gap-2">
            <Button variant="link" onClick={onDismiss} disabled={saving}>Cancel</Button>
            <Button type="submit" variant="primary" loading={saving}>Save package</Button>
          </div>
        </SpaceBetween>
      </form>
    </Modal>
  )
}
