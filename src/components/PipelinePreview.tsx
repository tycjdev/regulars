/** A static picture of the deals board we are building in M3, using the café from the TYCJ videos. */
const COLUMNS = [
  {
    stage: 'Lead',
    dot: 'bg-slate-400',
    deals: [
      { name: 'Office coffee for Northside Dental', value: 350, monthly: true, who: 'N' },
      { name: 'Weekend catering, Ana’s wedding', value: 820, monthly: false, who: 'A' },
    ],
  },
  {
    stage: 'Proposal',
    dot: 'bg-amber',
    deals: [{ name: 'Bulk beans for Leo’s bakery', value: 190, monthly: true, who: 'L' }],
  },
  {
    stage: 'Won',
    dot: 'bg-won',
    deals: [{ name: 'Maya’s team, daily latte order', value: 120, monthly: true, who: 'M' }],
  },
]

const usd = (n: number) => `$${n.toLocaleString('en-US')}`

export function PipelinePreview() {
  return (
    <figure className="overflow-hidden rounded-[20px] border-2 border-white/10 bg-white text-ink shadow-float">
      <div className="flex items-center gap-3 border-b-2 border-line bg-soft px-4 py-3">
        <span className="flex gap-1.5" aria-hidden="true">
          <span className="h-3 w-3 rounded-full bg-[#ff5f57]" />
          <span className="h-3 w-3 rounded-full bg-[#febc2e]" />
          <span className="h-3 w-3 rounded-full bg-[#28c840]" />
        </span>
        <span className="truncate font-mono text-xs font-semibold text-mute">crm.tycj.dev / the-corner-cafe / deals</span>
      </div>

      <div className="p-4 sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <span className="font-bold">Deals</span>
          <span className="rounded-lg bg-amber/20 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-dark">LIVE IN THE APP</span>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {COLUMNS.map((col) => (
            <div key={col.stage} className="min-w-0 rounded-xl bg-soft p-2 sm:p-2.5">
              <div className="mb-2 flex items-center justify-between gap-1 px-0.5">
                <span className="flex min-w-0 items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-sub sm:text-[11px]">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${col.dot}`} />
                  <span className="truncate">{col.stage}</span>
                </span>
                <span className="hidden font-mono text-[11px] font-semibold text-mute sm:inline">
                  {usd(col.deals.reduce((s, d) => s + d.value, 0))}
                </span>
              </div>
              <ul className="space-y-2">
                {col.deals.map((d) => (
                  <li key={d.name} className="rounded-lg border-2 border-line bg-white p-2 sm:p-2.5">
                    <p className="text-[11px] font-semibold leading-snug sm:text-xs">{d.name}</p>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="font-mono text-[11px] font-semibold text-ink">
                        {usd(d.value)}{d.monthly && <span className="text-mute">/mo</span>}
                      </span>
                      <span className="hidden h-5 w-5 items-center justify-center rounded-md bg-brand-tint text-[10px] font-bold text-brand-dark sm:inline-flex" aria-hidden="true">{d.who}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <figcaption className="sr-only">An example deals board with Lead, Proposal and Won columns for a café.</figcaption>
    </figure>
  )
}
