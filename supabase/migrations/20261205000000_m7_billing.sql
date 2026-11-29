-- M7: billing. Free and Pro plans, Paddle subscriptions (Pro is priced per user), and plan limits read from one table.
-- Paddle tells us about payments with signed webhooks. A small edge function checks the signature, then hands the
-- event to billing_apply() below, so the rules about what an event means live here, next to the data, and are tested.

-- ---------------------------------------------------------------- plans
-- Every limit a workspace has, per plan. For now Free and Pro share the generous M6 numbers; real caps are a
-- one-row update later, no code change.
create table public.plans (
  id               text primary key,
  name             text not null,
  contacts         int not null,
  companies        int not null,
  deals            int not null,
  tasks            int not null,
  activities       int not null,
  fields           int not null,
  invites          int not null,
  owned_workspaces int not null
);
insert into public.plans values
  ('free', 'Free', 20000, 5000, 10000, 20000, 50000, 50, 200, 10),
  ('pro',  'Pro',  20000, 5000, 10000, 20000, 50000, 50, 200, 10);

alter table public.plans enable row level security;
create policy "anyone signed in can read the plans" on public.plans for select to authenticated using (true);
revoke all on public.plans from anon, authenticated;
grant select on public.plans to authenticated;

-- ---------------------------------------------------------------- subscriptions
-- One row per paying workspace, written only by billing_apply() (that is, by Paddle's signed webhooks).
create table public.subscriptions (
  workspace_id           uuid primary key references public.workspaces (id) on delete cascade,
  paddle_subscription_id text not null unique,
  paddle_customer_id     text not null,
  status                 text not null,        -- active, trialing, past_due, paused, canceled
  seats                  int not null default 1,
  price_id               text,
  current_period_end     timestamptz,
  scheduled_change       text,                 -- e.g. 'cancel' at the end of the period
  scheduled_change_at    timestamptz,
  last_event_at          timestamptz not null,
  updated_at             timestamptz not null default now()
);

alter table public.subscriptions enable row level security;
-- Everyone in the workspace can see its plan. Nobody can write it through the API: only Paddle, via the webhook.
create policy "members can read their workspace's subscription" on public.subscriptions
  for select to authenticated using (public.is_member(workspace_id));
revoke all on public.subscriptions from anon, authenticated;
grant select on public.subscriptions to authenticated;

-- Every Paddle event we've handled, so a retried webhook is never applied twice.
create table public.paddle_events (
  id          text primary key,
  type        text not null,
  received_at timestamptz not null default now()
);
alter table public.paddle_events enable row level security;
revoke all on public.paddle_events from anon, authenticated;

-- ---------------------------------------------------------------- which plan is a workspace on?
-- Pro while the subscription is paid up (past_due keeps Pro during Paddle's retry window); Free otherwise.
create function public.workspace_plan(ws uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when exists (
    select 1 from public.subscriptions s where s.workspace_id = ws and s.status in ('active', 'trialing', 'past_due')
  ) then 'pro' else 'free' end;
$$;
revoke execute on function public.workspace_plan(uuid) from public, anon;
grant execute on function public.workspace_plan(uuid) to authenticated, service_role;

-- How many seats a workspace uses: every member, whatever their role (like Salesforce, each user is a seat).
create function public.billing_seats(ws uuid)
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.members m where m.workspace_id = ws;
$$;
revoke execute on function public.billing_seats(uuid) from public, anon;
grant execute on function public.billing_seats(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------- apply a Paddle event
-- Called by the paddle-webhook edge function after it has verified Paddle's signature. Only the service role may run it.
create function public.billing_apply(evt jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  typ   text := evt->>'event_type';
  d     jsonb := evt->'data';
  evt_at timestamptz := coalesce((evt->>'occurred_at')::timestamptz, now());
  wsraw text := d->'custom_data'->>'workspace_id';
  ws    uuid;
  was   text;
  now_plan text;
  n     int;
begin
  if typ is null or typ not like 'subscription.%' then return 'ignored'; end if;
  insert into public.paddle_events (id, type) values (evt->>'event_id', typ) on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then return 'duplicate'; end if;

  if wsraw is null or wsraw !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return 'no workspace'; end if;
  ws := wsraw::uuid;
  if not exists (select 1 from public.workspaces w where w.id = ws) then return 'no workspace'; end if;

  was := public.workspace_plan(ws);
  insert into public.subscriptions as s (workspace_id, paddle_subscription_id, paddle_customer_id, status, seats, price_id,
    current_period_end, scheduled_change, scheduled_change_at, last_event_at, updated_at)
  values (ws, d->>'id', d->>'customer_id', d->>'status',
    coalesce((select sum((i->>'quantity')::int) from jsonb_array_elements(d->'items') i), 1)::int,
    d->'items'->0->'price'->>'id',
    (d->'current_billing_period'->>'ends_at')::timestamptz,
    d->'scheduled_change'->>'action', (d->'scheduled_change'->>'effective_at')::timestamptz,
    evt_at, now())
  on conflict (workspace_id) do update set
    paddle_subscription_id = excluded.paddle_subscription_id, paddle_customer_id = excluded.paddle_customer_id,
    status = excluded.status, seats = excluded.seats, price_id = excluded.price_id,
    current_period_end = excluded.current_period_end, scheduled_change = excluded.scheduled_change,
    scheduled_change_at = excluded.scheduled_change_at, last_event_at = excluded.last_event_at, updated_at = now()
  -- Paddle doesn't promise order. An older event never overwrites a newer one.
  where s.last_event_at <= excluded.last_event_at;
  get diagnostics n = row_count;
  if n = 0 then return 'stale'; end if;

  now_plan := public.workspace_plan(ws);
  if now_plan <> was then
    insert into public.audit_log (workspace_id, actor_email, action, entity, entity_id, summary, changes)
    values (ws, 'Paddle', 'update', 'billing', d->>'id',
            case when now_plan = 'pro' then 'Upgraded to Pro' else 'Back on the Free plan' end,
            jsonb_build_object('plan', jsonb_build_object('from', was, 'to', now_plan)));
  end if;
  return 'applied';
end;
$$;
revoke execute on function public.billing_apply(jsonb) from public, anon, authenticated;
grant execute on function public.billing_apply(jsonb) to service_role;

-- ---------------------------------------------------------------- limits now come from the plan
create or replace function public.enforce_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  col  text := tg_argv[0];
  what text := tg_argv[1];
  ws   uuid;
  cap  int;
  n    int;
begin
  for ws in select distinct workspace_id from inserted loop
    execute format('select p.%I from public.plans p where p.id = public.workspace_plan($1)', col) into cap using ws;
    execute format('select count(*) from %I.%I where workspace_id = $1', tg_table_schema, tg_table_name) into n using ws;
    if n > cap then
      raise exception 'This workspace has reached its limit of % %. Contact hello@tycj.dev if you need more.', cap, what
        using errcode = '54000';
    end if;
  end loop;
  return null;
end;
$$;

drop trigger limit_contacts on public.contacts;
drop trigger limit_organizations on public.organizations;
drop trigger limit_deals on public.deals;
drop trigger limit_tasks on public.tasks;
drop trigger limit_activities on public.activities;
drop trigger limit_fields on public.custom_fields;
drop trigger limit_invites on public.invites;
create trigger limit_contacts after insert on public.contacts referencing new table as inserted for each statement execute function public.enforce_limit('contacts', 'contacts');
create trigger limit_organizations after insert on public.organizations referencing new table as inserted for each statement execute function public.enforce_limit('companies', 'companies');
create trigger limit_deals after insert on public.deals referencing new table as inserted for each statement execute function public.enforce_limit('deals', 'deals');
create trigger limit_tasks after insert on public.tasks referencing new table as inserted for each statement execute function public.enforce_limit('tasks', 'tasks');
create trigger limit_activities after insert on public.activities referencing new table as inserted for each statement execute function public.enforce_limit('activities', 'timeline entries');
create trigger limit_fields after insert on public.custom_fields referencing new table as inserted for each statement execute function public.enforce_limit('fields', 'custom fields');
create trigger limit_invites after insert on public.invites referencing new table as inserted for each statement execute function public.enforce_limit('invites', 'invites');

-- How many workspaces one person may own comes from the Free plan (being invited elsewhere never counts).
create or replace function public.enforce_workspace_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare cap int := (select p.owned_workspaces from public.plans p where p.id = 'free');
begin
  if new.role = 'owner' and (select count(*) from public.members m where m.user_id = new.user_id and m.role = 'owner') > cap then
    raise exception 'You can own up to % workspaces.', cap using errcode = '54000';
  end if;
  return null;
end;
$$;
