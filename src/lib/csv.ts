/**
 * Reading and writing CSV (the format spreadsheets export). Handles quotes, commas and line breaks inside
 * cells, Excel's byte-order mark, and semicolon or tab separated files.
 */

/** Which character separates the columns: whichever of , ; or tab appears most in the first line. */
function sniffDelimiter(text: string): string {
  const first = text.slice(0, text.search(/\r?\n/) === -1 ? undefined : text.search(/\r?\n/))
  const counts = [',', ';', '\t'].map((d) => [d, first.split(d).length - 1] as const)
  return counts.sort((a, b) => b[1] - a[1])[0][1] > 0 ? counts[0][0] : ','
}

export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '')
  const d = sniffDelimiter(text)
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++ } else quoted = false
      } else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === d) { row.push(cell); cell = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cell); rows.push(row); row = []; cell = ''
    } else cell += ch
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row) }
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

/**
 * Spreadsheet apps run cells that start with = + - @ as formulas. A contact named "=HYPERLINK(...)" could
 * do harm when someone opens the export, so those cells get a leading apostrophe (shown as plain text).
 */
const defuse = (v: string) => (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v)

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined) => {
    const s = defuse(v === null || v === undefined ? '' : String(v))
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
}

/** Ask the browser to save a CSV file. */
export function downloadCsv(filename: string, rows: (string | number | null | undefined)[][]) {
  const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** The contact fields a spreadsheet column can be imported into. */
export const IMPORT_FIELDS = [
  { key: 'name', label: 'Name', words: ['name', 'full name', 'contact', 'customer', 'client', 'nombre'] },
  { key: 'email', label: 'Email', words: ['email', 'e-mail', 'mail', 'email address'] },
  { key: 'phone', label: 'Phone', words: ['phone', 'mobile', 'cell', 'telephone', 'tel', 'number', 'contact number'] },
  { key: 'title', label: 'Job title', words: ['title', 'job title', 'position', 'role'] },
  { key: 'company', label: 'Company', words: ['company', 'organization', 'organisation', 'business', 'employer', 'account'] },
  { key: 'tags', label: 'Tags', words: ['tags', 'tag', 'labels', 'groups', 'category'] },
  { key: 'notes', label: 'Notes', words: ['notes', 'note', 'comments', 'remarks', 'description'] },
] as const

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** Best guess of which field a column header means ('' = skip). Custom fields match by their label. */
export function guessField(header: string, customLabels: { id: string; label: string }[] = []): string {
  const h = norm(header)
  if (!h) return ''
  const custom = customLabels.find((c) => norm(c.label) === h)
  if (custom) return `custom:${custom.id}`
  const exact = IMPORT_FIELDS.find((f) => (f.words as readonly string[]).includes(h))
  if (exact) return exact.key
  const partial = IMPORT_FIELDS.find((f) => f.words.some((w) => w.length > 3 && h.includes(w)))
  return partial ? partial.key : ''
}

/** Split a tags cell like "vip, wholesale; regular" into clean tags (max 20, each up to 30 characters). */
export const splitTags = (v: string) =>
  [...new Set(v.split(/[,;|]/).map((t) => t.trim().toLowerCase().slice(0, 30)).filter(Boolean))].slice(0, 20)
