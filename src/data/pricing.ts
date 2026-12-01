/**
 * What the product page says each plan includes. Keep it in step with the `plans` table
 * (supabase/migrations/20261206000000_demo_limits.sql) and PRO_PRICE_PER_USER in src/lib/paddle.ts.
 */
export const PLAN_LIMITS = {
  free: { contacts: 100, companies: 50, deals: 100, fields: 5, ai: 10 },
  pro: { contacts: 500, companies: 200, deals: 500, fields: 20, ai: 50 },
} as const
