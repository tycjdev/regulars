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
