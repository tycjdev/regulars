/**
 * The lead form's small rules, kept apart from the edge function so they can be tested: which fields count, where a
 * plain HTML form may be sent back to afterwards, and which database errors are safe to show to a visitor.
 */

export type LeadFields = { key: string; name: string; email: string; phone: string; message: string; website: string; redirect: string }

const FIELDS = ['key', 'name', 'email', 'phone', 'message', 'website', 'redirect'] as const

/** Pull the known fields out of a JSON body or a form post. Anything else is ignored; every value is a short string. */
export function readFields(input: Record<string, unknown>): LeadFields {
  const out = {} as LeadFields
  for (const f of FIELDS) {
    const v = input[f]
    out[f] = typeof v === 'string' ? v.slice(0, f === 'message' ? 2100 : 300) : ''
  }
  return out
}

/** Only send people back to a normal web page (no javascript: or data: tricks). */
export function safeRedirect(url: string): string | null {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null
  } catch {
    return null
  }
}

/** Our own messages from submit_lead are written for visitors; anything else gets a plain apology. */
const VISITOR_SAFE = new Set(['22023', 'P0002', '54000'])
export function visitorMessage(error: { code?: string; message?: string } | null): { status: number; message: string } {
  if (error?.code && VISITOR_SAFE.has(error.code) && error.message) {
    return { status: error.code === '54000' ? 429 : error.code === 'P0002' ? 404 : 400, message: error.message }
  }
  return { status: 500, message: 'Something went wrong on our side. Please try again later.' }
}

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** The tiny page a plain HTML form lands on when it didn't ask to be sent anywhere else. */
export function resultPage(message: string, ok: boolean): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${ok ? 'Message sent' : 'Not sent'}</title>
<style>body{font:16px/1.5 system-ui,sans-serif;background:#f4f6fb;color:#111827;display:grid;place-items:center;min-height:100vh;margin:0;padding:16px}
main{background:#fff;border:2px solid #e5e7eb;border-radius:16px;padding:28px;max-width:420px}h1{font-size:20px;margin:0 0 8px}a{color:#2f5bea}</style></head>
<body><main><h1>${ok ? 'Message sent' : 'Not sent'}</h1><p>${escapeHtml(message)}</p><p>You can close this page, or use your browser’s Back button.</p></main></body></html>`
}
