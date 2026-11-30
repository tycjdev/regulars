-- M9: "Ask Regulars", questions about your business in your own words. One question uses one AI request from the
-- same daily allowance; the edge function caps how many lookups a question may make.
alter table public.ai_usage drop constraint ai_usage_action_check;
alter table public.ai_usage add constraint ai_usage_action_check check (action in ('summary', 'draft', 'call_list', 'ask'));

-- Prompt caching: a question's later lookup rounds re-send the same start of the conversation, which Anthropic can
-- read back from its cache at a tenth of the price. Record those tokens too, so the cost log stays exact.
alter table public.ai_usage add column cache_read_tokens int not null default 0;
alter table public.ai_usage add column cache_write_tokens int not null default 0;
drop function public.ai_done(bigint, boolean, text, int, int);
create function public.ai_done(req bigint, success boolean, mdl text, tokens_in int, tokens_out int, cache_read int default 0, cache_write int default 0)
returns void language sql security definer set search_path = '' as $$
  update public.ai_usage set ok = success, model = mdl, input_tokens = tokens_in, output_tokens = tokens_out,
    cache_read_tokens = coalesce(cache_read, 0), cache_write_tokens = coalesce(cache_write, 0) where id = req;
$$;
revoke execute on function public.ai_done(bigint, boolean, text, int, int, int, int) from public, anon, authenticated;
grant execute on function public.ai_done(bigint, boolean, text, int, int, int, int) to service_role;
