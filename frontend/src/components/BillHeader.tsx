// Letterhead shared by the sale bill and the service bill
import Logo from './Logo'

export default function BillHeader({ title, number, dateLabel, dateValue }: { title: string; number: string; dateLabel?: string; dateValue?: string }) {
  return (
    <div className="border-b-2 border-ink pb-4">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <Logo className="text-4xl text-brand-dark" />
        <div className="text-sm sm:text-right">
          <div>Dealer &amp; Service</div>
          <div>University Heights, Newark, NJ 07102</div>
          <div>(973) 555-0000</div>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1 border-t border-rule pt-3">
        <h2>{title}</h2>
        <div className="num flex gap-6">
          <span>No. <b className="font-semibold">{number}</b></span>
          {dateLabel && <span>{dateLabel} <b className="font-semibold">{dateValue}</b></span>}
        </div>
      </div>
    </div>
  )
}
