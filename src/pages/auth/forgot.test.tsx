import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { authMessage } from './authErrors'

const sb = vi.hoisted(() => ({ resetPasswordForEmail: vi.fn() }))
vi.mock('../../lib/supabase', () => ({ supabase: { auth: sb } }))

import ForgotPassword from './ForgotPassword'

describe('auth error messages', () => {
  it('says what actually went wrong', () => {
    expect(authMessage({ code: 'captcha_failed', message: 'captcha protection: request disallowed' }, 'x')).toMatch(/bot check/)
    expect(authMessage({ code: 'invalid_credentials', message: 'Invalid login credentials' }, 'x')).toMatch(/don’t match/)
    expect(authMessage({ message: 'Email not confirmed' }, 'x')).toMatch(/confirm your email/)
    expect(authMessage({ code: 'over_request_rate_limit', message: 'Request rate limit reached' }, 'x')).toMatch(/Too many tries/)
  })
})

describe('forgot password', () => {
  it('sends a reset link that comes back to /reset, with the bot-check token', async () => {
    sb.resetPasswordForEmail.mockResolvedValue({ error: null })
    render(<MemoryRouter><ForgotPassword /></MemoryRouter>)
    await userEvent.type(screen.getByLabelText('Email'), 'maya@cornercafe.test')
    await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
    expect(sb.resetPasswordForEmail).toHaveBeenCalledWith('maya@cornercafe.test', { redirectTo: `${window.location.origin}/reset`, captchaToken: 'test-token' })
    expect(await screen.findByText('Check your email')).toBeInTheDocument()
  })

  it('gives the same answer whether or not the account exists', async () => {
    sb.resetPasswordForEmail.mockResolvedValue({ error: { message: 'User not found' } })
    render(<MemoryRouter><ForgotPassword /></MemoryRouter>)
    await userEvent.type(screen.getByLabelText('Email'), 'nobody@x.test')
    await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
    expect(await screen.findByText('Check your email')).toBeInTheDocument()
  })
})
