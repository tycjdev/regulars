/**
 * After a deploy, a tab that still runs the old version asks for page files that no longer exist (each build gives
 * them new names). The fix is to reload once to pick up the new version. The timestamp guard stops a reload loop if
 * the file is missing for some other reason.
 */
const KEY = 'regulars-reloaded-for-update'
const WINDOW_MS = 30_000

export function isStaleVersionError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '')
  return /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/i.test(msg)
}

/** Reload the page unless we already did in the last 30 seconds. Returns true if a reload was started. */
export function reloadOnce(reload: () => void = () => window.location.reload()): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0)
    if (Date.now() - last < WINDOW_MS) return false
    sessionStorage.setItem(KEY, String(Date.now()))
  } catch {
    return false // no storage: don't risk a loop
  }
  reload()
  return true
}

/**
 * While a new version is going live, the server can briefly answer a request for one of the app's files with the
 * HTML page instead. Files under /assets/ are cached for a year, so the browser keeps that wrong copy and a plain
 * reload reads it again. So before reloading, fetch a fresh copy of every app file this page has asked for: that
 * replaces whatever the browser saved. Failures are ignored; the reload still happens.
 */
export async function refreshAppFiles(): Promise<void> {
  const urls = new Set<string>()
  try {
    for (const r of performance.getEntriesByType('resource')) if (r.name.includes('/assets/')) urls.add(r.name)
  } catch { /* no timing data: fall back to the files in the page */ }
  document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>('script[src*="/assets/"], link[href*="/assets/"]')
    .forEach((el) => urls.add('src' in el && el.src ? el.src : (el as HTMLLinkElement).href))
  await Promise.allSettled([...urls].map((u) => fetch(u, { cache: 'reload' })))
}
