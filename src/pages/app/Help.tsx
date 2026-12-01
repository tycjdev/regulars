import { COMMIT, VERSION } from '../../lib/version'
import { useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { PlayCircle } from 'lucide-react'
import { PageHeader } from '../../components/ui'
import { STALE_DAYS } from '../../lib/types'
import { useWorkspace } from './WorkspaceLayout'

type Topic = { id: string; title: string; items: { q: string; a: React.ReactNode }[] }

/** Plain answers to the questions people actually ask, one section per part of the app. "?" links land on a section. */
export default function Help() {
  const { workspace } = useWorkspace()
  const navigate = useNavigate()
  const { hash } = useLocation()
  // A "?" link lands on its section, and opens the first question there.
  useEffect(() => {
    const el = hash ? document.getElementById(hash.slice(1)) : null
    if (!el) return
    el.scrollIntoView({ block: 'start' })
    el.querySelector('details')?.setAttribute('open', '')
  }, [hash])
  const base = `/app/w/${workspace.id}`
  const go = (to: string, label: string) => <Link to={`${base}${to}`} className="font-semibold text-brand hover:underline">{label}</Link>

  const topics: Topic[] = [
    { id: 'contacts', title: 'Contacts and companies', items: [
      { q: 'How do I bring in the customers I already have?', a: <>Save your spreadsheet as a CSV file and use {go('/contacts/import', 'Import')}. Regulars guesses which column is which; you can change any guess. It's all or nothing: one broken row and nothing is imported, so you never get half a list. Duplicate emails are skipped.</> },
      { q: 'What are tags, and where do the ones beside the search come from?', a: <>A tag is a short label like “wholesale” or “vip”. A contact can have up to 20. The row beside the search shows the 8 most-used tags with their counts; the rest are under “+ more”. A tag disappears from the row by itself when no contact has it any more.</> },
      { q: 'Can I save a filter I use often?', a: <>Yes. Set the search, company or tag, then <strong>Save this view</strong>. Your views are yours alone, follow you to any device, and you can keep up to 20.</> },
      { q: 'How do I change many contacts at once?', a: <>Tick them (or tick all), then add a tag, remove a tag, export or delete them in one go. The activity log records it as one entry.</> },
      { q: 'I have the same person twice. What now?', a: <>Open the one to keep. If Regulars spots a match (same email, phone or name), it says so with a <strong>Merge into this one</strong> button; otherwise use <strong>Same person twice?</strong> at the bottom. The other contact's timeline, tasks and deals move over, empty details are filled in, then it's deleted.</> },
    ] },
    { id: 'deals', title: 'Deals and the board', items: [
      { q: 'How do I move a deal?', a: <>Drag the card to another column, or to any spot in it: the top half of a card puts it before that card, the bottom half after it. With a keyboard: focus a card, press Space, then left and right move it a column and up and down move it past one card; press Space again to drop it. Everyone on the team sees the move straight away.</> },
      { q: 'What is the owner on a deal?', a: <>The teammate responsible for it. It's whoever added the deal, until someone changes it on the deal page. <strong>My deals</strong> on the board shows only yours.</> },
      { q: 'What does “quiet” mean on a card?', a: <>The deal is still open but nothing about it has changed for {STALE_DAYS} days or more. It's a nudge to follow up.</> },
      { q: 'How is the forecast worked out?', a: <>It takes open deals expected to close this month and counts each at its stage's chance of winning: Lead 10%, Contacted 25%, Proposal 60%. A $1,000 deal in Proposal counts as $600. Add an expected close date to a deal to include it.</> },
      { q: 'Why does it ask why a deal was lost?', a: <>So you can spot a pattern: if most deals are lost on price, that's worth knowing. Answering is optional, and the answers show on Home.</> },
    ] },
    { id: 'tasks', title: 'Tasks and the morning email', items: [
      { q: 'When does the reminder email come?', a: <>At 8 am in your workspace's timezone, only on days you have tasks due or overdue. Turn it off in {go('/settings', 'Settings')}.</> },
      { q: 'Who sees my tasks?', a: <>Everyone on the team can see all tasks; <strong>Mine</strong> shows just the ones for you.</> },
    ] },
    { id: 'lead-form', title: 'The lead form for your website', items: [
      { q: 'What does it do?', a: <>Customers fill in a short form (name, email or phone, message). Each enquiry arrives as a contact, or joins the existing one with that email, with the message on their timeline and a reply task due that day.</> },
      { q: 'How do I put it on my website?', a: <>Owners and admins: {go('/settings', 'Settings')} → <strong>Lead form for your website</strong>. Paste the snippet where the form should go, or just share the link if you don't have a website.</> },
      { q: 'What about spam?', a: <>A hidden field catches simple bots, one sender can send 5 an hour, and a business gets at most 200 a day. If a link is being abused, <strong>New link</strong> retires the old one at once.</> },
    ] },
    { id: 'ai', title: 'Ask Regulars and the AI helpers', items: [
      { q: 'What can the AI do?', a: <>Summarize a contact before you call, draft a follow-up email, and answer questions about your business in plain words in {go('/ask', 'Ask Regulars')}.</> },
      { q: 'Can the AI change my data?', a: <>No. It can only read, and only what you yourself are allowed to see. Every answer is marked as written by AI: check it before you rely on it.</> },
      { q: 'Why is there a daily limit?', a: <>Each AI answer costs real money, so every workspace gets a set number a day (shown next to the buttons). It resets at midnight in your timezone.</> },
    ] },
    { id: 'team', title: 'Team and roles', items: [
      { q: 'What can each role do?', a: <><strong>Owner</strong>: everything, including billing. <strong>Admin</strong>: everything except ownership and adding admins. <strong>Member</strong>: add and change customers, deals and tasks. <strong>Viewer</strong>: look, but not change.</> },
      { q: 'Who can see what changed?', a: <>Owners and admins see the {go('/activity', 'activity log')}: who added, changed or deleted what. The database writes it, nobody can edit or erase it, and entries are kept for 90 days.</> },
    ] },
    { id: 'data', title: 'Your data', items: [
      { q: 'Can other businesses see my data?', a: <>No. Every business's data is kept apart by the database itself, not just by the screens, and that's tested on every update.</> },
      { q: 'Can I take my data out?', a: <>Yes, any time: <strong>Export</strong> on Contacts and Deals gives you a spreadsheet file.</> },
    ] },
  ]

  return (
    <div className="max-w-3xl">
      <PageHeader eyebrow="// Help" title="How Regulars" highlight="works"
        subtitle="Short answers, by part of the app. Look for the ? next to a page title to jump to its section." />

      <div className="card mb-8 flex flex-wrap items-center justify-between gap-4 p-5">
        <nav aria-label="Help topics" className="flex flex-wrap gap-2">
          {topics.map((t) => <a key={t.id} href={`#${t.id}`} className="rounded-lg bg-soft px-3 py-1.5 text-sm font-semibold text-sub hover:text-brand">{t.title}</a>)}
        </nav>
        <button type="button" onClick={() => navigate(`${base}?tour=1`)} className="inline-flex items-center gap-1.5 text-sm font-bold text-brand hover:underline">
          <PlayCircle size={16} aria-hidden="true" />Take the tour again
        </button>
      </div>

      <div className="space-y-10">
        {topics.map((t) => (
          <section key={t.id} id={t.id} aria-labelledby={`${t.id}-h`} className="scroll-mt-20">
            <h2 id={`${t.id}-h`} className="mb-4 text-xl font-extrabold tracking-tight">{t.title}</h2>
            <div className="card divide-y-2 divide-line overflow-hidden">
              {t.items.map((i) => (
                <details key={i.q} className="group px-5 py-4 open:bg-soft/50">
                  <summary className="cursor-pointer list-none font-semibold text-ink marker:hidden group-open:text-brand">{i.q}</summary>
                  <p className="mt-2 text-[15px] leading-relaxed text-sub">{i.a}</p>
                </details>
              ))}
            </div>
          </section>
        ))}
      </div>

      <p className="mt-10 font-mono text-xs font-semibold text-mute">
        Regulars {VERSION} <span title="The build you're using">({COMMIT})</span> · <Link to="/changelog" target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">What&rsquo;s new</Link>
      </p>
    </div>
  )
}
