import { Link, useParams } from 'react-router'
import { HelpCircle } from 'lucide-react'

/** The "?" next to a page title: opens that page's section of Help. */
export function HelpLink({ topic, label }: { topic: string; label: string }) {
  const { wsId } = useParams()
  return (
    <Link to={`/app/w/${wsId}/help#${topic}`} aria-label={`Help: ${label}`} title={`Help: ${label}`}
      className="inline-flex h-7 w-7 items-center justify-center rounded-full text-mute align-middle hover:bg-brand-tint hover:text-brand">
      <HelpCircle size={20} aria-hidden="true" />
    </Link>
  )
}
