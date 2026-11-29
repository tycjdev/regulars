/** "Nov 29, 2026" in the viewer's own date style. */
export const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

/** Show a website without the https:// noise, and make sure links to it work. */
export const siteLabel = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '')
export const siteHref = (url: string) => (/^https?:\/\//.test(url) ? url : `https://${url}`)

/** Money in the workspace's currency, e.g. "₱18,000" or "$350". Whole amounts drop the cents. */
export function money(value: number | null | undefined, currency: string): string {
  if (value === null || value === undefined) return '—'
  const digits = Number.isInteger(value) ? 0 : 2
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value)
  } catch {
    return `${currency} ${value.toLocaleString()}`
  }
}

/** Short totals for column headers: "₱1.2M", "$18K". */
export function moneyShort(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 1 }).format(value)
  } catch {
    return `${currency} ${value}`
  }
}

/** The currency's symbol on its own, for the box you type an amount into. */
export function currencySymbol(currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? currency
  } catch {
    return currency
  }
}

const COMMON = ['USD', 'PHP', 'EUR', 'GBP', 'AUD', 'CAD', 'SGD', 'JPY', 'INR', 'IDR', 'MYR', 'THB', 'VND', 'HKD', 'NZD', 'AED']

/** Every currency the browser knows, common ones first, each with its name ("PHP · Philippine Peso"). */
export function currencyOptions(): { code: string; label: string }[] {
  const intl = Intl as typeof Intl & { supportedValuesOf?: (k: 'currency') => string[] }
  const all: string[] = intl.supportedValuesOf?.('currency') ?? COMMON
  let names: Intl.DisplayNames | null = null
  try { names = new Intl.DisplayNames(['en'], { type: 'currency' }) } catch { names = null }
  const rest = all.filter((c) => !COMMON.includes(c))
  return [...COMMON, ...rest].map((code) => ({ code, label: `${code} · ${names?.of(code) ?? code}` }))
}

/** The viewer's own timezone, like "Asia/Manila". */
export const browserTimezone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' } catch { return 'UTC' } }

/** Every timezone the browser knows, as "Asia/Manila" style names. */
export function timezoneOptions(): string[] {
  const intl = Intl as typeof Intl & { supportedValuesOf?: (k: 'timeZone') => string[] }
  const all = intl.supportedValuesOf?.('timeZone') ?? ['UTC', 'Asia/Manila', 'Asia/Singapore', 'Europe/London', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Australia/Sydney']
  return all.includes('UTC') ? all : ['UTC', ...all]
}
