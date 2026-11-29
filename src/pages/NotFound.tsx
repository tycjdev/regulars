import { Link } from 'react-router'
import { AuthShell } from '../components/ui'

export default function NotFound() {
  return (
    <AuthShell title="Page not found" footer={<Link className="font-semibold text-brand hover:underline" to="/">Go home</Link>}>
      <p className="text-sm text-sub">That page doesn’t exist.</p>
    </AuthShell>
  )
}
