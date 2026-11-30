-- M9: AI helpers. Summarize a contact, draft a follow-up email, and "who should I call today?".
-- Every AI request costs real money, so the database decides whether one may run, before it is sent:
--   1. each workspace gets a few AI requests a day (from its plan), counted in the workspace's own timezone;
--   2. the whole app has a ceiling per day, so a flood of visitors (or a bot) can't drain the AI budget;
--   3. a switch turns AI off for everyone at once.
-- The prepaid, no-auto-reload balance at Anthropic is the last lock: when it's empty, AI simply stops.

alter table public.plans add column ai_per_day int not null default 0;
update public.plans set ai_per_day = 10 where id = 'free';
update public.plans set ai_per_day = 50 where id = 'pro';

-- One row of app-wide AI settings. Only the server (and the database owner) can read or change it.
create table public.ai_settings (
  id            boolean primary key default true check (id),  -- there is only ever one row
  enabled       boolean not null default true,
  daily_ceiling int not null default 300 check (daily_ceiling >= 0)
);
insert into public.ai_settings default values;
alter table public.ai_settings enable row level security;
revoke all on public.ai_settings from anon, authenticated;

-- Every AI request: who asked, what for, and what it cost in tokens (filled in when the answer comes back).
create table public.ai_usage (
  id            bigint generated always as identity primary key,
  workspace_id  uuid not null references public.workspaces (id) on delete cascade,
  user_id       uuid references auth.users (id) on delete set null,
  action        text not null check (action in ('summary', 'draft', 'call_list')),
  model         text,
  input_tokens  int,
  output_tokens int,
  ok            boolean,               -- null while the request is running, false if it failed
  at            timestamptz not null default now()
);
create index ai_usage_workspace_at_idx on public.ai_usage (workspace_id, at desc);
create index ai_usage_at_idx on public.ai_usage (at desc);
alter table public.ai_usage enable row level security;
-- Owners and admins can see their workspace's AI use. Nobody writes it through the API.
create policy "admins can read AI use" on public.ai_usage
  for select to authenticated using (public.has_role(workspace_id, '{owner,admin}'));
revoke all on public.ai_usage from anon, authenticated;
grant select on public.ai_usage to authenticated;

-- How many AI requests a workspace has used today (its own timezone) and may still use. Failed requests don't count.
create function public.ai_counts(ws uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  tz   text;
  lim  int;
  used int;
begin
  select w.timezone into tz from public.workspaces w where w.id = ws;
  select p.ai_per_day into lim from public.plans p where p.id = public.workspace_plan(ws);
  select count(*) into used from public.ai_usage u
  where u.workspace_id = ws and u.ok is distinct from false
    and u.at >= ((now() at time zone tz)::date)::timestamp at time zone tz;
  return jsonb_build_object('used', used, 'limit', lim, 'left', greatest(lim - used, 0));
end;
$$;
revoke execute on function public.ai_counts(uuid) from public, anon, authenticated;

-- The same, for the app: members only.
create function public.ai_quota(ws uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_member(ws) then
    raise exception 'Workspace not found.' using errcode = '42501';
  end if;
  return public.ai_counts(ws);
end;
$$;
revoke execute on function public.ai_quota(uuid) from public, anon;
grant execute on function public.ai_quota(uuid) to authenticated;

-- Reserve one AI request, or explain why not. Called by the AI edge function (service role) before it calls the model.
-- A lock per workspace makes two clicks at the same moment count as two.
create function public.ai_take(ws uuid, uid uuid, act text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  s     public.ai_settings;
  q     jsonb;
  total int;
  id    bigint;
begin
  if not exists (select 1 from public.members m where m.workspace_id = ws and m.user_id = uid) then
    raise exception 'You are not in this workspace.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('ai:' || ws::text));
  select * into s from public.ai_settings;
  if not s.enabled then
    raise exception 'AI helpers are resting for now. Everything else works as usual.' using errcode = 'P0001';
  end if;
  q := public.ai_counts(ws);
  if (q->>'left')::int <= 0 then
    raise exception 'You''ve used today''s % AI requests. They reset at midnight in your workspace''s timezone.', q->>'limit' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtext('ai:all'));
  select count(*) into total from public.ai_usage u where u.at >= now() - interval '1 day' and u.ok is distinct from false;
  if total >= s.daily_ceiling then
    raise exception 'AI helpers are resting for now (the demo''s daily limit is reached). Please try again tomorrow.' using errcode = 'P0001';
  end if;
  insert into public.ai_usage (workspace_id, user_id, action) values (ws, uid, act) returning ai_usage.id into id;
  return id;
end;
$$;
revoke execute on function public.ai_take(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.ai_take(uuid, uuid, text) to service_role;

-- Record how a reserved request ended, and its real token cost.
create function public.ai_done(req bigint, success boolean, mdl text, tokens_in int, tokens_out int)
returns void language sql security definer set search_path = '' as $$
  update public.ai_usage set ok = success, model = mdl, input_tokens = tokens_in, output_tokens = tokens_out where id = req;
$$;
revoke execute on function public.ai_done(bigint, boolean, text, int, int) from public, anon, authenticated;
grant execute on function public.ai_done(bigint, boolean, text, int, int) to service_role;

-- The people worth a call today, with the facts behind each one, for the AI to rank. Runs with the caller's
-- own rights, so it only ever sees the caller's workspace. At most 15, so the request stays small and cheap.
create function public.call_candidates(ws uuid)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  tz    text;
  today date;
begin
  select w.timezone into tz from public.workspaces w where w.id = ws;
  if tz is null then
    raise exception 'Workspace not found.' using errcode = '42501';
  end if;
  today := (now() at time zone tz)::date;
  return coalesce((
    select jsonb_agg(x order by x.score desc, x.name) from (select * from (
      select c.id, c.name, c.title, o.name as company,
        (select max(a.occurred_at) from public.activities a where a.contact_id = c.id)::date as last_contacted,
        (select count(*) from public.tasks t where t.contact_id = c.id and t.done_at is null and t.due_on < today) as overdue_tasks,
        (select count(*) from public.tasks t where t.contact_id = c.id and t.done_at is null and t.due_on = today) as tasks_today,
        (select jsonb_agg(jsonb_build_object('title', d.title, 'value', d.value, 'stage', s.name, 'expected_close', d.expected_close,
                                             'days_since_change', (today - (d.updated_at at time zone tz)::date)))
           from public.deals d join public.pipeline_stages s on s.id = d.stage_id
           where d.contact_id = c.id and s.kind = 'open') as open_deals,
        ( (select count(*) from public.tasks t where t.contact_id = c.id and t.done_at is null and t.due_on <= today) * 3
        + (select count(*) from public.deals d join public.pipeline_stages s on s.id = d.stage_id where d.contact_id = c.id and s.kind = 'open') * 2
        + case when coalesce((select max(a.occurred_at) from public.activities a where a.contact_id = c.id), c.created_at) < now() - interval '14 days' then 1 else 0 end
        ) as score
      from public.contacts c left join public.organizations o on o.id = c.organization_id
      where c.workspace_id = ws
    ) y where y.score > 1 order by y.score desc, y.name limit 15) x
  ), '[]'::jsonb);
end;
$$;
revoke execute on function public.call_candidates(uuid) from public, anon;
grant execute on function public.call_candidates(uuid) to authenticated;
