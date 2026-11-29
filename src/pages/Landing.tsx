import { Contact, SquareKanban, BellRing, ShieldCheck, FileSpreadsheet, Sparkles, Globe, Check } from 'lucide-react'
import { Link } from 'react-router'
import { Github, Youtube } from '../components/BrandIcons'
import { Logo } from '../components/Logo'
import { PipelinePreview } from '../components/PipelinePreview'
import { MILESTONES, LINKS } from '../data/roadmap'

const FEATURES = [
  { icon: Contact, title: 'Contacts & companies', text: 'Every customer, the business they belong to, and everything you know about them.', when: 'M2' },
  { icon: SquareKanban, title: 'Deals pipeline', text: 'Drag deals from lead to won. Your whole team sees changes live.', when: 'M3' },
  { icon: BellRing, title: 'Tasks & reminders', text: 'Never forget a follow-up. Reminders land in your inbox.', when: 'M4' },
  { icon: ShieldCheck, title: 'Your data, kept separate', text: 'Each company’s data is locked to that company by the database itself.', when: 'M1' },
  { icon: FileSpreadsheet, title: 'Import & export', text: 'Bring your spreadsheet in, take your data out. It’s yours.', when: 'M5' },
  { icon: Sparkles, title: 'AI helpers', text: 'Summarize a customer’s history or draft a follow-up in one click.', when: 'M9' },
]

function ExternalLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  )
}

export default function Landing() {
  const done = MILESTONES.filter((m) => m.status === 'done').length
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:rounded focus:bg-white focus:px-3 focus:py-2">
        Skip to content
      </a>
      <header className="border-b border-line bg-cream/80 backdrop-blur">
        <nav className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6" aria-label="Main">
          <a href="/" className="flex items-center gap-2.5 font-bold" aria-label="Regulars home">
            <Logo />
            <span className="text-lg">Regulars</span>
            <span className="hidden text-xs font-medium text-sub sm:inline">by TYCJ</span>
          </a>
          <div className="flex items-center gap-1 text-sm font-medium sm:gap-5">
            <a href="#features" className="hidden px-2 py-1 text-sub hover:text-ink sm:inline">Features</a>
            <a href="#roadmap" className="hidden px-2 py-1 text-sub hover:text-ink sm:inline">Roadmap</a>
            <ExternalLink href={LINKS.github} className="hidden px-2 py-1 text-sub hover:text-ink sm:inline">GitHub</ExternalLink>
            <Link to="/login" className="px-2 py-1 text-sub hover:text-ink">Log in</Link>
            <Link to="/signup" className="rounded-lg bg-ink px-3.5 py-2 text-white hover:bg-ink/85">
              Try it free
            </Link>
          </div>
        </nav>
      </header>

      <main id="main">
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 md:grid-cols-2 md:py-24">
          <div>
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1 text-xs font-semibold text-sub">
              <span className="h-2 w-2 rounded-full bg-amber" /> Being built in public · {done} of {MILESTONES.length} milestones done
            </p>
            <h1 className="text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              Know your <span className="text-brand">regulars</span>.
            </h1>
            <p className="mt-5 max-w-lg text-lg leading-relaxed text-sub">
              A simple CRM for small businesses: your customers, your deals and your follow-ups in one place. No 200-page manual.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ExternalLink href={LINKS.youtube} className="inline-flex items-center gap-2 rounded-lg bg-brand px-5 py-3 font-semibold text-white hover:bg-brand-dark">
                <Youtube size={18} /> Watch it being built
              </ExternalLink>
              <ExternalLink href={LINKS.github} className="inline-flex items-center gap-2 rounded-lg border border-line bg-white px-5 py-3 font-semibold hover:border-ink/30">
                <Github /> See the code
              </ExternalLink>
            </div>
          </div>
          <PipelinePreview />
        </section>

        <section id="features" className="border-y border-line bg-white py-16 md:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="text-3xl font-bold tracking-tight">What it will do</h2>
            <p className="mt-3 max-w-2xl text-sub">The core of a big-company CRM, without the complexity. Each feature ships in its own milestone.</p>
            <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map(({ icon: Icon, title, text, when }) => (
                <li key={title} className="rounded-2xl border border-line bg-cream/60 p-6">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-brand text-white">
                      <Icon size={22} aria-hidden="true" />
                    </span>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-sub">{when}</span>
                  </div>
                  <h3 className="mt-4 text-lg font-semibold">{title}</h3>
                  <p className="mt-1.5 leading-relaxed text-sub">{text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="roadmap" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-20">
          <h2 className="text-3xl font-bold tracking-tight">Roadmap</h2>
          <p className="mt-3 max-w-2xl text-sub">One milestone at a time. Each one ships, gets tested, and becomes an episode on the channel.</p>
          <ol className="mt-10 grid gap-3 md:grid-cols-2" aria-label="Milestones">
            {MILESTONES.map((m) => (
              <li key={m.id} className="flex gap-4 rounded-xl border border-line bg-white p-4">
                <span
                  className={`flex h-9 w-12 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                    m.status === 'done' ? 'bg-won text-white' : m.status === 'now' ? 'bg-amber text-ink' : 'bg-cream text-sub'
                  }`}
                >
                  {m.status === 'done' ? <Check size={16} aria-label="Done" /> : m.id}
                </span>
                <div>
                  <p className="font-semibold">
                    <span className="sr-only">{m.id}: </span>
                    {m.title}
                  </p>
                  <p className="mt-0.5 text-sm leading-relaxed text-sub">{m.summary}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="bg-ink py-16 text-white md:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="text-3xl font-bold tracking-tight">Built in public, with AI</h2>
            <p className="mt-3 max-w-2xl text-white/75">
              Regulars is being built from an empty folder to a real product, with AI as the pair programmer. Every step is explained simply on the TYCJ channel.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ExternalLink href={LINKS.youtube} className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-3 font-semibold text-ink hover:bg-white/90">
                <Youtube /> YouTube
              </ExternalLink>
              <ExternalLink href={LINKS.site} className="inline-flex items-center gap-2 rounded-lg border border-white/25 px-5 py-3 font-semibold hover:border-white/60">
                <Globe size={18} aria-hidden="true" /> tycj.dev
              </ExternalLink>
              <ExternalLink href={LINKS.github} className="inline-flex items-center gap-2 rounded-lg border border-white/25 px-5 py-3 font-semibold hover:border-white/60">
                <Github /> GitHub
              </ExternalLink>
            </div>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-sm text-sub sm:flex-row sm:justify-between sm:px-6">
        <span>© 2026 TYCJ · Regulars</span>
        <a href={`mailto:${LINKS.email}`} className="hover:text-ink">{LINKS.email}</a>
      </footer>
    </>
  )
}
