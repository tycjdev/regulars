/**
 * Supabase's API keys inside an edge function. New projects get JSON dictionaries (SUPABASE_SECRET_KEYS,
 * SUPABASE_PUBLISHABLE_KEYS); the older single keys are deprecated but still used as a fallback.
 */
function pick(dict: string | undefined, legacy: string | undefined): string {
  if (dict) {
    try {
      const keys = JSON.parse(dict) as Record<string, string>
      const key = keys.default ?? Object.values(keys)[0]
      if (key) return key
    } catch { /* fall back to the legacy key */ }
  }
  return legacy ?? ''
}

export const secretKey = () => pick(Deno.env.get('SUPABASE_SECRET_KEYS'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'))
export const publishableKey = () => pick(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS'), Deno.env.get('SUPABASE_ANON_KEY'))
