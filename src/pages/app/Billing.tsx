import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, CreditCard, ExternalLink, PartyPopper, Sparkles } from 'lucide-react'
import { getBilling, openBillingPortal } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { canManageTeam, type Billing as BillingInfo } from '../../lib/types'
import { PRO_PRICE_PER_USER, billingReady, openCheckout } from '../../lib/paddle'
import { Alert, Button, Chip, PageHeader, Spinner, messageOf } from '../../components/ui'
import { useWorkspace } from './WorkspaceLayout'

const FREE = ['Contacts, companies and deals', 'Tasks and the morning email', 'Search, import and export', 'Roles and the activity log']
const PRO = ['Everything in Free', 'Priority support from the builder', 'Early access to reports and AI helpers', 'Keeps Regulars independent and ad-free']

const dateOf = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }) : '')

export default function Billing() {
  const { workspace, myRole, members, reload } = useWorkspace()
  const { user } = useAuth()
  const [info, setInfo] = useState<BillingInfo | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [waiting, setWaiting] = useState(false)
  const [thanks, setThanks] = useState(false)
  const timer = useRef<number | null>(null)
  const isOwner = myRole === 'owner'
  const canManage = canManageTeam(myRole)
  const seats = members.length

  const load = useCallback(async () => {
    const b = await getBilling(workspace.id)
    setInfo(b)
    return b
  }, [workspace.id])

  useEffect(() => {
    load().catch((e) => setError(messageOf(e)))
    return () => { if (timer.current) window.clearInterval(timer.current) }
  }, [load])

  /** Paddle confirms the payment to our webhook a few seconds after checkout closes; check until it lands. */
  function waitForUpgrade() {
    setWaiting(true)
    let tries = 0
    timer.current = window.setInterval(async () => {
      tries += 1
      const b = await load().catch(() => null)
      if (b?.plan === 'pro' || tries >= 20) {
        if (timer.current) window.clearInterval(timer.current)
        setWaiting(false)
        if (b?.plan === 'pro') {
          setThanks(true)
          void reload() // the PRO badge in the sidebar appears for everyone
        }
      }
    }, 2000)
  }

  async function upgrade() {
    if (!user?.email) return
    setBusy(true)
    setError(null)
    try {
      await openCheckout({ workspaceId: workspace.id, email: user.email, seats, onComplete: waitForUpgrade })
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }

  async function manage() {
    setBusy(true)
    setError(null)
    try {
      window.open(await openBillingPortal(workspace.id), '_blank', 'noopener')
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }

  if (!info) return error ? <Alert>{error}</Alert> : <Spinner />
  const sub = info.subscription
  const pro = info.plan === 'pro'

  return (
    <div className="max-w-4xl">
      <PageHeader eyebrow="// Billing" title="Plan and" highlight="billing"
        subtitle={<>Regulars is free to use. Pro is <strong>${PRO_PRICE_PER_USER} per user, per month</strong>, billed for {workspace.name} only.</>} />
      {error && <div className="mb-6"><Alert>{error}</Alert></div>}
      {thanks && (
        <section role="status" className="mb-8 flex items-start gap-4 rounded-2xl border-2 border-amber/50 bg-amber/10 p-6">
          <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-amber text-ink"><PartyPopper size={24} aria-hidden="true" /></span>
          <div>
            <h2 className="text-lg font-extrabold">You’re on Pro. Thank you for supporting Regulars!</h2>
            <p className="mt-1 text-sm leading-relaxed text-sub">Everyone in {workspace.name} now sees the Pro badge. Paddle has emailed your receipt, and you can change or cancel any time from “Manage billing”.</p>
          </div>
        </section>
      )}
      {waiting && <div className="mb-6"><Alert tone="info">Payment received. Waiting for Paddle to confirm it… this takes a few seconds.</Alert></div>}
      {sub?.status === 'past_due' && <div className="mb-6"><Alert>The last payment didn’t go through. Paddle will try again; update the card in “Manage billing” to keep Pro.</Alert></div>}
      {sub?.scheduled_change === 'cancel' && pro && <div className="mb-6"><Alert tone="info">Pro is canceled and ends on {dateOf(sub.scheduled_change_at)}. Until then, nothing changes.</Alert></div>}

      <div className="grid gap-6 md:grid-cols-2">
        <section aria-labelledby="free-h" className={`card p-6 sm:p-8 ${pro ? '' : 'ring-4 ring-brand/15'}`}>
          <div className="flex items-center justify-between gap-3">
            <h2 id="free-h" className="text-xl font-extrabold">Free</h2>
            {!pro && <Chip>Current plan</Chip>}
          </div>
          <p className="mt-2 text-3xl font-extrabold">$0</p>
          <p className="text-sm text-mute">forever</p>
          <ul className="mt-6 space-y-2.5 text-sm text-sub">
            {FREE.map((f) => <li key={f} className="flex gap-2"><Check size={18} className="shrink-0 text-won" aria-hidden="true" />{f}</li>)}
          </ul>
        </section>

        <section aria-labelledby="pro-h" className={`card relative overflow-hidden p-6 sm:p-8 ${pro ? 'ring-4 ring-amber/40' : ''}`}>
          <div className="flex items-center justify-between gap-3">
            <h2 id="pro-h" className="flex items-center gap-2 text-xl font-extrabold"><Sparkles size={20} className="text-amber-dark" aria-hidden="true" />Pro</h2>
            {pro && <Chip tone="amber">Current plan</Chip>}
          </div>
          <p className="mt-2 text-3xl font-extrabold">${PRO_PRICE_PER_USER}<span className="text-base font-semibold text-mute"> / user / month</span></p>
          <p className="text-sm text-mute">
            {pro && sub ? <>{sub.seats} {sub.seats === 1 ? 'seat' : 'seats'}{sub.current_period_end && !sub.scheduled_change ? `, renews ${dateOf(sub.current_period_end)}` : ''}</>
              : <>{seats} {seats === 1 ? 'person' : 'people'} in this workspace = ${PRO_PRICE_PER_USER * seats} / month</>}
          </p>
          <ul className="mt-6 space-y-2.5 text-sm text-sub">
            {PRO.map((f) => <li key={f} className="flex gap-2"><Check size={18} className="shrink-0 text-won" aria-hidden="true" />{f}</li>)}
          </ul>
          <div className="mt-8">
            {pro ? (
              canManage
                ? <Button onClick={() => void manage()} disabled={busy}><CreditCard size={18} aria-hidden="true" />Manage billing<ExternalLink size={14} aria-hidden="true" /></Button>
                : <p className="text-sm text-mute">Owners and admins manage billing.</p>
            ) : isOwner ? (
              billingReady
                ? <Button onClick={() => void upgrade()} disabled={busy || waiting}><Sparkles size={18} aria-hidden="true" />{busy ? 'Opening checkout…' : 'Upgrade to Pro'}</Button>
                : <p className="text-sm text-mute">Upgrades open soon.</p>
            ) : (
              <p className="text-sm text-mute">Only the workspace owner can upgrade.</p>
            )}
          </div>
        </section>
      </div>

      <p className="mt-8 max-w-2xl text-xs leading-relaxed text-mute">
        Payments are handled by Paddle, our reseller and merchant of record, so they also take care of sales tax and VAT. Your card details go to Paddle, never to Regulars.
        Each person in the workspace is one seat; when someone joins or leaves, the next bill adjusts automatically.
      </p>
    </div>
  )
}
