import { Mail, MessageSquare, Phone } from 'lucide-react'
import { telTarget } from '../lib/phone'


const PILL = 'inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-sm font-bold text-ink ring-2 ring-line hover:text-brand hover:ring-brand/40'

/** One tap to call, text or email a contact: on a phone these open the dialer, messages or mail app. */
export function ReachLinks({ name, phone, email }: { name: string; phone: string | null; email: string | null }) {
  const tel = phone ? telTarget(phone) : ''
  if (!tel && !email) return null
  return (
    <div className="mb-6 flex flex-wrap gap-2" aria-label={`Reach ${name}`} role="group">
      {tel && <a href={`tel:${tel}`} className={PILL}><Phone size={15} aria-hidden="true" />Call</a>}
      {tel && <a href={`sms:${tel}`} className={PILL}><MessageSquare size={15} aria-hidden="true" />Text</a>}
      {email && <a href={`mailto:${encodeURIComponent(email)}`} className={PILL}><Mail size={15} aria-hidden="true" />Email</a>}
    </div>
  )
}
