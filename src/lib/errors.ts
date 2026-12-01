/**
 * Error tracking (M11): when something breaks in someone's browser, a short report goes to the database
 * (public.report_error), which groups it, caps it, and emails the owner the first time a new kind appears.
 * No personal data: the message, the top of the stack, the page path (never what follows ? or #), and the browser.
 */
import { supabase } from './supabase'

const MAX_PER_PAGE = 5
const sent = new Set<string>()

/** Short, stable id for "the same error": the message without numbers, plus the first stack line without file hashes. */
export function fingerprint(message: string, stack = ''): string {
  const frame = stack.split('\n').map((l) => l.trim()).find((l) => l.startsWith('at ') || l.includes('@')) ?? ''
  const norm = (s: string) => s.replace(/-[A-Za-z0-9_]{6,}\.js/g, '.js').replace(/:\d+:\d+/g, '').replace(/\d+/g, '#')
  const text = `${norm(message)}|${norm(frame)}`
  let h = 5381
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0
  return `${(h >>> 0).toString(36)}:${norm(message).slice(0, 80)}`
}

/** Errors that aren't bugs in Regulars: browser extensions, cancelled loads, and the "new version" reload. */
export function ignorable(message: string): boolean {
  return /ResizeObserver loop|Script error\.?$|chrome-extension:|moz-extension:|AbortError|Load failed$|dynamically imported module|Importing a module script failed/i.test(message)
}

export function reportError(err: unknown, release?: string): void {
  const e = err instanceof Error ? err : new Error(typeof err === 'string' ? err : 'Unknown error')
  const message = `${e.name}: ${e.message}`.slice(0, 500)
  if (ignorable(message)) return
  const fp = fingerprint(message, e.stack)
  if (sent.has(fp) || sent.size >= MAX_PER_PAGE) return
  sent.add(fp)
  void supabase.rpc('report_error', {
    fp, msg: message, stack: (e.stack ?? '').slice(0, 4000), page: window.location.pathname,
    rel: release ?? null, agent: navigator.userAgent.slice(0, 300),
  }).then(() => undefined, () => undefined)   // reporting must never cause another error
}

/** Catch errors nobody handled, anywhere in the app. Call once at start-up. */
export function watchErrors(release?: string): void {
  window.addEventListener('error', (ev) => reportError(ev.error ?? ev.message, release))
  window.addEventListener('unhandledrejection', (ev) => reportError(ev.reason, release))
}
