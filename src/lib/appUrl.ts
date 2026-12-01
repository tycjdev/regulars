/**
 * The address people outside the app should use: shared links (lead form, invites) must work from anyone's browser,
 * so they can't use whatever address this tab happens to be on (localhost while developing, a preview link, …).
 * Set VITE_APP_URL at build time (see .env.production); without it, the current address is the fallback.
 */
export function appUrl(): string {
  const set = (import.meta.env.VITE_APP_URL as string | undefined)?.trim()
  return (set || window.location.origin).replace(/\/+$/, '')
}
