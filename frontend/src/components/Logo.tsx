// The wordmark, set in the same slab as the headings
export default function Logo({ className = 'text-2xl' }: { className?: string }) {
  return <span className={`font-display-2 font-semibold leading-none whitespace-nowrap ${className}`}>AutoCare</span>
}
