import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { supabase } from '../../lib/supabase'
import { Alert, AuthShell, Button, TextField } from '../../components/ui'
import { Turnstile, type TurnstileHandle } from '../../components/Turnstile'
import { authMessage } from './authErrors'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [captcha, setCaptcha] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const bot = useRef<TurnstileHandle>(null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset`,
      captchaToken: captcha ?? undefined,
    })
    setBusy(false)
    bot.current?.reset() // each bot-check token works once
    // Same answer whether or not the account exists, so this page can't be used to find out who has one.
    if (error && /captcha|rate|too many/i.test(`${error.code} ${error.message}`)) setError(authMessage(error, 'Something went wrong. Try again.'))
    else setSent(true)
  }

  if (sent) {
    return (
      <AuthShell title="Check your email" subtitle={`If ${email.trim()} has a Regulars account, a link to set a new password is on its way.`}
        footer={<Link className="font-semibold text-brand hover:underline" to="/login">Back to log in</Link>}>
        <Alert tone="info">Open the link in this same browser. It works once and expires in an hour. It might land in spam.</Alert>
      </AuthShell>
    )
  }

  return (
    <AuthShell title="Forgot your password?" subtitle="Enter your email and we’ll send you a link to choose a new one."
      footer={<>Remembered it? <Link className="font-semibold text-brand hover:underline" to="/login">Log in</Link></>}>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error && <Alert>{error}</Alert>}
        <TextField label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <div className="pt-1"><Turnstile ref={bot} onToken={setCaptcha} /></div>
        <Button type="submit" className="w-full" disabled={busy || !email.includes('@') || !captcha}>{busy ? 'Sending…' : 'Send reset link'}</Button>
      </form>
    </AuthShell>
  )
}
