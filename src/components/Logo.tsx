/** Regulars mark: a lowercase r with an amber dot, on the TYCJ blue. */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 256 256" aria-hidden="true">
      <rect width="256" height="256" rx="60" fill="#1f46d6" />
      <path d="M96 196V132A52 52 0 0 1 148 80H158" fill="none" stroke="#fff" strokeWidth="40" strokeLinecap="round" />
      <circle cx="176" cy="180" r="20" fill="#F2B544" />
    </svg>
  )
}
