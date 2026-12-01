/**
 * Paddle checkout. Paddle.js shows Paddle's own secure checkout over our page, so card details never touch Regulars.
 * The client token and price id are public values (set in Cloudflare Pages vars and .env.local).
 */
const TOKEN = import.meta.env.VITE_PADDLE_CLIENT_TOKEN as string | undefined
const PRICE = import.meta.env.VITE_PADDLE_PRICE_ID as string | undefined
export const SANDBOX = (import.meta.env.VITE_PADDLE_ENV as string | undefined) !== 'production'

export const billingReady = Boolean(TOKEN && PRICE)

/** What Pro costs, shown on the billing page. Keep in step with the price in Paddle. */
export const PRO_PRICE_PER_USER = 9

type PaddleJs = {
  Environment: { set: (env: string) => void }
  Initialize: (opts: { token: string; eventCallback?: (e: { name?: string }) => void }) => void
  Checkout: { open: (opts: unknown) => void }
}
declare global { interface Window { Paddle?: PaddleJs } }

let loading: Promise<PaddleJs> | null = null
let onEvent: (name: string) => void = () => {}

function load(): Promise<PaddleJs> {
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://cdn.paddle.com/paddle/v2/paddle.js'
    s.async = true
    s.onload = () => {
      const p = window.Paddle
      if (!p || !TOKEN) return reject(new Error('Checkout could not load.'))
      if (SANDBOX) p.Environment.set('sandbox')
      p.Initialize({ token: TOKEN, eventCallback: (e) => onEvent(e.name ?? '') })
      resolve(p)
    }
    s.onerror = () => { loading = null; reject(new Error('Checkout could not load. Check your connection and try again.')) }
    document.head.appendChild(s)
  })
  return loading
}

/** Open Paddle's checkout for Pro, for this workspace, with one seat per member. */
export async function openCheckout(opts: { workspaceId: string; email: string; seats: number; onComplete: () => void }) {
  if (!billingReady) throw new Error('Billing is not set up yet.')
  const paddle = await load()
  onEvent = (name) => { if (name === 'checkout.completed') opts.onComplete() }
  paddle.Checkout.open({
    items: [{ priceId: PRICE, quantity: opts.seats }],
    customer: { email: opts.email },
    customData: { workspace_id: opts.workspaceId },
    settings: { displayMode: 'overlay', theme: 'light', allowLogout: false },
  })
}
