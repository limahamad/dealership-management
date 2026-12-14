// Screen 14: service packages and what they contain (V4, V5)
import { useState } from 'react'
import { api } from '../api'
import type { PackageWithItems, PartFit, Replacement, Test } from '../api/types'
import { useApp } from '../app-context'
import ServiceCatalogForm from '../components/ServiceCatalogForm'
import ServicePackageForm from '../components/ServicePackageForm'
import { Breadcrumbs, PageHeader, Container, Header, ColumnLayout, Table, Badge, Button, ErrorAlert, SpaceBetween, Spinner, useApi } from '../components/ui'
import { money, hours } from '../lib/format'

const Sub = ({ children }: { children: string }) => <div className="mb-1 text-sm text-muted">{children}</div>

export default function Catalog() {
  const { role, flash } = useApp()
  const [adding, setAdding] = useState<'package' | 'test' | 'replacement' | null>(null)
  const packages = useApi(() => api.get<PackageWithItems[]>('/packages?include=items'), [])
  const repls = useApi(() => api.get<Replacement[]>('/replacements'), [])
  const tests = useApi(() => api.get<Test[]>('/tests'), [])
  const parts = useApi(() => api.get<PartFit[]>('/parts'), [])
  // One row per part, because each part has its own list of cars it fits
  const rows = (repls.data ?? []).flatMap((job): { key: string; job: Replacement; part: PartFit | null }[] => {
    const own = (parts.data ?? []).filter((p) => p.ReplacementID === job.ReplacementID)
    return own.length ? own.map((part) => ({ key: `${job.ReplacementID}-${part.PartID}`, job, part })) : [{ key: `${job.ReplacementID}`, job, part: null }]
  })

  return (
    <SpaceBetween size="l">
      <div>
        <Breadcrumbs items={[{ text: 'Dashboard', href: '/' }, { text: 'Service packages' }]} />
        <PageHeader title="Service packages" description="Maintenance packages by car age, with the tests, replacements and labor time each one includes."
          actions={role === 'manager' && <Button variant="primary" icon="add" disabled={tests.loading || repls.loading || !!tests.error || !!repls.error}
            onClick={() => setAdding('package')}>Add package</Button>} />
      </div>
      <ErrorAlert error={packages.error ?? tests.error ?? repls.error} />
      {packages.loading && <Spinner />}
      {(packages.data ?? []).map((p) => (
        <Container key={p.PackageID} header={<Header description={p.Description}>{p.PackageName} <Badge color="amber">Year {p.ServiceYear}</Badge></Header>}>
          <ColumnLayout columns={2} borders>
            <div>
              <Sub>Tests</Sub>
              {p.tests.map((t) => (
                <div key={t.TestID} className="flex justify-between gap-3 border-b border-rule py-1.5 last:border-0">
                  <span>{t.TestName} {!t.IsMandatory && <Badge>Optional</Badge>}</span>
                  <span className="num text-sm text-muted">{hours(t.LaborHours)} at {money(t.LaborRate)}/h</span>
                </div>
              ))}
            </div>
            <div>
              <Sub>Replacements</Sub>
              {p.replacements.map((r) => (
                <div key={r.ReplacementID} className="border-b border-rule py-1.5 last:border-0">
                  <div className="flex justify-between gap-3">
                    <span>{r.ReplacementName} {!r.IsMandatory && <Badge>Optional</Badge>}</span>
                    <span className="num text-sm text-muted">{hours(r.LaborHours)} at {money(r.LaborRate)}/h</span>
                  </div>
                  <div className="text-sm text-muted">{r.parts.map((x) => `${x.Quantity} × ${x.PartName}`).join(', ')}</div>
                </div>
              ))}
            </div>
          </ColumnLayout>
        </Container>
      ))}

      <Table header={<Header counter={tests.data?.length} actions={role === 'manager' &&
        <Button icon="add" onClick={() => setAdding('test')}>Add test</Button>}>All tests</Header>}
        loading={tests.loading} items={tests.data} trackBy="TestID"
        columns={[
          { id: 'name', header: 'Test', cell: (t) => t.TestName, sortValue: (t) => t.TestName },
          { id: 'h', header: 'Labor time', align: 'right', cell: (t) => hours(t.LaborHours) },
          { id: 'r', header: 'Labor rate', align: 'right', cell: (t) => `${money(t.LaborRate)}/h` },
        ]} />
      <Table header={<Header counter={repls.data?.length} description="A job can only be done on a car that all of its parts fit."
        actions={role === 'manager' && <Button icon="add" onClick={() => setAdding('replacement')}>Add replacement</Button>}>
        All replacements and parts</Header>}
        loading={repls.loading || parts.loading} items={repls.data && parts.data && rows} trackBy="key"
        columns={[
          { id: 'name', header: 'Replacement', cell: (r) => r.job.ReplacementName, sortValue: (r) => r.job.ReplacementName },
          { id: 'part', header: 'Part', cell: (r) => r.part ? <>{r.part.Quantity} × {r.part.PartName} <span className="num text-muted">@ {money(r.part.PriceCharged)}</span></> : <span className="text-muted">No parts listed</span>, sortValue: (r) => r.part?.PartName },
          { id: 'fits', header: 'Fits', cell: (r) => r.part?.Fits.length ? r.part.Fits.map((t) => <div key={t.TypeID}>{t.ModelYear} {t.Brand} {t.Model}</div>) : <span className="text-muted">No cars yet</span> },
          { id: 'h', header: 'Labor time', align: 'right', cell: (r) => hours(r.job.LaborTime) },
          { id: 'r', header: 'Labor rate', align: 'right', cell: (r) => `${money(r.job.LaborRate)}/h` },
        ]} />
      {role === 'manager' && adding === 'package' && <ServicePackageForm tests={tests.data ?? []} replacements={repls.data ?? []}
        onDismiss={() => setAdding(null)} onCreated={(pkg) => {
          setAdding(null)
          packages.reload()
          flash({ header: `Package ${pkg.PackageName} added.` })
        }} />}
      {role === 'manager' && (adding === 'test' || adding === 'replacement') && <ServiceCatalogForm kind={adding}
        onDismiss={() => setAdding(null)} onCreated={(name) => {
          setAdding(null)
          if (adding === 'test') tests.reload()
          else { repls.reload(); parts.reload() }
          flash({ header: `${name} added to the catalog.` })
        }} />}
    </SpaceBetween>
  )
}
