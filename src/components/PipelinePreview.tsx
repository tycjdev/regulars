/** A static picture of the deals board we are building in M3, using the café from the TYCJ videos. */
const COLUMNS = [
  {
    stage: 'Lead',
    accent: 'bg-slate-400',
    deals: [
      { name: 'Office coffee for Northside Dental', value: '₱18,000/mo' },
      { name: 'Weekend catering, Ana’s wedding', value: '₱42,000' },
    ],
  },
  {
    stage: 'Proposal',
    accent: 'bg-amber',
    deals: [{ name: 'Bulk beans for Leo’s bakery', value: '₱9,500/mo' }],
  },
  {
    stage: 'Won',
    accent: 'bg-won',
    deals: [{ name: 'Maya’s team, daily latte order', value: '₱6,200/mo' }],
  },
]

export function PipelinePreview() {
  return (
    <figure className="rounded-2xl border border-line bg-white p-4 shadow-xl shadow-ink/5">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-sm font-semibold">Deals · The Corner Café</span>
        <span className="rounded-full bg-brand/10 px-2.5 py-0.5 text-xs font-semibold text-brand-dark">Preview</span>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {COLUMNS.map((col) => (
          <div key={col.stage} className="rounded-xl bg-cream p-2.5">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-sub">
              <span className={`h-2 w-2 rounded-full ${col.accent}`} />
              {col.stage}
            </div>
            <ul className="space-y-2">
              {col.deals.map((d) => (
                <li key={d.name} className="rounded-lg border border-line bg-white p-2.5 text-xs shadow-sm">
                  <p className="font-medium leading-snug">{d.name}</p>
                  <p className="mt-1 font-semibold text-sub">{d.value}</p>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <figcaption className="sr-only">An example deals board with Lead, Proposal and Won columns for a café.</figcaption>
    </figure>
  )
}
