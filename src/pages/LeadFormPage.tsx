import { useEffect, useState, type FormEvent } from 'react'
import { useParams } from 'react-router'
import { CheckCircle2 } from 'lucide-react'
import { leadFormInfo, sendLead } from '../lib/api'
import { Alert, Button, Spinner, TextArea, TextField, messageOf } from '../components/ui'
import { Logo } from '../components/Logo'

/**
 * The public enquiry form a business can link to (crm.tycj.dev/f/<key>), for when they have no website of their own.
 * Anyone can open it; no login. What's sent becomes a contact, a note and a reply task in that business's Regulars.
 */
export default function LeadFormPage() {
  const { key = '' } = useParams()
  const [info, setInfo] = useState<{ business: string; open: boolean } | null | undefined>(undefined)
  const [form, setForm] = useState({ name: '', email: '', phone: '', message: '', website: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [thanks, setThanks] = useState<string | null>(null)

  useEffect(() => { leadFormInfo(key).then(setInfo).catch(() => setInfo(null)) }, [key])
  useEffect(() => { document.title = info ? `Contact ${info.business}` : 'Contact form' }, [info])

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError(null)
    try { setThanks(await sendLead({ key, ...form })) } catch (err) { setError(messageOf(err)) } finally { setBusy(false) }
  }

  const shell = (children: React.ReactNode) => (
    <div className="flex min-h-screen flex-col items-center bg-soft px-4 py-10 sm:py-16">
      <main className="w-full max-w-lg">{children}</main>
      <p className="mt-10 flex items-center gap-2 text-xs text-mute">
        <Logo size={18} />Form by <a href="/" className="font-semibold text-sub hover:text-brand">Regulars</a>, a free CRM for small businesses
      </p>
    </div>
  )

  if (info === undefined) return shell(<Spinner label="Loading the form" />)
  if (!info || !info.open) {
    return shell(
      <div className="card p-8 text-center">
        <h1 className="text-2xl font-extrabold">This form is closed</h1>
        <p className="mt-2 text-sub">It may have moved, or the business isn’t taking enquiries here right now.</p>
      </div>,
    )
  }
  if (thanks) {
    return shell(
      <div className="card p-8 text-center" role="status">
        <CheckCircle2 size={40} className="mx-auto text-won" aria-hidden="true" />
        <h1 className="mt-4 text-2xl font-extrabold">Message sent</h1>
        <p className="mt-2 text-sub">{thanks}</p>
      </div>,
    )
  }

  return shell(
    <form onSubmit={onSubmit} className="card space-y-5 p-6 sm:p-8">
      <div>
        <p className="eyebrow text-brand">// Get in touch</p>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight">Contact {info.business}</h1>
        <span className="uline mt-4" />
      </div>
      {error && <Alert>{error}</Alert>}
      <TextField label="Your name" required maxLength={120} autoComplete="name" value={form.name} onChange={set('name')} />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField label="Email" type="email" maxLength={200} autoComplete="email" value={form.email} onChange={set('email')} />
        <TextField label="Phone" type="tel" maxLength={40} autoComplete="tel" value={form.phone} onChange={set('phone')} />
      </div>
      <p className="-mt-2 text-xs text-mute">An email or a phone number, so they can reply.</p>
      <TextArea label="Message" rows={5} maxLength={2000} value={form.message} onChange={set('message')} />
      {/* Hidden from people; bots that fill every field give themselves away. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>Website <input tabIndex={-1} autoComplete="off" value={form.website} onChange={set('website')} /></label>
      </div>
      <Button type="submit" disabled={busy || !form.name.trim() || (!form.email.trim() && !form.phone.trim())} className="w-full">
        {busy ? 'Sending…' : 'Send'}
      </Button>
    </form>,
  )
}
