import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, CreditCard, ExternalLink, FlaskConical, PartyPopper, Sparkles } from 'lucide-react'
import { getBilling, getUsage, listPlans, openBillingPortal } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { canManageTeam, type Billing as BillingInfo, type Plan, type Usage } from '../../lib/types'
import { PRO_PRICE_PER_USER, billingReady, openCheckout } from '../../lib/paddle'
import { Alert, Button, Chip, PageHeader, Spinner, messageOf } from '../../components/ui'
import { useWorkspace } from './WorkspaceLayout'

const n = (x: number) => x.toLocaleString()
const freeList = (p: Plan) => [`Up to ${n(p.contacts)} contacts`, `${n(p.companies)} companies and ${n(p.deals)} deals`, `${p.fields} custom fields`, `${p.ai_per_day} AI requests a day`, 'Every feature: tasks, morning email, search, import, roles, activity log']
const proList = (p: Plan) => [`Up to ${n(p.contacts)} contacts`, `${n(p.companies)} companies and ${n(p.deals)} deals`, `${p.fields} custom fields`, `${p.ai_per_day} AI requests a day`, 'Everything in Free']

/** One line of "how much of the plan is used". Amber from 80%, red when full. */
function UsageBar({ label, used, cap }: { label: string; used: number; cap: number }) {
  const pct = Math.min(100, Math.round((used / Math.max(cap, 1)) * 100))
  const tone = pct >= 100 ? 'bg-red-500' : pct >= 80 ? 'bg-amber' : 'bg-brand'
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-semibold">{label}</span>
        <span className="font-mono text-xs text-sub">{n(used)} / {n(cap)}</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-ink/10" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={cap} aria-valuenow={used}>
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

const dateOf = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }) : '')

export default function Billing() {
  const { workspace, myRole, members, reload } = useWorkspace()
  const { user } = useAuth()
  const [info, setInfo] = useState<BillingInfo | null>(null)
  const [plans, setPlans] = useState<Plan[]>([])
  const [usage, setUsage] = useState<Usage | null>(null)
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
    listPlans().then(setPlans).catch(() => setPlans([]))
    getUsage(workspace.id).then(setUsage).catch(() => setUsage(null))
    return () => { if (timer.current) window.clearInterval(timer.current) }
  }, [load, workspace.id])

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
  const freePlan = plans.find((p) => p.id === 'free')
  const proPlan = plans.find((p) => p.id === 'pro')
  const current = pro ? proPlan : freePlan

  return (
    <div className="max-w-4xl">
      <PageHeader eyebrow="// Billing" title="Plan and" highlight="billing"
        subtitle={<>Regulars is free to use. Pro is <strong>${PRO_PRICE_PER_USER} per user, per month</strong>, billed for {workspace.name} only.</>} />
      {error && <div className="mb-6"><Alert>{error}</Alert></div>}
      <section aria-label="This is a demo" className="mb-8 flex items-start gap-4 rounded-2xl border-2 border-brand/20 bg-brand-tint p-5 sm:p-6">
        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-brand text-white"><FlaskConical size={22} aria-hidden="true" /></span>
        <div className="text-sm leading-relaxed text-ink">
          <p className="font-bold">This is a live demo. No real money is ever charged.</p>
          <p className="mt-1 text-sub">Payments run in Paddle’s test mode. To try Pro, use the test card <span className="whitespace-nowrap font-mono font-semibold text-ink">4242 4242 4242 4242</span>, any future expiry date and CVC <span className="font-mono font-semibold text-ink">100</span>. A real card won’t work here.</p>
        </div>
      </section>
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
            {(freePlan ? freeList(freePlan) : []).map((f) => <li key={f} className="flex gap-2"><Check size={18} className="shrink-0 text-won" aria-hidden="true" />{f}</li>)}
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
            {(proPlan ? proList(proPlan) : []).map((f) => <li key={f} className="flex gap-2"><Check size={18} className="shrink-0 text-won" aria-hidden="true" />{f}</li>)}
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

      {usage && current && (
        <section aria-labelledby="usage-h" className="card mt-6 p-6 sm:p-8">
          <h2 id="usage-h" className="text-lg font-bold">What {workspace.name} uses</h2>
          <p className="mt-1 text-sm text-sub">Out of what the {current.name} plan includes. Nothing is ever deleted: at a limit, you just can’t add more.</p>
          <div className="mt-6 grid gap-5 sm:grid-cols-3">
            <UsageBar label="Contacts" used={usage.contacts} cap={current.contacts} />
            <UsageBar label="Companies" used={usage.companies} cap={current.companies} />
            <UsageBar label="Deals" used={usage.deals} cap={current.deals} />
          </div>
        </section>
      )}

      <p className="mt-8 max-w-2xl text-xs leading-relaxed text-mute">
        Payments are handled by Paddle, our reseller and merchant of record, so they also take care of sales tax and VAT. Your card details go to Paddle, never to Regulars.
        Each person in the workspace is one seat; when someone joins or leaves, the next bill adjusts automatically.
      </p>
    </div>
  )
}
