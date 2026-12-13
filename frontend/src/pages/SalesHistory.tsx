import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import type { Sale } from '../api/types'
import { Breadcrumbs, PageHeader, Table, Header, Button, TextFilter, useApi } from '../components/ui'
import { money, date } from '../lib/format'

export default function SalesHistory() {
  const [filter, setFilter] = useState('')
  const list = useApi(() => api.get<Sale[]>('/sales'), [])
  const f = filter.toLowerCase()
  const items = (list.data ?? []).filter((s) => !f || `${s.Label} ${s.Buyers}`.toLowerCase().includes(f))

  return (
    <>
      <Breadcrumbs items={[{ text: 'Dashboard', href: '/' }, { text: 'Sales history' }]} />
      <PageHeader title="Sales history" description="Every car sold here. Open a bill number to reprint it."
        actions={<Button variant="primary" href="/sales/new">New sale</Button>} />
      <Table
        header={<Header counter={items.length}>Sales</Header>}
        filter={<TextFilter value={filter} onChange={setFilter} placeholder="Find by vehicle or buyer" />}
        loading={list.loading}
        items={list.data && items}
        trackBy={(s) => `${s.VID}-${s.PurchaseID}`}
        columns={[
          { id: 'bill', header: 'Bill no.', cell: (s) => <Link className="num link" to={`/sales/${s.VID}/${s.PurchaseID}/bill`}>{s.VID}-{s.PurchaseID}</Link> },
          { id: 'date', header: 'Sale date', cell: (s) => date(s.SaleDate), sortValue: (s) => s.SaleDate },
          { id: 'car', header: 'Vehicle', cell: (s) => s.Label, sortValue: (s) => s.Label },
          { id: 'buyers', header: 'Buyer(s)', cell: (s) => s.Buyers, sortValue: (s) => s.Buyers },
          { id: 'price', header: 'Sold for', align: 'right', cell: (s) => money(s.SoldPrice), sortValue: (s) => s.SoldPrice },
          { id: 'cost', header: 'Our cost', align: 'right', cell: (s) => <span className="text-ink-2">{money(s.DealerCost)}</span>, sortValue: (s) => s.DealerCost },
          { id: 'profit', header: 'Profit', align: 'right', cell: (s) => <span className={s.Profit < 0 ? 'text-accent' : 'font-semibold'}>{money(s.Profit)}</span>, sortValue: (s) => s.Profit },
        ]}
      />
    </>
  )
}
