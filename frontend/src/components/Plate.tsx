// The car's licence plate, drawn as a plate. Used wherever a car is named.
interface Props { number: string | null | undefined; state?: string | null; size?: 'small' | 'large' }

export default function Plate({ number, state, size = 'small' }: Props) {
  if (!number) return null
  if (size === 'large') {
    return (
      <span className="plate inline-block px-7 pt-3.5 pb-4 text-center" aria-label={`Plate ${number}, ${state ?? ''}`}>
        <span className="block text-sm font-semibold">{state}</span>
        <span className="block num text-2xl leading-tight font-semibold tracking-wide whitespace-nowrap">{number}</span>
      </span>
    )
  }
  return (
    <span className="num inline-flex items-baseline gap-1.5 rounded-pill border border-field bg-sheet px-1.5 text-sm leading-[22px] font-semibold whitespace-nowrap">
      {state && <span className="font-normal text-muted">{state}</span>}{number}
    </span>
  )
}
