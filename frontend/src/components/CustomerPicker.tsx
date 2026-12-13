// Search-and-select a customer, with "New customer" (requirement S2)
import { useEffect, useState } from 'react'
import { api, qs } from '../api'
import type { Customer } from '../api/types'
import CustomerForm from './CustomerForm'
import { Table, TextFilter, Button, Header, Radio, useApi } from './ui'

interface Props {
  selectedId?: number
  onSelect: (c: Customer) => void
  title?: string
  description?: string
}

export default function CustomerPicker({ selectedId, onSelect, title = 'Customer', description }: Props) {
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)
  useEffect(() => { const t = setTimeout(() => setQ(search), 200); return () => clearTimeout(t) }, [search])
  const list = useApi(() => api.get<Customer[]>(`/customers${qs({ search: q })}`), [q])

  return (
    <>
      <Table
        header={<Header description={description} counter={list.data?.length}
          actions={<Button icon="add" onClick={() => setAdding(true)}>New customer</Button>}>{title}</Header>}
        filter={<TextFilter value={search} onChange={setSearch} placeholder="Search by name, phone or email" />}
        loading={list.loading}
        items={list.data}
        trackBy="CustomerID"
        selectedId={selectedId}
        onRowClick={onSelect}
        empty="No match. Use “New customer” to add them."
        columns={[
          { id: 'sel', header: '', cell: (c) => <Radio checked={c.CustomerID === selectedId} /> },
          { id: 'name', header: 'Name', cell: (c) => <span className="font-semibold">{c.FirstName} {c.LastName}</span> },
          { id: 'phone', header: 'Phone', cell: (c) => <span className="num">{c.Phone}</span> },
          { id: 'email', header: 'Email', cell: (c) => c.Email },
        ]}
      />
      <CustomerForm visible={adding} onDismiss={() => setAdding(false)}
        onCreated={(c) => { setAdding(false); setSearch(''); list.reload(); onSelect(c) }} />
    </>
  )
}
