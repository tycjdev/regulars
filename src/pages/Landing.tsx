import { Contact, SquareKanban, BellRing, ShieldCheck, FileSpreadsheet, Sparkles, Globe, Check, ArrowRight, ChevronDown, Play } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { Github, Youtube } from '../components/BrandIcons'
import { Logo } from '../components/Logo'
import { HeroVideo, type HeroVideoHandle } from '../components/HeroVideo'
import { MILESTONES, LINKS } from '../data/roadmap'

const FEATURES = [
  { icon: Contact, title: 'Contacts & companies', text: 'Every customer, the business they belong to, and everything you know about them.', when: 'M2' },
  { icon: SquareKanban, title: 'Deals pipeline', text: 'Drag deals from lead to won, in your own currency. Your whole team sees changes live.', when: 'M3' },
  { icon: BellRing, title: 'Tasks & reminders', text: 'Never forget a follow-up. Reminders land in your inbox.', when: 'M4' },
  { icon: ShieldCheck, title: 'Your data, kept separate', text: 'Each company’s data is locked to that company by the database itself.', when: 'M1' },
  { icon: FileSpreadsheet, title: 'Import & export', text: 'Bring your spreadsheet in, take your data out. It’s yours.', when: 'M5' },
  { icon: Sparkles, title: 'AI helpers', text: 'Summarize a customer, draft a follow-up, or ask about your business in plain words.', when: 'M9' },
]

function ExternalLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  )
}

function SectionTitle({ eyebrow, title, children }: { eyebrow: string; title: string; children: React.ReactNode }) {
  return (
    <div className="max-w-2xl">
      <p className="eyebrow text-brand">{eyebrow}</p>
      <h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h2>
      <span className="uline mt-4" />
      <p className="mt-5 text-[15px] leading-relaxed text-sub sm:text-base">{children}</p>
    </div>
  )
}

const BTN = 'inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-[15px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-4'

export default function Landing() {
  const done = MILESTONES.filter((m) => m.status === 'done').length
  const pct = Math.round((done / MILESTONES.length) * 100)
  const tour = useRef<HeroVideoHandle>(null)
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
              <span className="hidden font-mono text-[11px] font-semibold text-white/45 sm:inline">BY TYCJ</span>
            </a>
            <div className="flex items-center gap-1 text-sm font-semibold sm:gap-2">
              <a href="#features" className="hidden rounded-lg px-3 py-2 text-white/70 hover:text-white md:inline">Features</a>
              <a href="#roadmap" className="hidden rounded-lg px-3 py-2 text-white/70 hover:text-white md:inline">Roadmap</a>
              <ExternalLink href={LINKS.github} className="hidden rounded-lg px-3 py-2 text-white/70 hover:text-white md:inline">GitHub</ExternalLink>
              <Link to="/login" className="rounded-xl border-2 border-white/20 px-4 py-2 font-bold text-white hover:border-white/50">Log in</Link>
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
                A simple CRM for small businesses: your customers, your deals and your follow-ups in one place. No 200-page manual.
              </p>
              <div className="mt-9 flex flex-wrap gap-3">
                <Link to="/signup" className={`${BTN} bg-brand text-white hover:bg-brand-dark focus-visible:ring-brand/40`}>
                  Try it free <ArrowRight size={18} aria-hidden="true" />
                </Link>
                <button type="button" onClick={() => tour.current?.playWithSound()} className={`${BTN} border-2 border-white/20 text-white hover:border-white/50 focus-visible:ring-white/30`}>
                  <Play size={18} aria-hidden="true" /> Watch the 1-minute tour
                </button>
              </div>
              <ExternalLink href={LINKS.youtube} className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-white/60 hover:text-white">
                <Youtube size={16} /> Watch it being built, one episode at a time
              </ExternalLink>
              <div className="mt-10 max-w-sm">
                <p className="font-mono text-xs font-semibold text-white/60">
                  BUILT IN PUBLIC · <span className="text-white">{done} of {MILESTONES.length} milestones done</span>
                </p>
                <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                  <div className="h-full rounded-full bg-amber" style={{ width: `${pct}%` }} />
                </div>
              </div>
            </div>
            <HeroVideo ref={tour} />
          </section>
        </main>
      </div>

      <section id="features" className="py-20 md:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionTitle eyebrow="// What it will do" title="The useful part of a big CRM">
            Everything a small team needs to keep track of customers, and nothing it doesn’t. Each feature ships in its own milestone.
          </SectionTitle>
          <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, text, when }) => (
              <li key={title} className="card p-7 transition-[transform,box-shadow] duration-200 hover:-translate-y-[3px] hover:shadow-card-hover motion-reduce:hover:translate-y-0">
                <div className="flex items-start justify-between">
                  <span className="inline-flex h-12 w-12 items-center justify-center rounded-[14px] bg-brand-tint text-brand">
                    <Icon size={24} strokeWidth={2.25} aria-hidden="true" />
                  </span>
                  <span className="rounded-lg bg-soft px-2 py-1 font-mono text-[11px] font-semibold text-sub">{when}</span>
                </div>
                <h3 className="mt-5 text-lg font-bold">{title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-sub">{text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="roadmap" className="border-y-2 border-line bg-soft py-20 md:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionTitle eyebrow="// Roadmap" title="One milestone at a time">
            Each one ships, gets tested, and becomes an episode on the TYCJ channel. Open any milestone to see its checklist.
          </SectionTitle>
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

      <section className="px-4 py-20 sm:px-6 md:py-28">
        <div className="surface-grid mx-auto max-w-6xl overflow-hidden rounded-[28px] px-6 py-14 sm:px-12 md:py-16">
          <p className="eyebrow text-amber">&gt;_ Built in public, with AI</p>
          <h2 className="mt-4 max-w-2xl text-3xl font-extrabold tracking-tight sm:text-4xl">From an empty folder to a real product.</h2>
          <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-white/75 sm:text-base">
            AI is the pair programmer. Every step is explained simply on the TYCJ channel, and all the code is open.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <ExternalLink href={`${LINKS.youtube}?sub_confirmation=1`} className={`${BTN} bg-[#E11D48] text-white hover:bg-[#BE123C] focus-visible:ring-white/30`}>
              <Youtube size={18} /> Subscribe on YouTube
            </ExternalLink>
            <ExternalLink href={LINKS.kofi} className={`${BTN} bg-amber text-ink hover:bg-[#E5A42E] focus-visible:ring-white/30`}>
              <span aria-hidden="true">☕</span> Buy me a coffee
            </ExternalLink>
            <ExternalLink href={LINKS.site} className={`${BTN} border-2 border-white/20 text-white hover:border-white/50 focus-visible:ring-white/30`}>
              <Globe size={18} aria-hidden="true" /> tycj.dev
            </ExternalLink>
            <ExternalLink href={LINKS.github} className={`${BTN} border-2 border-white/20 text-white hover:border-white/50 focus-visible:ring-white/30`}>
              <Github /> GitHub
            </ExternalLink>
          </div>
        </div>
      </section>

      <footer className="border-t-2 border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-sub sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span className="flex items-center gap-2.5"><Logo size={22} /><span className="font-semibold text-ink">Regulars</span><span className="font-mono text-xs text-mute">© 2026 TYCJ</span></span>
          <span className="flex flex-wrap items-center gap-x-5 gap-y-2 font-semibold">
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
