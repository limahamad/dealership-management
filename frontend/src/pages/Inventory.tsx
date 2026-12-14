import { useState, useMemo } from 'react'
import { api, qs } from '../api'
import type { Vehicle, VehicleType } from '../api/types'
import { useApp } from '../app-context'
import InventoryCarForm from '../components/InventoryCarForm'
import { Breadcrumbs, PageHeader, Table, Header, Button, Select, useApi } from '../components/ui'
import { money } from '../lib/format'

const uniq = <T,>(xs: T[]) => [...new Set(xs)].sort()

export default function Inventory() {
  const { flash } = useApp()
  const [adding, setAdding] = useState(false)
  const [brand, setBrand] = useState('')
  const [model, setModel] = useState('')
  const [year, setYear] = useState('')
  const types = useApi(() => api.get<VehicleType[]>('/vehicle-types'), [])
  const list = useApi(() => api.get<Vehicle[]>(`/inventory${qs({ brand, model, year })}`), [brand, model, year])

  const t = types.data ?? []
  const brands = uniq(t.map((x) => x.Brand))
  const models = useMemo(() => uniq((types.data ?? []).filter((x) => !brand || x.Brand === brand).map((x) => x.Model)), [types.data, brand])
  const years = uniq(t.map((x) => x.ModelYear))
  const clearFilters = () => { setBrand(''); setModel(''); setYear('') }

  function onCreated(vid: number) {
    setAdding(false)
    types.reload()
    if (brand || model || year) clearFilters()
    else list.reload()
    flash({ header: `Vehicle #${vid} added to inventory.` })
  }

  return (
    <>
      <Breadcrumbs items={[{ text: 'Dashboard', href: '/' }, { text: 'Inventory' }]} />
      <PageHeader title="Inventory" description="Cars on the lot that are for sale. Choose “Sell” on a row to start a sale."
        actions={<>
          <Button href="/sales/new">New sale</Button>
          <Button variant="primary" icon="add" onClick={() => setAdding(true)}>Add car</Button>
        </>} />
      <Table
        header={<Header counter={list.data?.length}>On the lot</Header>}
        filter={
          <div className="flex flex-wrap items-center gap-2">
            <Select className="w-40" value={brand} onChange={(v) => { setBrand(v); setModel('') }} placeholder="Any brand" options={brands.map((b) => ({ value: b, label: b }))} />
            <Select className="w-40" value={model} onChange={setModel} placeholder="Any model" options={models.map((m) => ({ value: m, label: m }))} />
            <Select className="w-32" value={year} onChange={setYear} placeholder="Any year" options={years.map((y) => ({ value: y, label: String(y) }))} />
            {(brand || model || year) && <Button variant="link" onClick={clearFilters}>Clear</Button>}
          </div>
        }
        loading={list.loading}
        items={list.data}
        trackBy="VID"
        empty="No cars match these filters"
        columns={[
          { id: 'vid', header: 'VID', cell: (v) => <span className="num text-muted">{v.VID}</span>, sortValue: (v) => v.VID },
          { id: 'car', header: 'Vehicle', cell: (v) => <span className="font-semibold">{v.Label}</span>, sortValue: (v) => v.Label },
          { id: 'engine', header: 'Engine', cell: (v) => v.EngineType },
          { id: 'color', header: 'Color', cell: (v) => v.Color, sortValue: (v) => v.Color },
          { id: 'interior', header: 'Interior', cell: (v) => <span className="text-ink-2">{v.Interior}</span> },
          { id: 'miles', header: 'Miles', align: 'right', cell: (v) => v.Mileage.toLocaleString(), sortValue: (v) => v.Mileage },
          { id: 'cost', header: 'Dealer cost', align: 'right', cell: (v) => money(v.Cost), sortValue: (v) => v.Cost },
          { id: 'act', header: '', cell: (v) => <Button href={`/sales/new?vid=${v.VID}`}>Sell</Button> },
        ]}
      />
      {adding && <InventoryCarForm types={t} onDismiss={() => setAdding(false)} onCreated={onCreated} />}
    </>
  )
}
