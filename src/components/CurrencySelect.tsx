import { useMemo } from 'react'
import { currencyOptions, money } from '../lib/format'
import { SelectField } from './ui'

/** Pick the currency deal values are shown in. Common ones first, then every other currency. */
export function CurrencySelect({ value, onChange, disabled }: { value: string; onChange: (code: string) => void; disabled?: boolean }) {
  const options = useMemo(currencyOptions, [])
  return (
    <div>
      <SelectField label="Currency" value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
        {options.map((o) => (
          <option key={o.code} value={o.code}>{o.label}</option>
        ))}
      </SelectField>
      <p className="mt-1.5 text-xs text-mute">Deals will look like <span className="font-mono font-semibold text-ink">{money(18000, value)}</span>. You can change this later.</p>
    </div>
  )
}
