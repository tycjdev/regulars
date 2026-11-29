/** Turn Supabase Auth errors into messages that say what actually went wrong. */
export function authMessage(error: { message?: string; code?: string } | null | undefined, fallback: string): string {
  if (!error) return fallback
  const text = `${error.code ?? ''} ${error.message ?? ''}`.toLowerCase()
  if (text.includes('captcha')) return 'The bot check didn’t go through. Tick it again, then retry.'
  if (text.includes('email not confirmed')) return 'Please confirm your email first. Check your inbox for the link we sent.'
  if (text.includes('rate limit') || text.includes('too many') || text.includes('over_request_rate_limit') || text.includes('over_email_send_rate_limit'))
    return 'Too many tries in a short time. Wait a few minutes and try again.'
  if (text.includes('invalid login credentials') || text.includes('invalid_credentials')) return 'That email and password don’t match. Try again, or reset your password.'
  if (text.includes('weak') || text.includes('password should')) return 'Choose a stronger password: at least 8 characters.'
  return error.message || fallback
}
