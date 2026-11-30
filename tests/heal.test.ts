/**
 * The blank-page safety net (public/heal.js): when the app's own code comes back as the wrong file mid-deploy,
 * fetch fresh copies once and reload, and never loop.
 */
import { readFileSync } from 'node:fs'

const source = readFileSync('public/heal.js', 'utf8')
let reload: ReturnType<typeof vi.fn>
let fetcher: ReturnType<typeof vi.fn>
let cleanups: (() => void)[] = []

function boot() {
  // Each boot is a fresh page: heal.js adds its listener again, so remember to remove it afterwards.
  const add = window.addEventListener.bind(window)
  const spy = vi.spyOn(window, 'addEventListener').mockImplementation((type: string, fn: EventListenerOrEventListenerObject, opts?: boolean | AddEventListenerOptions) => {
    add(type, fn, opts)
    cleanups.push(() => window.removeEventListener(type, fn, opts))
  })
  new Function(source)()
  spy.mockRestore()
}

function failScript(src = '/assets/index-abc.js') {
  const s = document.createElement('script')
  s.src = src
  document.head.appendChild(s)
  s.dispatchEvent(new Event('error'))
  return s
}

beforeEach(() => {
  sessionStorage.clear()
  document.head.innerHTML = '<link rel="stylesheet" href="/assets/index-abc.css">'
  reload = vi.fn()
  fetcher = vi.fn(async () => new Response(''))
  vi.stubGlobal('fetch', fetcher)
  Object.defineProperty(window, 'location', { configurable: true, value: { ...window.location, reload } })
})
afterEach(() => { cleanups.forEach((c) => c()); cleanups = []; vi.unstubAllGlobals() })

it('refetches the app files past the cache, then reloads', async () => {
  boot()
  failScript()
  await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1))
  const urls = fetcher.mock.calls.map(([u]) => String(u))
  expect(urls.some((u) => u.endsWith('/assets/index-abc.js'))).toBe(true)
  expect(urls.some((u) => u.endsWith('/assets/index-abc.css'))).toBe(true)
  expect(fetcher.mock.calls.every(([, init]) => init?.cache === 'reload')).toBe(true)
})

it('tries only once per version, so a real outage never becomes a reload loop', async () => {
  boot(); failScript()
  await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1))
  document.head.querySelectorAll('script').forEach((s) => s.remove())
  boot(); failScript()   // the reloaded page fails again
  await new Promise((r) => setTimeout(r, 20))
  expect(reload).toHaveBeenCalledTimes(1)
})

it('ignores failures that are not the app\'s own files', async () => {
  boot()
  failScript('https://static.cloudflareinsights.com/beacon.min.js')
  await new Promise((r) => setTimeout(r, 20))
  expect(reload).not.toHaveBeenCalled()
  expect(fetcher).not.toHaveBeenCalled()
})
