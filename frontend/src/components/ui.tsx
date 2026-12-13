// Small component kit for the dealership console.
import { useEffect, useMemo, useState, useCallback } from 'react'
import type { ReactNode, InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { Link } from 'react-router-dom'
import type { Status, DiagnosticResult, Source } from '../api/types'

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

// ---------- data loading ----------
export interface ApiState<T> {
  data: T | null
  loading: boolean
  error: Error | null
  reload: () => Promise<void>
}

/** Run an API call on mount and whenever deps change. */
export function useApi<T>(fn: () => Promise<T>, deps: unknown[] = []): ApiState<T> {
  const [state, setState] = useState<Omit<ApiState<T>, 'reload'>>({ data: null, loading: true, error: null })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps)
  const reload = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: null }))
    return run().then(
      (data) => setState({ data, loading: false, error: null }),
      (error: Error) => setState({ data: null, loading: false, error }),
    )
  }, [run])
  useEffect(() => { reload() }, [reload])
  return { ...state, reload }
}

// ---------- icons ----------
const paths = {
  success: <path d="m3.5 8.5 3 3 6-7" />,
  info: <><path d="M8 7v5" /><path d="M8 4v.5" /></>,
  close: <path d="m4 4 8 8M12 4l-8 8" />,
  search: <><circle cx="7" cy="7" r="4.5" /><path d="m10.5 10.5 3.5 3.5" /></>,
  caretDown: <path d="m4.5 6.5 3.5 3.5 3.5-3.5" />,
  caretUp: <path d="m4.5 9.5 3.5-3.5 3.5 3.5" />,
  menu: <path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11" />,
  print: <><path d="M4.5 6V2h7v4" /><rect x="2" y="6" width="12" height="5.5" rx="1" /><path d="M4.5 9.5h7V14h-7z" /></>,
  add: <path d="M8 3v10M3 8h10" />,
  arrowLeft: <path d="M10 3.5 5.5 8l4.5 4.5" />,
  arrowRight: <path d="M6 3.5 10.5 8 6 12.5" />,
}
export type IconName = keyof typeof paths

export function Icon({ name, className = 'size-4' }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={cx('inline-block shrink-0', className)} aria-hidden>
      {paths[name]}
    </svg>
  )
}

// ---------- layout ----------
type Size = 'xs' | 's' | 'm' | 'l' | 'xl'
export function SpaceBetween({ size = 'm', direction = 'vertical', className, children }: { size?: Size; direction?: 'vertical' | 'horizontal'; className?: string; children: ReactNode }) {
  const gap = { xs: 'gap-1', s: 'gap-2', m: 'gap-4', l: 'gap-6', xl: 'gap-8' }[size]
  return <div className={cx('flex', direction === 'vertical' ? 'flex-col' : 'flex-row flex-wrap items-center', gap, className)}>{children}</div>
}

export function Breadcrumbs({ items }: { items: { text: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="no-print mb-2 flex flex-wrap items-center gap-x-1.5 text-sm text-muted">
      {items.map((it, i) => (
        <span key={i} className="flex items-center gap-1.5">
          {i > 0 && <span aria-hidden>/</span>}
          {it.href && i < items.length - 1 ? <Link to={it.href} className="link">{it.text}</Link> : <span>{it.text}</span>}
        </span>
      ))}
    </nav>
  )
}

export function PageHeader({ title, description, actions, info }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; info?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2"><h1>{title}</h1>{info}</div>
        {description && <div className="mt-1.5 max-w-[65ch] text-ink-2">{description}</div>}
      </div>
      {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

/** A page section: a light panel with a heading */
export function Container({ header, children, footer, className }: { header?: ReactNode; children?: ReactNode; footer?: ReactNode; className?: string; disableContentPaddings?: boolean }) {
  return (
    <section className={cx('section', className)}>
      {header && <div className="mb-4">{header}</div>}
      {children}
      {footer && <div className="mt-4">{footer}</div>}
    </section>
  )
}

/** A printed sheet: the bills */
export function Sheet({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx('frame print-area mx-auto p-6 sm:p-10', className)}>{children}</section>
}

export function Header({ children, counter, description, actions }: { children: ReactNode; counter?: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <div className="flex flex-wrap items-baseline gap-x-2.5">
          <h2>{children}</h2>
          {counter != null && <span className="num text-muted">{counter}</span>}
        </div>
        {description && <p className="mt-1 max-w-[65ch] text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function ColumnLayout({ columns = 3, children, borders }: { columns?: 1 | 2 | 3 | 4; children: ReactNode; borders?: boolean }) {
  const cols = { 1: 'md:grid-cols-1', 2: 'md:grid-cols-2', 3: 'md:grid-cols-3', 4: 'md:grid-cols-4' }[columns]
  return <div className={cx('grid grid-cols-1 gap-x-8 gap-y-5 [&>*]:min-w-0', cols, borders && 'md:gap-x-0 md:divide-x md:divide-rule md:[&>*]:px-6 md:[&>*:first-child]:pl-0')}>{children}</div>
}

/** Small label over a field or a fact */
export function Label({ children }: { children: ReactNode }) {
  return <div className="mb-1 text-sm text-muted">{children}</div>
}

export function KeyValue({ label, children }: { label: string; children?: ReactNode }) {
  return (
    <div>
      <div className="text-sm text-muted">{label}</div>
      <div className="font-semibold break-words">{children ?? <span className="font-normal text-muted">None</span>}</div>
    </div>
  )
}

/** Big figure for summary rows */
export function Stat({ label, value, href, sub }: { label: string; value: ReactNode; href?: string; sub?: ReactNode }) {
  const figure = <span className="figure block">{value}</span>
  return (
    <div>
      {href ? <Link to={href} className="block w-fit hover:text-brand active:text-ink-2">{figure}</Link> : figure}
      <div className="text-sm text-muted">{label}</div>
      {sub && <div className="text-sm text-muted">{sub}</div>}
    </div>
  )
}

// ---------- buttons ----------
type ButtonVariant = 'primary' | 'normal' | 'link' | 'inline' | 'danger'
interface ButtonProps {
  variant?: ButtonVariant
  icon?: IconName
  loading?: boolean
  disabled?: boolean
  href?: string
  onClick?: () => void
  type?: 'button' | 'submit'
  children?: ReactNode
  className?: string
  title?: string
}
export function Button({ variant = 'normal', icon, loading, disabled, href, onClick, type = 'button', children, className, title }: ButtonProps) {
  const base = 'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-card font-semibold whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-55 active:translate-y-px'
  const styles: Record<ButtonVariant, string> = {
    primary: 'border border-brand bg-brand px-4 text-accent-ink hover:bg-brand-dark',
    normal: 'border border-field bg-sheet px-3.5 hover:border-ink hover:bg-paper-2',
    link: 'px-1.5 link',
    inline: 'link',
    danger: 'border border-accent px-4 text-accent hover:bg-accent hover:text-accent-ink',
  }
  const content = <>{loading ? <Spinner /> : icon && <Icon name={icon} />}{children}</>
  if (href && !disabled) return <Link to={href} className={cx(base, styles[variant], className)} title={title}>{content}</Link>
  return (
    <button type={type} onClick={onClick} disabled={disabled || loading} className={cx(base, styles[variant], className)} title={title}>
      {content}
    </button>
  )
}

export function Spinner({ className = 'size-4' }: { className?: string }) {
  return <svg viewBox="0 0 16 16" aria-hidden className={cx('inline-block animate-spin motion-reduce:animate-none', className)} fill="none" stroke="currentColor" strokeWidth="2"><path d="M8 1.5A6.5 6.5 0 1 1 1.5 8" strokeLinecap="round" /></svg>
}

// ---------- status ----------
export type Tone = 'success' | 'error' | 'warning' | 'info' | 'pending' | 'stopped' | 'inprogress'
const toneStyle: Record<Tone, string> = {
  inprogress: 'bg-amber-soft px-2 font-semibold text-amber',
  success: 'bg-brand-soft px-2 font-semibold text-brand-dark',
  error: 'bg-accent-soft px-2 font-semibold text-accent',
  warning: 'bg-amber-soft px-2 font-semibold text-amber',
  info: 'bg-paper-3 px-2',
  pending: 'text-ink-2',
  stopped: 'text-muted',
}
/** Tinted when somebody has to act, plain when there is nothing to do */
export function StatusIndicator({ type = 'info', children }: { type?: Tone; children: ReactNode }) {
  return <span className={cx('inline-block rounded-pill text-sm leading-6 whitespace-nowrap', toneStyle[type])}>{children}</span>
}

const apptStatus: Record<Status, [Tone, string]> = {
  Scheduled: ['pending', 'Scheduled'],
  CheckedIn: ['info', 'Checked in'],
  InProgress: ['inprogress', 'In service'],
  Ready: ['success', 'Ready for pickup'],
  Completed: ['stopped', 'Picked up'],
  Cancelled: ['stopped', 'Cancelled'],
}
export function AppointmentStatus({ status }: { status: Status }) {
  const [type, label] = apptStatus[status]
  return <StatusIndicator type={type}>{label}</StatusIndicator>
}

export const RESULT_LABEL: Record<DiagnosticResult, string> = { Passed: 'Pass', Failed: 'Fail', Pending: 'Pending' }
const resultType: Record<DiagnosticResult, Tone> = { Passed: 'success', Failed: 'error', Pending: 'warning' }
export function TestResult({ result }: { result?: DiagnosticResult | null }) {
  if (!result) return <StatusIndicator type="pending">Not done</StatusIndicator>
  return <StatusIndicator type={resultType[result]}>{RESULT_LABEL[result]}</StatusIndicator>
}

type BadgeColor = 'grey' | 'blue' | 'green' | 'red' | 'amber'
/** A word in the margin. Coloured badges are the ones worth noticing, so they print bold. */
export function Badge({ color = 'grey', children }: { color?: BadgeColor; children: ReactNode }) {
  return <span className={cx('font-body text-sm whitespace-nowrap', color === 'grey' ? 'text-muted' : color === 'red' ? 'font-semibold text-accent' : 'font-semibold text-brand-dark')}>{children}</span>
}

/** Marks work that was added on top of the package, and why */
export function SourceBadge({ source, because = [] }: { source: Source; because?: string[] }) {
  if (source === 'Package') return <Badge>In package</Badge>
  return <span className="text-sm font-semibold text-amber">{source === 'FailedTest' ? `Added: ${because.join(' and ')} failed` : 'Added: not in package'}</span>
}

type AlertType = 'info' | 'success' | 'error' | 'warning'
export function Alert({ type = 'info', header, children, onDismiss }: { type?: AlertType; header?: ReactNode; children?: ReactNode; onDismiss?: () => void }) {
  const look = { info: 'border-rule bg-brand-soft', success: 'border-rule bg-brand-soft', warning: 'border-rule bg-amber-soft', error: 'border-accent bg-accent-soft' }[type]
  return (
    <div className={cx('flex items-start gap-3 rounded-card border px-4 py-3', look)} role={type === 'error' ? 'alert' : 'status'}>
      <div className="min-w-0 flex-1">
        {header && <div className="font-semibold">{header}</div>}
        {children && <div>{children}</div>}
      </div>
      {onDismiss && <IconButton name="close" label="Dismiss" onClick={onDismiss} />}
    </div>
  )
}

function IconButton({ name, label, onClick }: { name: IconName; label: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="grid size-8 shrink-0 place-items-center hover:text-brand active:translate-y-px" aria-label={label}><Icon name={name} /></button>
}

export interface Flash { id: number; type: AlertType; header: string; content?: string }
/** Confirmations, at the top of the page */
export function Flashbar({ items, onDismiss }: { items: Flash[]; onDismiss: (id: number) => void }) {
  if (!items.length) return null
  return (
    <div className="no-print mb-6 flex flex-col gap-2" role="status">
      {items.map((f) => (
        <div key={f.id} className={cx('flex items-center gap-3 rounded-card py-1.5 pr-2 pl-4', f.type === 'error' ? 'bg-accent text-accent-ink' : 'bg-brand-dark text-accent-ink')}>
          <div className="flex-1"><span className="font-semibold">{f.header}</span>{f.content && <span> {f.content}</span>}</div>
          <button type="button" onClick={() => onDismiss(f.id)} className="grid size-8 place-items-center outline-offset-[-3px] focus-visible:outline-current active:translate-y-px" aria-label="Dismiss"><Icon name="close" /></button>
        </div>
      ))}
    </div>
  )
}

// ---------- forms ----------
export function FormField({ label, description, error, children, constraint, secondary }: { label: string; description?: ReactNode; error?: string; children: ReactNode; constraint?: ReactNode; secondary?: string }) {
  return (
    <label className="block">
      <div className="mb-1">
        <span className="font-semibold">{label}</span>
        {secondary && <span className="ml-1.5 text-sm text-muted">{secondary}</span>}
      </div>
      {description && <div className="mb-1.5 text-sm text-muted">{description}</div>}
      {children}
      {constraint && !error && <div className="mt-1 text-sm text-muted">{constraint}</div>}
      {error && <div className="mt-1 text-sm font-semibold text-accent">{error}</div>}
    </label>
  )
}

// Default to full width unless the caller sets a width
const width = (c?: string) => (/(^|\s)w-/.test(c || '') ? '' : 'w-full')
const fieldCls = 'min-h-9 rounded-card border border-field bg-sheet px-2.5 py-1 placeholder:text-muted hover:border-ink focus-visible:outline-offset-[-1px] disabled:cursor-not-allowed disabled:opacity-55'

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & { value: string | number | null | undefined; onChange: (v: string) => void }
export function Input({ value, onChange, type = 'text', className, ...rest }: InputProps) {
  return <input type={type} value={value ?? ''} onChange={(e) => onChange(e.target.value)} className={cx(fieldCls, width(className), className)} {...rest} />
}

type TextareaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> & { value: string | null | undefined; onChange: (v: string) => void }
export function Textarea({ value, onChange, rows = 3, ...rest }: TextareaProps) {
  return <textarea rows={rows} value={value ?? ''} onChange={(e) => onChange(e.target.value)} className={cx(fieldCls, 'w-full')} {...rest} />
}

export interface Option { value: string | number; label: string; disabled?: boolean }
type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'onChange'> & { value: string | number | null | undefined; onChange: (v: string) => void; options: Option[]; placeholder?: string }
export function Select({ value, onChange, options, placeholder, className, ...rest }: SelectProps) {
  return (
    <select value={value ?? ''} onChange={(e) => onChange(e.target.value)} className={cx(fieldCls, width(className), className)} {...rest}>
      {placeholder && <option value="">{placeholder}</option>}
      {options.map((o) => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
    </select>
  )
}

export function Checkbox({ checked, onChange, children, description }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; description?: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-[3px] size-4 accent-brand" />
      <span><span>{children}</span>{description && <span className="block text-sm text-muted">{description}</span>}</span>
    </label>
  )
}

export function SegmentedControl<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div className="inline-flex overflow-hidden rounded-card border border-field bg-sheet">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
          className={cx('min-h-9 px-3 whitespace-nowrap outline-offset-[-3px] active:translate-y-px', value === o.value ? 'bg-brand-soft font-semibold text-brand-dark' : 'hover:bg-paper-2')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function TextFilter({ value, onChange, placeholder = 'Find', countText }: { value: string; onChange: (v: string) => void; placeholder?: string; countText?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="relative w-full max-w-sm">
        <Icon name="search" className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted" />
        <Input value={value} onChange={onChange} aria-label={placeholder} placeholder={placeholder} className="pl-8" type="search" />
      </div>
      {countText && <span className="text-sm text-muted">{countText}</span>}
    </div>
  )
}

/** Selectable block used for packages and time slots. The chosen one turns green. */
export function ChoiceCard({ selected, disabled, onClick, children, className }: { selected?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button type="button" disabled={disabled} aria-pressed={!!selected} onClick={onClick}
      className={cx('rounded-card p-3.5 text-left active:translate-y-px',
        disabled ? 'cursor-not-allowed border border-dashed border-muted text-muted'
          : selected ? 'border border-brand bg-brand-soft ring-1 ring-brand ring-inset' : 'border border-field bg-sheet hover:border-ink', className)}>
      {children}
    </button>
  )
}
export function Radio({ checked }: { checked: boolean }) {
  return <span className={cx('inline-block size-3.5 shrink-0 rounded-full border bg-sheet', checked ? 'border-[4px] border-brand' : 'border-field')} />
}

// ---------- modal ----------
export function Modal({ visible, onDismiss, header, footer, children, size = 'medium' }: { visible: boolean; onDismiss: () => void; header: ReactNode; footer?: ReactNode; children: ReactNode; size?: 'small' | 'medium' | 'large' }) {
  useEffect(() => {
    if (!visible) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onDismiss()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [visible, onDismiss])
  if (!visible) return null
  const w = { small: 'max-w-md', medium: 'max-w-2xl', large: 'max-w-4xl' }[size]
  return (
    <div className="no-print fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/60 p-4 pt-20" onMouseDown={(e) => e.target === e.currentTarget && onDismiss()}>
      <div className={cx('frame w-full p-6', w)} role="dialog" aria-modal>
        <div className="mb-4 flex items-center justify-between">
          <h2>{header}</h2>
          <IconButton name="close" label="Close" onClick={onDismiss} />
        </div>
        {children}
        {footer && <div className="mt-6 flex justify-end gap-2">{footer}</div>}
      </div>
    </div>
  )
}

// ---------- table ----------
export interface Column<T> {
  id: string
  header: ReactNode
  cell: (row: T) => ReactNode
  sortValue?: (row: T) => string | number | null | undefined
  align?: 'left' | 'right'
}
interface TableProps<T> {
  columns: Column<T>[]
  items: T[] | null | undefined
  loading?: boolean
  empty?: ReactNode
  header?: ReactNode
  filter?: ReactNode
  trackBy: keyof T | ((row: T) => string | number)
  onRowClick?: (row: T) => void
  selectedId?: string | number | null
  footer?: ReactNode
  totals?: Record<string, ReactNode>
}
export function Table<T>({ columns, items, loading, empty = 'No items', header, filter, trackBy, onRowClick, selectedId, footer, totals }: TableProps<T>) {
  const [sort, setSort] = useState<{ id: string; desc: boolean } | null>(null)
  const sorted = useMemo(() => {
    const list = items ?? []
    const col = sort && columns.find((c) => c.id === sort.id)
    if (!sort || !col?.sortValue) return list
    const key = col.sortValue
    return [...list].sort((a, b) => {
      const x = key(a), y = key(b)
      const r = x == null ? 1 : y == null ? -1 : typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))
      return sort.desc ? -r : r
    })
  }, [items, sort, columns])
  const idOf = (row: T) => (typeof trackBy === 'function' ? trackBy(row) : (row[trackBy] as string | number))

  return (
    <Container header={(header || filter) && <SpaceBetween size="m">{header}{filter}</SpaceBetween>} footer={footer}>
      <div className="overflow-x-auto">
        <table className="tbl w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-field">
              {columns.map((c) => (
                <th key={c.id} scope="col" className={cx('py-1.5 pr-5 text-sm font-normal whitespace-nowrap text-muted last:pr-0', c.id === 'sel' && 'w-9', c.align === 'right' && 'text-right')}>
                  {c.sortValue ? (
                    <button type="button" className={cx('inline-flex min-h-8 items-center gap-1 hover:text-ink active:translate-y-px', sort?.id === c.id && 'font-semibold text-ink')} onClick={() => setSort((s) => (s?.id === c.id ? { id: c.id, desc: !s.desc } : { id: c.id, desc: false }))}>
                      {c.header}
                      {sort?.id === c.id && <Icon name={sort.desc ? 'caretUp' : 'caretDown'} className="size-3" />}
                    </button>
                  ) : c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && !sorted.length ? (
              <tr><td colSpan={columns.length} className="py-6 text-muted"><Spinner className="mr-2 size-4" />Loading</td></tr>
            ) : !sorted.length ? (
              <tr><td colSpan={columns.length} className="py-6 text-muted">{items ? empty : <span className="text-accent">This list could not be loaded. Check that the backend and the database are running, then reload the page.</span>}</td></tr>
            ) : sorted.map((row) => {
              const id = idOf(row)
              const selected = selectedId != null && selectedId === id
              return (
                <tr key={id} onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={cx('border-b border-rule', onRowClick && 'cursor-pointer hover:bg-paper-2', selected && 'bg-brand-soft!')}>
                  {columns.map((c) => (
                    <td key={c.id} data-label={typeof c.header === 'string' && c.header ? c.header : undefined}
                      className={cx('py-2.5 pr-5 align-top last:pr-0', c.align === 'right' && 'num sm:text-right')}>{c.cell(row)}</td>
                  ))}
                </tr>
              )
            })}
          </tbody>
          {totals && sorted.length > 0 && (
            <tfoot><tr className="border-t border-ink font-semibold">{columns.map((c) => (
              <td key={c.id} data-label={totals[c.id] != null && typeof c.header === 'string' ? c.header : undefined} className={cx('py-2.5 pr-5 last:pr-0', c.align === 'right' && 'num sm:text-right')}>{totals[c.id]}</td>
            ))}</tr></tfoot>
          )}
        </table>
      </div>
    </Container>
  )
}

// ---------- steps ----------
/** Steps across the top of a form or a job: green for done and current, grey for what is still to come */
export function WizardSteps({ steps, active, onSelect }: { steps: string[]; active: number; onSelect?: (i: number) => void }) {
  return (
    <ol className="no-print mb-8 grid gap-x-3 gap-y-2" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
      {steps.map((s, i) => (
        <li key={s} aria-current={i === active ? 'step' : undefined}
          className={cx('border-t-[3px] pt-1.5 text-sm leading-5 sm:text-base', i <= active ? 'border-brand' : 'border-rule text-muted', i === active && 'font-semibold')}>
          {onSelect && i < active
            ? <button type="button" className="link text-left active:translate-y-px" onClick={() => onSelect(i)}>{i + 1}. {s}</button>
            : <>{i + 1}. {s}</>}
        </li>
      ))}
    </ol>
  )
}

export function ErrorAlert({ error }: { error: Error | null }) {
  if (!error) return null
  return <Alert type="error" header="Something went wrong">{error.message}</Alert>
}
