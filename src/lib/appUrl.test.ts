import { appUrl } from './appUrl'

afterEach(() => vi.unstubAllEnvs())

it('uses the public address when one is set, without a trailing slash', () => {
  vi.stubEnv('VITE_APP_URL', 'https://crm.example.com/')
  expect(appUrl()).toBe('https://crm.example.com')
})

it('falls back to the address this page is on', () => {
  vi.stubEnv('VITE_APP_URL', '')
  expect(appUrl()).toBe(window.location.origin)
})
