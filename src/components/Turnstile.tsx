import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { appUrl } from '../lib/appUrl'

/**
 * Cloudflare Turnstile: a free bot check on sign-up and log in. Usually invisible; sometimes one click.
 * Its one-time token travels with the request and Supabase checks it with Cloudflare before doing anything.
 * The site key below is public by design. The secret lives only in Supabase.
 */
const SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim()
// Cloudflare's official "always passes" key, for localhost and preview links (the real key only works on the app's own address).
const TEST_KEY = '1x00000000000000000000AA'
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string
  reset: (id?: string) => void
  remove: (id: string) => void
}
declare global { interface Window { turnstile?: TurnstileApi } }

let loading: Promise<TurnstileApi> | null = null
function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  loading ??= new Promise((resolve, reject) => {
    const s = Object.assign(document.createElement('script'), { src: SCRIPT, async: true, defer: true })
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('Bot check failed to load.')))
    s.onerror = () => { loading = null; reject(new Error('Bot check failed to load.')) }
    document.head.appendChild(s)
  })
  return loading
}

export type TurnstileHandle = { reset: () => void }

export const Turnstile = forwardRef<TurnstileHandle, { onToken: (token: string | null) => void }>(function Turnstile({ onToken }, ref) {
  const box = useRef<HTMLDivElement>(null)
  const widget = useRef<string | null>(null)
  const cb = useRef(onToken)
  useEffect(() => { cb.current = onToken })

  useImperativeHandle(ref, () => ({
    reset: () => { cb.current(null); if (widget.current) window.turnstile?.reset(widget.current) },
  }))

  useEffect(() => {
    // Automated tests have no Cloudflare: hand over a placeholder token straight away.
    if (import.meta.env.MODE === 'test') { cb.current('test-token'); return }
    let cancelled = false
    loadTurnstile().then((t) => {
      if (cancelled || !box.current) return
      widget.current = t.render(box.current, {
        sitekey: SITE_KEY && location.origin === appUrl() ? SITE_KEY : TEST_KEY,
        theme: 'light',
        size: 'flexible',
        callback: (token: string) => cb.current(token),
        'expired-callback': () => cb.current(null),
        'error-callback': () => cb.current(null),
      })
    }).catch(() => cb.current(null))
    return () => { cancelled = true; if (widget.current) window.turnstile?.remove(widget.current) }
  }, [])

  return <div ref={box} className="min-h-[65px]" aria-label="Bot check" />
})
