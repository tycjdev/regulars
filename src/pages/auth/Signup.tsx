import { useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { Alert, AuthShell, Button, TextField } from '../../components/ui'
import { safeNext } from './next'
import { authMessage } from './authErrors'
import { Turnstile, type TurnstileHandle } from '../../components/Turnstile'

const MIN_PASSWORD = 8

export default function Signup() {
  const { user } = useAuth()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [captcha, setCaptcha] = useState<string | null>(null)
  const bot = useRef<TurnstileHandle>(null)

  if (user) return <Navigate to={next} replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (password.length < MIN_PASSWORD) {
      setError(`Use at least ${MIN_PASSWORD} characters for your password.`)
      return
    }
    setBusy(true)
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: `${window.location.origin}${next}`, captchaToken: captcha ?? undefined },
    })
    setBusy(false)
    bot.current?.reset() // each bot-check token works once
    if (error) {
      setError(authMessage(error, 'Couldn’t create the account. Try again.'))
      return
    }
    if (data.session) navigate(next, { replace: true }) // email confirmation turned off
    else setSentTo(email.trim())
  }

  if (sentTo) {
    return (
      <AuthShell title="Check your email" subtitle={`We sent a confirmation link to ${sentTo}.`}
        footer={<Link className="font-semibold text-brand hover:underline" to={`/login?next=${encodeURIComponent(next)}`}>Back to log in</Link>}>
        <Alert tone="info">Click the link in that email to finish signing up. It can take a minute to arrive, and it might land in spam.</Alert>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Try the Regulars demo for free."
      footer={<>Already have an account? <Link className="font-semibold text-brand hover:underline" to={`/login?next=${encodeURIComponent(next)}`}>Log in</Link></>}
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error && <Alert>{error}</Alert>}
        <TextField label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <TextField label="Password" type="password" autoComplete="new-password" required minLength={MIN_PASSWORD}
          hint={`At least ${MIN_PASSWORD} characters.`} value={password} onChange={(e) => setPassword(e.target.value)} />
        <div className="pt-1"><Turnstile ref={bot} onToken={setCaptcha} /></div>
        <p role="note" className="rounded-xl border-2 border-brand/15 bg-brand-tint px-4 py-3 text-xs leading-relaxed text-sub">
          <strong className="text-ink">This is a public demo.</strong> Please don’t store real customer data. Limits are small, payments are test-only,
          and emails (like this sign-up confirmation) can be late or missing if the demo’s free daily email quota runs out.
        </p>
        <Button type="submit" className="w-full" disabled={busy || !email || !password || !captcha}>{busy ? 'Creating account…' : 'Create account'}</Button>
      </form>
    </AuthShell>
  )
}
