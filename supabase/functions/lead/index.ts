/**
 * The lead form's inbox. A business's website (a plain HTML form, or the hosted page at crm.tycj.dev/f/<key>) posts
 * an enquiry here; the database (public.submit_lead) checks the form key and the limits and files it as a contact,
 * a timeline note and a reply task.
 *
 * Deploy with --no-verify-jwt: website visitors have no Supabase login. The form key is the proof.
 * The sender's IP is only used as a salted hash for "5 an hour" limits; the address itself is never stored.
 * A hidden "website" field catches simple bots: real people leave it empty.
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import { secretKey } from '../_shared/keys.ts'
import { readFields, resultPage, safeRedirect, visitorMessage } from '../_shared/lead.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',   // any website may host the form
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

async function sha256(text: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: CORS })

  const isJson = (req.headers.get('content-type') ?? '').includes('application/json')
  let raw: Record<string, unknown> = {}
  try {
    raw = isJson ? await req.json() : Object.fromEntries((await req.formData()).entries())
  } catch {
    raw = {}
  }
  const f = readFields(raw && typeof raw === 'object' ? raw : {})

  const reply = (status: number, message: string, ok: boolean) => {
    if (isJson) return Response.json({ ok, message }, { status, headers: CORS })
    const back = ok ? safeRedirect(f.redirect) : null
    if (back) return Response.redirect(back, 303)
    return new Response(resultPage(message, ok), { status, headers: { ...CORS, 'content-type': 'text/html; charset=utf-8' } })
  }

  // A bot filled the hidden field: say thanks, save nothing.
  if (f.website.trim()) return reply(200, 'Thanks! We got your message.', true)
  if (!f.key) return reply(404, 'This form isn’t taking enquiries right now.', false)

  const ip = (req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0] ?? 'unknown').trim()
  const db = createClient(Deno.env.get('SUPABASE_URL')!, secretKey(), { auth: { persistSession: false } })
  const { data, error } = await db.rpc('submit_lead', {
    form_key: f.key, name: f.name, email: f.email, phone: f.phone, message: f.message, ip_hash: await sha256(`${f.key}:${ip}`),
  })
  if (error) {
    const out = visitorMessage(error)
    if (out.status === 500) console.error('submit_lead failed', error.code, error.message)
    return reply(out.status, out.message, false)
  }
  return reply(200, (data as { thanks?: string })?.thanks ?? 'Thanks! We got your message.', true)
})
