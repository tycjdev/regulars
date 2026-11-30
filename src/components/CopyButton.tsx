import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { Button } from './ui'

/** Copies text to the clipboard and says "Copied" for two seconds. */
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false)
  return (
    <Button type="button" variant="secondary" size="sm" onClick={() => {
      navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 2000) }).catch(() => {})
    }}>
      {done ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}{done ? 'Copied' : label}
    </Button>
  )
}
