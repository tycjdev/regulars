/** "Nov 29, 2026" in the viewer's own date style. */
export const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

/** Show a website without the https:// noise, and make sure links to it work. */
export const siteLabel = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '')
export const siteHref = (url: string) => (/^https?:\/\//.test(url) ? url : `https://${url}`)
