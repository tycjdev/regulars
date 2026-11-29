import { useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { Alert, AuthShell, Button, TextField } from '../../components/ui'
import { safeNext } from './next'
import { authMessage } from './authErrors'
import { Turnstile, type TurnstileHandle } from '../../components/Turnstile'

export default function Login() {
  const { user } = useAuth()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [captcha, setCaptcha] = useState<string | null>(null)
  const bot = useRef<TurnstileHandle>(null)

  if (user) return <Navigate to={next} replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password, options: { captchaToken: captcha ?? undefined } })
    setBusy(false)
    bot.current?.reset() // each bot-check token works once
    if (error) {
      setError(authMessage(error, 'That email and password don’t match. Try again.'))
      return
    }
    navigate(next, { replace: true })
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Log in to your Regulars workspace."
      footer={<>New here? <Link className="font-semibold text-brand hover:underline" to={`/signup?next=${encodeURIComponent(next)}`}>Create an account</Link></>}
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error && <Alert>{error}</Alert>}
        <TextField label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <TextField label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)}
          aside={<Link to="/forgot" className="text-sm font-semibold text-brand hover:underline">Forgot password?</Link>} />
        <div className="pt-1"><Turnstile ref={bot} onToken={setCaptcha} /></div>
        <Button type="submit" className="w-full" disabled={busy || !email || !password || !captcha}>{busy ? 'Logging in…' : 'Log in'}</Button>
      </form>
    </AuthShell>
  )
}
