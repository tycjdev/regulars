/** Regulars mark: a coffee cup with a check, sitting on the TYCJ blue. */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#2f5bea" />
      <path d="M8 12h13v6a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6v-6Z" fill="#fff" />
      <path d="M21 14h1.5a2.5 2.5 0 0 1 0 5H21" fill="none" stroke="#fff" strokeWidth="2" />
      <path d="m11.5 17.5 2.2 2.2 4.3-4.4" fill="none" stroke="#2f5bea" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12 6.5c0 1.2 1 1.4 1 2.6M16 6.5c0 1.2 1 1.4 1 2.6" fill="none" stroke="#f2b544" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}
