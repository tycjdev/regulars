import { Contact, BellRing, ShieldCheck, FileSpreadsheet, Users, Smartphone, Check, ArrowRight, ChevronDown, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Github, Youtube } from '../components/BrandIcons'
import { Logo } from '../components/Logo'
import { HeroVideo } from '../components/HeroVideo'
import { MILESTONES, LINKS } from '../data/roadmap'
import { PLAN_LIMITS } from '../data/pricing'
import { PRO_PRICE_PER_USER, SANDBOX } from '../lib/paddle'

/** The four things a business owner should see first, each with a real screenshot of the app. */
const SHOWCASE = [
  { eyebrow: '// Deals', title: 'See every sale in one place', img: '/shots/regulars-board.webp', w: 895, h: 500,
    alt: 'The deals board: open and won totals at the top, then columns of deal cards with a total on each column',
    text: 'Each deal is a card. Drag it along as it moves from first hello to paid, and the totals update as you go. Deals nobody has touched in two weeks get a gentle “quiet” flag, so nothing slips.' },
  { eyebrow: '// Customers', title: 'Remember everything about everyone', img: '/shots/regulars-summary.webp', w: 825, h: 590,
    alt: 'A customer’s page with a short AI summary of their deals and tasks, next to their timeline',
    text: 'Calls, emails, meetings and notes land on one timeline per customer. Before you pick up the phone, one click gives you a short summary, or a follow-up email ready to edit.' },
  { eyebrow: '// Enquiries', title: 'New enquiries come straight in', img: '/shots/regulars-form.webp', w: 900, h: 715,
    alt: 'A simple “Contact Blue Road” enquiry form with name, email, phone and message',
    text: 'Put a form on your website, or share a link if you don’t have one. Every enquiry becomes a contact, with the message on their timeline and a task to reply that day.' },
  { eyebrow: '// This month', title: 'Know what’s coming in', img: '/shots/regulars-forecast.webp', w: 515, h: 345,
    alt: 'The forecast card: what will likely close this month, and how many open deals have gone quiet',
    text: 'The dashboard shows what will likely close this month, weighted by how far each deal has got, and flags the deals that have gone quiet. Why deals were lost and who won what sit right next to it.' },
]

const FEATURES = [
  { icon: Contact, title: 'Contacts & companies', text: 'Every customer, the business they work for, and your own fields for anything else you track.' },
  { icon: BellRing, title: 'A morning email', text: 'At 8 am you get the follow-ups due today. Nothing to remember, nothing to check.' },
  { icon: Users, title: 'Your whole team', text: 'Invite people as members or admins. Everyone sees changes as they happen, and each change is logged.' },
  { icon: FileSpreadsheet, title: 'Bring your spreadsheet', text: 'Import your customer list in a minute. Export everything back out whenever you like. It’s yours.' },
  { icon: ShieldCheck, title: 'Private by design', text: 'Each business’s data is locked to that business by the database itself, not just by the screens.' },
  { icon: Smartphone, title: 'Works on your phone', text: 'Tap to call, text or email a customer. Every page fits a phone, no app to install.' },
]

const FAQ = [
  { q: 'Is this a real CRM or a demo?', a: 'Both. Regulars is a complete CRM, and this site is a live demo of it. Use made-up customers here: the demo is for trying things out, and its data isn’t backed up. To use Regulars for your business, run your own copy.' },
  { q: 'Does trying it cost anything?', a: 'No. Sign up and try every feature. Pro runs on test cards here, so nothing is ever charged.' },
  { q: 'How do I run my own copy?', a: 'Follow the step-by-step guide on GitHub. You need a Supabase account and a Cloudflare account, and both have free plans. Email, AI and payments are optional extras.' },
  { q: 'What happens when I reach a limit?', a: 'Nothing is deleted. You just can’t add more of that thing until you upgrade or tidy up. On your own copy, you set the limits.' },
  { q: 'Can I take my data with me?', a: 'Yes, any time. Export contacts and deals to a spreadsheet, and delete your workspace and your account yourself.' },
  { q: 'Who can see the data in a workspace?', a: 'Only the people invited to it. Each workspace is kept apart by the database itself, and the AI only reads your workspace when you ask it something.' },
]

function ExternalLink({ href, children, className, 'aria-label': label }: { href: string; children: React.ReactNode; className?: string; 'aria-label'?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className} aria-label={label} title={label}>
      {children}
    </a>
  )
}

function SectionTitle({ eyebrow, title, id, children }: { eyebrow: string; title: string; id?: string; children: React.ReactNode }) {
  return (
    <div className="max-w-2xl">
      <p className="eyebrow text-brand">{eyebrow}</p>
      <h2 id={id} className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h2>
      <span className="uline mt-4" />
      <p className="mt-5 text-[15px] leading-relaxed text-sub sm:text-base">{children}</p>
    </div>
  )
}

const n = (x: number) => x.toLocaleString('en-US')
function planList(id: keyof typeof PLAN_LIMITS) {
  const p = PLAN_LIMITS[id]
  return [`Up to ${n(p.contacts)} contacts`, `${n(p.companies)} companies and ${n(p.deals)} deals`, `${p.fields} custom fields`,
    `${p.ai} AI requests a day`, id === 'free' ? 'Every feature, for your whole team' : 'Everything in Free, with room to grow']
}

/** One plan as a compact column: name and price on one line, the limits as a short list. */
function Plan({ name, price, per, items, featured = false }:
  { name: string; price: string; per: string; items: string[]; featured?: boolean }) {
  return (
    <div className={`rounded-2xl border-2 bg-white p-6 ${featured ? 'border-brand' : 'border-line'}`}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="text-lg font-bold">{name}</h3>
        <span className="text-2xl font-extrabold tracking-tight">{price}</span>
        <span className="text-sm text-sub">{per}</span>
      </div>
      <ul className="mt-4 space-y-2 text-[15px]">
        {items.map((i) => (
          <li key={i} className="flex items-start gap-2.5"><Check size={17} strokeWidth={3} aria-hidden="true" className="mt-0.5 shrink-0 text-won" />{i}</li>
        ))}
      </ul>
    </div>
  )
}

const BTN = 'inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-[15px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-4'

type Shot = (typeof SHOWCASE)[number]

/** A product screenshot that opens nearly full screen. Escape, the close button, or a click outside dismisses it. */
function ShotLightbox({ shot, onClose }: { shot: Shot; onClose: () => void }) {
  const closeBtn = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeBtn.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'Tab') { e.preventDefault(); closeBtn.current?.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => { document.body.style.overflow = previous; document.removeEventListener('keydown', onKey) }
  }, [onClose])
  return (
    <div className="fixed inset-0 z-[60] overflow-auto bg-ink/80" onMouseDown={onClose}>
      <div className="flex min-h-full w-max min-w-full items-center justify-center px-3 pb-8 pt-16 sm:w-auto sm:p-8">
        <div role="dialog" aria-modal="true" aria-labelledby="shot-caption" onMouseDown={(e) => e.stopPropagation()}>
          <img src={shot.img} alt={shot.alt} width={shot.w} height={shot.h}
            className="h-auto w-[1200px] max-w-none rounded-2xl border-2 border-white/15 bg-white sm:max-h-[85vh] sm:w-auto sm:max-w-[min(1200px,92vw)]" />
          <p id="shot-caption" className="mt-3 text-center text-sm font-semibold text-white">{shot.title}</p>
          <button ref={closeBtn} type="button" onClick={onClose} aria-label="Close"
            className="fixed right-3 top-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white text-ink shadow-lg hover:bg-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  )
}

export default function Landing() {
  const done = MILESTONES.filter((m) => m.status === 'done').length
  const pct = Math.round((done / MILESTONES.length) * 100)
  const [shot, setShot] = useState<Shot | null>(null)
  const shotButton = useRef<HTMLButtonElement | null>(null)
  const closeShot = useCallback(() => { setShot(null); shotButton.current?.focus() }, [])
  // A link like crm.tycj.dev/#m10 opens that milestone's checklist and scrolls to it.
  useEffect(() => {
    const id = window.location.hash.slice(1)
    const card = id && MILESTONES.some((m) => m.id.toLowerCase() === id) ? document.getElementById(id) : null
    const details = card?.querySelector('details')
    if (!details) return
    details.open = true
    // The browser restores the scroll position when the page finishes loading, so scroll again after that.
    const go = () => card!.scrollIntoView()
    go()
    if (document.readyState !== 'complete') {
      window.addEventListener('load', () => requestAnimationFrame(go), { once: true })
    }
  }, [])
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-ink">
        Skip to content
      </a>

      <div className="surface-grid">
        <header>
          <nav className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6" aria-label="Main">
            <a href="/" className="flex items-center gap-2.5 font-bold" aria-label="Regulars home">
              <Logo size={34} />
              <span className="text-lg">Regulars</span>
            </a>
            <div className="flex items-center gap-1 text-sm font-semibold sm:gap-2">
              <a href="#features" className="hidden rounded-lg px-3 py-2 text-white/70 hover:text-white md:inline">Features</a>
              <a href="#pricing" className="hidden rounded-lg px-3 py-2 text-white/70 hover:text-white md:inline">Pricing</a>
              <a href="#faq" className="hidden rounded-lg px-3 py-2 text-white/70 hover:text-white md:inline">Questions</a>
              <span className="mx-1 hidden h-6 w-px bg-white/15 md:block" aria-hidden="true" />
              <Link to="/changelog" target="_blank" rel="noopener noreferrer" className="whitespace-nowrap rounded-xl px-3 py-2 font-bold text-white/80 hover:text-white sm:px-4">Changelog</Link>
              <Link to="/login" className="whitespace-nowrap rounded-xl border-2 border-white/20 px-3.5 py-2 font-bold text-white hover:border-white/50 sm:px-4">Log in</Link>
            </div>
          </nav>
        </header>

        <main id="main">
          <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-20 pt-10 sm:px-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] md:pb-28 md:pt-16">
            <div>
              <p className="eyebrow text-amber">&gt;_ CRM for small businesses</p>
              <h1 className="mt-5 text-5xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">
                Know your <span className="text-amber">regulars</span>.
              </h1>
              <p className="mt-6 max-w-lg text-lg leading-relaxed text-white/75">
                A simple, open-source CRM for small businesses. Your customers, your deals and your follow-ups in one place. Try the live demo, or run your own copy.
              </p>
              <div className="mt-9 flex flex-wrap gap-3">
                <Link to="/signup" className={`${BTN} bg-brand text-white hover:bg-brand-dark focus-visible:ring-brand/40`}>
                  Try the live demo <ArrowRight size={18} aria-hidden="true" />
                </Link>
                <ExternalLink href={`${LINKS.github}/blob/main/SELF-HOSTING.md`} className={`${BTN} border-2 border-white/20 text-white hover:border-white/50 focus-visible:ring-white/30`}>
                  <Github size={18} /> Run your own copy
                </ExternalLink>
              </div>
              <p className="mt-5 font-mono text-xs font-semibold text-white/60">LIVE DEMO · OPEN SOURCE · WORKS ON YOUR PHONE</p>
            </div>
            <HeroVideo />
          </section>
        </main>
      </div>

      <section aria-labelledby="who-h" className="border-b-2 border-line bg-soft py-14">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 id="who-h" className="max-w-3xl text-2xl font-extrabold tracking-tight sm:text-3xl">
            Your customers live in a notebook, a spreadsheet and three chat apps. <span className="text-brand">Bring them home.</span>
          </h2>
          <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-sub sm:text-base">
            Made for cafés, studios, shops, agencies and trades: small teams who sell to the same people again and again, and don&rsquo;t have time to learn a big CRM.
          </p>
        </div>
      </section>

      <section id="features" className="scroll-mt-4 py-20 md:py-28">
        <div className="mx-auto max-w-6xl space-y-20 px-4 sm:px-6 md:space-y-28">
          {SHOWCASE.map((f, i) => (
            <div key={f.title} className={`grid items-center gap-8 md:gap-12 ${i % 2 ? 'md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]' : 'md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]'}`}>
              <div className={i % 2 ? 'md:order-2' : ''}>
                <p className="eyebrow text-brand">{f.eyebrow}</p>
                <h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">{f.title}</h2>
                <span className="uline mt-4" />
                <p className="mt-5 text-[15px] leading-relaxed text-sub sm:text-base">{f.text}</p>
              </div>
              <button type="button" aria-label={`Enlarge: ${f.alt}`} onClick={(e) => { shotButton.current = e.currentTarget; setShot(f) }}
                className="cursor-zoom-in rounded-2xl text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/40">
                <img src={f.img} alt={f.alt} width={f.w} height={f.h} loading="lazy" decoding="async"
                  className="h-auto w-full rounded-2xl border-2 border-line bg-white shadow-[0_24px_60px_rgba(17,24,39,.12)]" />
              </button>
            </div>
          ))}
        </div>
      </section>
      {shot && <ShotLightbox shot={shot} onClose={closeShot} />}

      <section aria-labelledby="more-h" className="border-y-2 border-line bg-soft py-20 md:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionTitle eyebrow="// And the rest" title="Everything a small team needs" id="more-h">
            And nothing it doesn&rsquo;t. No 200-page manual, no setup consultant.
          </SectionTitle>
          <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="card p-7">
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-[14px] bg-brand-tint text-brand">
                  <Icon size={24} strokeWidth={2.25} aria-hidden="true" />
                </span>
                <h3 className="mt-5 text-lg font-bold">{title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-sub">{text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="pricing" aria-labelledby="pricing-h" className="scroll-mt-4 py-16 md:py-20">
        <div className="mx-auto grid max-w-6xl items-start gap-8 px-4 sm:px-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,2fr)] lg:gap-12">
          <div>
            <p className="eyebrow text-brand">// Plans</p>
            <h2 id="pricing-h" className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">Free and Pro, both in the demo</h2>
            <p className="mt-4 text-[15px] leading-relaxed text-sub">
              Every feature is in both; Pro simply holds more.{SANDBOX && <> Pro runs on test cards here (try 4242&nbsp;4242&nbsp;4242&nbsp;4242), so nothing is ever charged.</>} On your own copy, you set the prices and limits.
            </p>
            <Link to="/signup" className="mt-5 inline-flex items-center gap-2 font-bold text-brand hover:underline">
              Try both in the demo <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Plan name="Free" price="$0" per="in the demo" items={planList('free')} />
            <Plan name="Pro" price={`$${PRO_PRICE_PER_USER}`} per="per person / month · test card" items={planList('pro')} featured />
          </div>
        </div>
      </section>

      <section id="faq" aria-labelledby="faq-h" className="scroll-mt-4 border-t-2 border-line bg-soft py-20 md:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionTitle eyebrow="// Questions" title="Good questions" id="faq-h">
            Something else? Email <a href={`mailto:${LINKS.email}`} className="font-semibold text-brand hover:underline">{LINKS.email}</a> and a real person answers.
          </SectionTitle>
          <div className="card mt-12 max-w-4xl divide-y-2 divide-line overflow-hidden">
            {FAQ.map((f) => (
              <details key={f.q} className="group px-6 py-5 open:bg-soft/50">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-bold [&::-webkit-details-marker]:hidden">
                  {f.q}<ChevronDown size={18} aria-hidden="true" className="shrink-0 text-mute transition-transform group-open:rotate-180" />
                </summary>
                <p className="mt-3 text-[15px] leading-relaxed text-sub">{f.a}</p>
              </details>
            ))}
          </div>
          <div className="mt-12 flex flex-wrap items-center gap-4">
            <Link to="/signup" className={`${BTN} bg-brand text-white hover:bg-brand-dark focus-visible:ring-brand/40`}>
              Try the live demo <ArrowRight size={18} aria-hidden="true" />
            </Link>
            <ExternalLink href={`${LINKS.github}/blob/main/SELF-HOSTING.md`} className={`${BTN} border-2 border-line text-ink hover:border-brand focus-visible:ring-brand/30`}>
              <Github /> Run your own copy
            </ExternalLink>
          </div>
          <p className="mt-4 max-w-2xl text-sm text-sub">
            The demo is for trying things out, so please use made-up customers there. Its data isn&rsquo;t backed up and may be reset.
          </p>
        </div>
      </section>

      <section className="px-4 py-20 sm:px-6 md:py-28">
        <div className="surface-grid mx-auto max-w-6xl overflow-hidden rounded-[28px] px-6 py-14 sm:px-12 md:py-16">
          <p className="eyebrow text-amber">&gt;_ Built in public, with AI</p>
          <h2 className="mt-4 max-w-2xl text-3xl font-extrabold tracking-tight sm:text-4xl">From an empty folder to a real product.</h2>
          <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-white/75 sm:text-base">
            Regulars is built one milestone at a time, with AI as the pair programmer. Every step is explained simply on the TYCJ channel, and all the code is open.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <ExternalLink href={LINKS.episode1} className={`${BTN} bg-white text-ink hover:bg-white/90 focus-visible:ring-white/30`}>
              <Youtube size={18} /> Watch how it&rsquo;s built
            </ExternalLink>
            <ExternalLink href={`${LINKS.youtube}?sub_confirmation=1`} className={`${BTN} bg-[#FF0000] text-white hover:bg-[#CC0000] focus-visible:ring-white/30`} aria-label="Subscribe to TYCJ on YouTube">
              <Youtube size={18} /> Subscribe
            </ExternalLink>
            <ExternalLink href={LINKS.kofi} className={`${BTN} bg-amber text-ink hover:bg-[#E5A42E] focus-visible:ring-white/30`}>
              <span aria-hidden="true">☕</span> Buy me a coffee
            </ExternalLink>
            <ExternalLink href={LINKS.site} className="inline-flex h-[calc(1lh+1.5rem+4px)] w-[calc(1lh+1.5rem+4px)] shrink-0 items-center justify-center rounded-xl border-2 border-white/20 p-1 text-[15px] hover:border-white/50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/30" aria-label="TYCJ (tycj.dev)">
              <img src="/brand/tycj-logo.svg" alt="" className="h-full w-full" />
            </ExternalLink>
            <ExternalLink href="https://github.com/tycjdev/" className={`${BTN} border-2 border-white/20 text-white hover:border-white/50 focus-visible:ring-white/30`}>
              <Github /> GitHub
            </ExternalLink>
          </div>
        </div>
      </section>

      <section id="roadmap" className="scroll-mt-4 border-y-2 border-line bg-soft py-20 md:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionTitle eyebrow="// Roadmap" title="One milestone at a time">
            Each one ships, gets tested, and becomes an episode on the TYCJ channel. Open any milestone to see its checklist.
          </SectionTitle>
          <div className="mt-8 max-w-sm">
            <p className="font-mono text-xs font-semibold text-sub">
              BUILT IN PUBLIC · <span className="text-ink">{done} of {MILESTONES.length} milestones done</span>
            </p>
            <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
              <div className="h-full rounded-full bg-amber" style={{ width: `${pct}%` }} />
            </div>
          </div>
          <ol className="mt-12 grid items-start gap-3 md:grid-cols-2" aria-label="Milestones">
            {MILESTONES.map((m) => {
              const ticked = m.items.filter((i) => i.done).length
              return (
                <li key={m.id} id={m.id.toLowerCase()} className={`scroll-mt-6 rounded-2xl border-2 bg-white ${m.status === 'now' ? 'border-amber' : 'border-line'}`}>
                  <details className="group" open={m.status === 'now'}>
                    <summary className="flex cursor-pointer list-none items-start gap-4 rounded-2xl p-5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/25 [&::-webkit-details-marker]:hidden">
                      <span
                        className={`flex h-10 w-12 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-semibold ${
                          m.status === 'done' ? 'bg-won text-white' : m.status === 'now' ? 'bg-amber text-ink' : 'bg-soft text-sub'
                        }`}
                      >
                        {m.status === 'done' ? <Check size={18} strokeWidth={3} aria-label="Done" /> : m.id}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-2 font-bold">
                          <span className="sr-only">{m.id}: </span>
                          {m.title}
                          {m.status === 'now' && <span className="font-mono text-[11px] font-semibold text-amber-dark">· UP NEXT</span>}
                        </span>
                        <span className="mt-1 block text-sm leading-relaxed text-sub">{m.summary}</span>
                      </span>
                      <span className="mt-1 flex shrink-0 items-center gap-1.5 font-mono text-[11px] font-semibold text-mute">
                        {ticked}/{m.items.length}
                        <ChevronDown size={16} aria-hidden="true" className="transition-transform group-open:rotate-180" />
                      </span>
                    </summary>
                    <ul className="space-y-2 border-t-2 border-line px-5 pb-5 pt-4 sm:pl-[5.25rem]" aria-label={`${m.title} checklist`}>
                      {m.items.map((i) => (
                        <li key={i.text} className="flex items-start gap-2.5 text-sm">
                          <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded ${i.done ? 'bg-won text-white' : 'border-2 border-line bg-white'}`}>
                            {i.done && <Check size={11} strokeWidth={3.5} aria-hidden="true" />}
                          </span>
                          <span className={i.done ? 'text-ink' : 'text-sub'}>
                            {i.text}<span className="sr-only">{i.done ? ' (done)' : ' (to do)'}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </details>
                </li>
              )
            })}
          </ol>
        </div>
      </section>

      <footer className="border-t-2 border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-sub sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span className="flex items-center gap-2.5"><Logo size={22} /><span className="font-semibold text-ink">Regulars</span><span className="font-mono text-xs text-mute">© 2026 TYCJ</span></span>
          <span className="flex flex-wrap items-center gap-x-5 gap-y-2 font-semibold">
            <Link to="/changelog" className="hover:text-brand">Changelog</Link>
            <a href="#roadmap" className="hover:text-brand">Roadmap</a>
            <ExternalLink href={LINKS.youtube} className="hover:text-brand">YouTube</ExternalLink>
            <ExternalLink href={LINKS.kofi} className="hover:text-brand">Ko-fi</ExternalLink>
            <ExternalLink href={LINKS.github} className="hover:text-brand">GitHub</ExternalLink>
            <a href={`mailto:${LINKS.email}`} className="hover:text-brand">{LINKS.email}</a>
          </span>
        </div>
      </footer>
    </>
  )
}
