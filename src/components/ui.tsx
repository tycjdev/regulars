import { forwardRef, useId, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { Link } from 'react-router'
import { Check, X } from 'lucide-react'
import { Logo } from './Logo'

/* ------------------------------------------------------------------ buttons */
type Variant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'light'
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-brand text-white hover:bg-brand-dark disabled:bg-brand/45',
  secondary: 'border-2 border-line bg-white text-ink hover:border-ink/25 disabled:text-mute',
  danger: 'border-2 border-red-200 bg-white text-red-700 hover:border-red-300 hover:bg-red-50',
  ghost: 'text-sub hover:bg-ink/5 hover:text-ink',
  light: 'bg-white text-ink hover:bg-white/90',
}
const SIZES = { md: 'px-5 py-3 text-[15px]', sm: 'px-3.5 py-2 text-sm' }

/** Button styles, also used on links that look like buttons. */
// eslint-disable-next-line react-refresh/only-export-components
export const buttonClass = (variant: Variant = 'primary', size: keyof typeof SIZES = 'md') =>
  `inline-flex items-center justify-center gap-2 rounded-xl font-bold transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/25 disabled:cursor-not-allowed ${VARIANTS[variant]} ${SIZES[size]}`

export function Button({ variant = 'primary', size = 'md', className = '', ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: keyof typeof SIZES }) {
  return <button className={`${buttonClass(variant, size)} ${className}`} {...props} />
}

/* ------------------------------------------------------------------ form fields */
const FIELD = 'w-full rounded-xl border-2 border-line bg-white px-4 py-3 text-[15px] font-medium text-ink outline-none transition-colors placeholder:text-mute/70 hover:border-ink/20 focus:border-brand focus:ring-4 focus:ring-brand/15'

export const TextField = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; aside?: ReactNode }>(
  function TextField({ label, hint, aside, className = '', ...props }, ref) {
    const id = useId()
    return (
      <div className={className}>
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <label htmlFor={id} className="block text-sm font-semibold">{label}</label>
          {aside}
        </div>
        <input ref={ref} id={id} className={FIELD} aria-describedby={hint ? `${id}-hint` : undefined} {...props} />
        {hint && <p id={`${id}-hint`} className="mt-1.5 text-xs text-mute">{hint}</p>}
      </div>
    )
  },
)

export function SelectField({ label, children, className = '', ...props }: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block text-sm font-semibold">{label}</label>
      <select id={id} className={`${FIELD} appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%228%22><path d=%22M1 1l5 5 5-5%22 fill=%22none%22 stroke=%22%234b5563%22 stroke-width=%222%22/></svg>')] bg-[length:12px] bg-[right_16px_center] bg-no-repeat pr-10`} {...props}>
        {children}
      </select>
    </div>
  )
}

export function TextArea({ label, className = '', ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block text-sm font-semibold">{label}</label>
      <textarea id={id} rows={4} className={`${FIELD} resize-y leading-relaxed`} {...props} />
    </div>
  )
}

/** Type a tag and press Enter or comma. Backspace on an empty box removes the last one. */
export function TagInput({ label, value, onChange, suggestions = [], disabled }:
  { label: string; value: string[]; onChange: (tags: string[]) => void; suggestions?: string[]; disabled?: boolean }) {
  const id = useId()
  const [draft, setDraft] = useState('')
  const add = (raw: string) => {
    const t = raw.trim().toLowerCase().slice(0, 30)
    if (t && !value.includes(t) && value.length < 20) onChange([...value, t])
    setDraft('')
  }
  const unused = suggestions.filter((s) => !value.includes(s)).slice(0, 8)
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-semibold">{label}</label>
      <div className={`flex flex-wrap items-center gap-2 rounded-xl border-2 border-line bg-white px-3 py-2.5 focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/15 ${disabled ? 'opacity-70' : ''}`}>
        {value.map((t) => (
          <span key={t} className="inline-flex items-center gap-1 rounded-lg bg-brand-tint py-1 pl-2.5 pr-1.5 font-mono text-xs font-semibold text-brand-dark">
            {t}
            {!disabled && (
              <button type="button" onClick={() => onChange(value.filter((x) => x !== t))} className="rounded p-0.5 hover:bg-brand/15" aria-label={`Remove tag ${t}`}>
                <X size={12} strokeWidth={3} aria-hidden="true" />
              </button>
            )}
          </span>
        ))}
        {!disabled && (
          <input id={id} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={value.length ? '' : 'vip, wholesale…'}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(draft) }
              else if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1))
            }}
            onBlur={() => draft && add(draft)}
            className="min-w-[8rem] flex-1 bg-transparent py-0.5 text-[15px] outline-none placeholder:text-mute/70" />
        )}
      </div>
      {!disabled && unused.length > 0 && (
        <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-mute">
          Used before:
          {unused.map((s) => (
            <button key={s} type="button" onClick={() => add(s)} className="rounded-md bg-soft px-2 py-0.5 font-mono font-semibold text-sub hover:bg-brand-tint hover:text-brand-dark">+ {s}</button>
          ))}
        </p>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ feedback */
export function EmptyState({ icon, title, children, action }: { icon: ReactNode; title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-[20px] border-2 border-dashed border-ink/15 bg-white/60 px-6 py-14 text-center">
      <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-tint text-brand">{icon}</span>
      <h2 className="mt-5 text-xl font-bold">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-[15px] leading-relaxed text-sub">{children}</p>
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  )
}

export function Alert({ tone = 'error', children }: { tone?: 'error' | 'success' | 'info'; children: ReactNode }) {
  const tones = {
    error: 'border-red-200 bg-red-50 text-red-900 before:bg-red-500',
    success: 'border-green-200 bg-green-50 text-green-900 before:bg-won',
    info: 'border-brand/20 bg-brand-tint text-ink before:bg-brand',
  }
  return (
    <div role={tone === 'error' ? 'alert' : 'status'}
      className={`relative overflow-hidden rounded-xl border-2 py-3 pl-5 pr-4 text-sm leading-relaxed before:absolute before:inset-y-0 before:left-0 before:w-1.5 before:content-[''] ${tones[tone]}`}>
      {children}
    </div>
  )
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-3 py-24 text-sm font-semibold text-mute">
      <span className="h-5 w-5 animate-spin rounded-full border-[3px] border-line border-t-brand" aria-hidden="true" />
      {label}…
    </div>
  )
}

/* ------------------------------------------------------------------ small pieces */
export function Chip({ children, tone = 'brand' }: { children: ReactNode; tone?: 'brand' | 'amber' | 'gray' | 'green' }) {
  const tones = {
    brand: 'bg-brand-tint text-brand-dark',
    amber: 'bg-amber/20 text-amber-dark',
    gray: 'bg-soft text-sub',
    green: 'bg-green-50 text-won',
  }
  return <span className={`inline-flex items-center rounded-lg px-2.5 py-1 font-mono text-xs font-semibold ${tones[tone]}`}>{children}</span>
}

export function Avatar({ email, size = 40 }: { email: string; size?: number }) {
  const hue = [...email].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7)
  return (
    <span aria-hidden="true" className="inline-flex shrink-0 items-center justify-center rounded-xl font-bold text-white"
      style={{ width: size, height: size, fontSize: size * 0.4, background: `hsl(${hue} 55% 42%)` }}>
      {email.slice(0, 1).toUpperCase()}
    </span>
  )
}

/** Eyebrow, big title with one highlighted word, the blue underline, and an optional subtitle and actions. */
export function PageHeader({ eyebrow, title, highlight, subtitle, actions, help }:
  { eyebrow?: string; title: string; highlight?: string; subtitle?: ReactNode; actions?: ReactNode; help?: ReactNode }) {
  return (
    <header className="mb-10 flex flex-wrap items-end justify-between gap-6">
      <div>
        {eyebrow && <p className="eyebrow mb-3 text-brand">{eyebrow}</p>}
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
          {title}{highlight && <> <span className="text-brand">{highlight}</span></>}{help && <span className="ml-2 inline-block align-middle">{help}</span>}
        </h1>
        <span className="uline mt-4" />
        {subtitle && <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-sub">{subtitle}</p>}
      </div>
      {actions}
    </header>
  )
}

/* ------------------------------------------------------------------ sign in / sign up layout */
const PROMISES = ['Your customers, deals and follow-ups in one place', 'Each business’s data kept separate by the database itself', 'Built in public, one episode at a time']

/** Split layout for log in, sign up, invites and onboarding: the brand story on the left, the form on the right. */
export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="surface-grid hidden flex-col justify-between p-12 lg:flex">
        <Link to="/" className="flex items-center gap-3 text-lg font-bold" aria-label="Regulars home">
          <Logo size={36} />Regulars
        </Link>
        <div>
          <p className="eyebrow text-amber">&gt;_ CRM for small businesses</p>
          <p className="mt-4 text-4xl font-extrabold leading-tight tracking-tight">Know your <span className="text-amber">regulars</span>.</p>
          <ul className="mt-8 space-y-4">
            {PROMISES.map((p) => (
              <li key={p} className="flex items-start gap-3 text-[15px] text-white/80">
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-brand"><Check size={14} strokeWidth={3} aria-hidden="true" /></span>
                {p}
              </li>
            ))}
          </ul>
        </div>
        <p className="font-mono text-xs font-semibold text-white/45">REGULARS · BY TYCJ</p>
      </aside>

      <main className="flex flex-col bg-white">
        <div className="surface-grid flex items-center px-5 py-4 lg:hidden">
          <Link to="/" className="flex items-center gap-2.5 font-bold" aria-label="Regulars home"><Logo size={30} />Regulars</Link>
        </div>
        <div className="flex flex-1 flex-col justify-center px-5 py-12 sm:px-12">
          <div className="mx-auto w-full max-w-[420px]">
            <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
            <span className="uline mt-4" />
            {subtitle && <p className="mt-4 text-[15px] leading-relaxed text-sub">{subtitle}</p>}
            <div className="mt-8">{children}</div>
            {footer && <div className="mt-8 border-t-2 border-line pt-6 text-sm text-sub">{footer}</div>}
          </div>
        </div>
      </main>
    </div>
  )
}

/** Use the error's message when there is one. */
// eslint-disable-next-line react-refresh/only-export-components
export const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Please try again.')
