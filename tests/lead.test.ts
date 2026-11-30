// @vitest-environment node
/** M10 lead form: the edge function's small rules. */
import { escapeHtml, readFields, resultPage, safeRedirect, visitorMessage } from '../supabase/functions/_shared/lead'

it('reads only the known fields, as short strings', () => {
  const f = readFields({ key: 'k', name: 'Ana', email: 3, extra: 'x', message: 'm'.repeat(5000) })
  expect(f).toMatchObject({ key: 'k', name: 'Ana', email: '', phone: '', website: '' })
  expect(f.message).toHaveLength(2100)
  expect(Object.keys(f)).not.toContain('extra')
})

it('only sends people back to normal web pages', () => {
  expect(safeRedirect('https://bluero.ad/thanks')).toBe('https://bluero.ad/thanks')
  expect(safeRedirect('javascript:alert(1)')).toBeNull()
  expect(safeRedirect('data:text/html,hi')).toBeNull()
  expect(safeRedirect('not a url')).toBeNull()
})

it('shows visitors our own messages, and nothing from inside the database', () => {
  expect(visitorMessage({ code: '54000', message: 'Too many messages for now.' })).toEqual({ status: 429, message: 'Too many messages for now.' })
  expect(visitorMessage({ code: '22023', message: 'Please add your name.' }).status).toBe(400)
  expect(visitorMessage({ code: '42P01', message: 'relation "secret_table" does not exist' })).toEqual({ status: 500, message: expect.stringMatching(/our side/) })
})

it('the result page can\'t be used to inject HTML', () => {
  expect(escapeHtml('<script>"x"</script>')).toBe('&lt;script&gt;&quot;x&quot;&lt;/script&gt;')
  expect(resultPage('<b>hi</b>', true)).toContain('&lt;b&gt;hi&lt;/b&gt;')
})
