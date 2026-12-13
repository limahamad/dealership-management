import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, qs } from '../api'
import type { Customer } from '../api/types'
import { useApp } from '../app-context'
import CustomerForm from '../components/CustomerForm'
import { Breadcrumbs, PageHeader, Table, Header, Button, TextFilter, useApi } from '../components/ui'

export default function Customers() {
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)
  const { flash } = useApp()
  const navigate = useNavigate()
  useEffect(() => { const t = setTimeout(() => setQ(search), 200); return () => clearTimeout(t) }, [search])
  const list = useApi(() => api.get<Customer[]>(`/customers${qs({ search: q })}`), [q])

  return (
    <>
      <Breadcrumbs items={[{ text: 'Dashboard', href: '/' }, { text: 'Customers' }]} />
      <PageHeader title="Customers" description="Find a returning customer by name, phone or email, or add a new one."
        actions={<Button variant="primary" icon="add" onClick={() => setAdding(true)}>New customer</Button>} />
      <Table
        header={<Header counter={list.data?.length}>All customers</Header>}
        filter={<TextFilter value={search} onChange={setSearch} placeholder="Search by name, phone or email" countText={q && list.data ? `${list.data.length} matches` : null} />}
        loading={list.loading}
        items={list.data}
        trackBy="CustomerID"
        onRowClick={(c) => navigate(`/customers/${c.CustomerID}`)}
        empty={q ? 'No customers match. Check the spelling or add a new customer.' : 'No customers yet'}
        columns={[
          { id: 'id', header: 'ID', cell: (c) => <span className="num text-muted">{c.CustomerID}</span>, sortValue: (c) => c.CustomerID },
          { id: 'name', header: 'Name', cell: (c) => <Link to={`/customers/${c.CustomerID}`} className="link font-semibold">{c.FirstName} {c.LastName}</Link>, sortValue: (c) => `${c.LastName} ${c.FirstName}` },
          { id: 'phone', header: 'Phone', cell: (c) => <span className="num">{c.Phone}</span> },
          { id: 'email', header: 'Email', cell: (c) => c.Email },
          { id: 'addr', header: 'Address', cell: (c) => <span className="text-ink-2">{c.Address}</span> },
        ]}
      />
      <CustomerForm visible={adding} onDismiss={() => setAdding(false)}
        onCreated={(c) => { setAdding(false); flash({ header: `Customer ${c.FirstName} ${c.LastName} added.` }); navigate(`/customers/${c.CustomerID}`) }} />
    </>
  )
}
