-- M10 (part 1): what makes a big CRM feel like a big CRM, for deals.
--   owner        who is responsible for a deal (defaults to whoever adds it; must be on the team)
--   lost reason  why a deal was lost: price, timing, competitor, no reply or other
--   win chance   each stage's chance of winning, for a weighted forecast ("likely to close this month")
--   stage date   when a deal entered its current stage, for "days in stage" and stale-deal flags
-- The report gains the forecast, why deals are lost, wins by owner, and how many open deals have gone quiet.

-- ---------------------------------------------------------------- owner
alter table public.deals add column owner_id uuid;
alter table public.deals add constraint deals_owner_member_fkey
  foreign key (workspace_id, owner_id) references public.members (workspace_id, user_id) on delete set null (owner_id);
create index deals_owner_idx on public.deals (workspace_id, owner_id);
update public.deals d set owner_id = d.created_by
where d.owner_id is null and exists (select 1 from public.members m where m.workspace_id = d.workspace_id and m.user_id = d.created_by);

-- ---------------------------------------------------------------- lost reason
alter table public.deals add column lost_reason text
  check (lost_reason is null or lost_reason in ('price', 'timing', 'competitor', 'no_reply', 'other'));

-- ---------------------------------------------------------------- stage date
alter table public.deals add column stage_changed_at timestamptz not null default now();
update public.deals d set stage_changed_at = coalesce(d.closed_at, d.updated_at, d.created_at);

-- ---------------------------------------------------------------- who may change what
grant update (owner_id, lost_reason) on public.deals to authenticated;

-- ---------------------------------------------------------------- the rules, kept by the database
-- New deals belong to whoever adds them unless an owner is given. Moving to another stage stamps the stage date;
-- leaving Lost clears the lost reason, and only a lost deal can have one.
create function public.deal_bookkeeping()
returns trigger language plpgsql set search_path = '' as $$
declare
  kind public.stage_kind := (select s.kind from public.pipeline_stages s where s.id = new.stage_id);
begin
  if tg_op = 'INSERT' then
    new.owner_id := coalesce(new.owner_id, new.created_by);
    new.stage_changed_at := now();
  elsif new.stage_id is distinct from old.stage_id then
    new.stage_changed_at := now();
  end if;
  if kind is distinct from 'lost' then
    new.lost_reason := null;
  end if;
  return new;
end;
$$;
create trigger deals_bookkeeping before insert or update on public.deals
  for each row execute function public.deal_bookkeeping();

-- ---------------------------------------------------------------- win chance per stage
alter table public.pipeline_stages add column win_chance int not null default 0 check (win_chance between 0 and 100);
update public.pipeline_stages set win_chance = case
  when kind = 'won' then 100 when kind = 'lost' then 0
  when position = 0 then 10 when position = 1 then 25 when position = 2 then 60 else 50 end;
grant update (win_chance) on public.pipeline_stages to authenticated;   -- the existing policy limits stage edits to owners and admins

create or replace function public.add_default_stages()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.pipeline_stages (workspace_id, name, kind, position, win_chance) values
    (new.id, 'Lead', 'open', 0, 10),
    (new.id, 'Contacted', 'open', 1, 25),
    (new.id, 'Proposal', 'open', 2, 60),
    (new.id, 'Won', 'won', 3, 100),
    (new.id, 'Lost', 'lost', 4, 0);
  return new;
end;
$$;

-- ---------------------------------------------------------------- the activity log names owners, not ids
create or replace function public.audit_diff(o jsonb, n jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(k, jsonb_build_object('from', o->k, 'to', n->k)), '{}')
  from jsonb_object_keys(n) k
  where k not in ('updated_at', 'created_at', 'position', 'id', 'workspace_id', 'created_by', 'stage_changed_at')
    and (o->k) is distinct from (n->k);
$$;

create or replace function public.audit_row()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  rec     jsonb := to_jsonb(coalesce(new, old));
  ws      uuid := (rec->>'workspace_id')::uuid;
  entity  text := tg_argv[0];
  diff    jsonb := '{}';
  act     text := lower(tg_op);
  label   text;
  uid     uuid := auth.uid();
begin
  -- Bulk imports write one summary entry themselves instead of one per row.
  if coalesce(current_setting('regulars.bulk', true), '') = 'on' then
    return null;
  end if;
  if tg_table_name = 'workspaces' then ws := (rec->>'id')::uuid; end if;
  if tg_op = 'UPDATE' then
    diff := public.audit_diff(to_jsonb(old), to_jsonb(new));
    if diff = '{}'::jsonb then return null; end if;
  end if;
  if tg_op = 'INSERT' then act := 'create'; end if;
  -- A workspace being deleted takes its log with it, so there's nothing to write.
  if tg_op = 'DELETE' and not exists (select 1 from public.workspaces w where w.id = ws) then return null; end if;
  label := coalesce(rec->>'name', rec->>'title', rec->>'label', rec->>'email', entity);
  if entity = 'deal' and diff ? 'stage_id' then
    diff := diff || jsonb_build_object('stage', jsonb_build_object(
      'from', (select s.name from public.pipeline_stages s where s.id = (diff->'stage_id'->>'from')::uuid),
      'to',   (select s.name from public.pipeline_stages s where s.id = (diff->'stage_id'->>'to')::uuid)));
  end if;
  if entity = 'deal' and diff ? 'owner_id' then
    diff := diff || jsonb_build_object('owner', jsonb_build_object(
      'from', (select m.email from public.members m where m.workspace_id = ws and m.user_id = (diff->'owner_id'->>'from')::uuid),
      'to',   (select m.email from public.members m where m.workspace_id = ws and m.user_id = (diff->'owner_id'->>'to')::uuid)));
  end if;
  insert into public.audit_log (workspace_id, actor_id, actor_email, action, entity, entity_id, summary, changes)
  values (ws, uid, (select u.email from auth.users u where u.id = uid), act, entity,
          coalesce(rec->>'id', rec->>'user_id'), left(label, 200), diff);
  return null;
end;
$$;

-- ---------------------------------------------------------------- the report
create or replace function public.workspace_report(ws uuid)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  tz    text;
  today date;
  since timestamptz := now() - interval '30 days';
  quiet timestamptz := now() - interval '14 days';
  month_start date;
  out   jsonb;
begin
  select w.timezone into tz from public.workspaces w where w.id = ws;
  if tz is null then
    raise exception 'Workspace not found.' using errcode = '42501';
  end if;
  today := (now() at time zone tz)::date;
  month_start := date_trunc('month', today::timestamp)::date;

  with d as (
    select d.value, d.closed_at, d.expected_close, d.owner_id, d.lost_reason, greatest(d.updated_at, d.stage_changed_at) as touched,
           s.kind, s.win_chance
    from public.deals d join public.pipeline_stages s on s.id = d.stage_id where d.workspace_id = ws
  ), weeks as (
    select (date_trunc('week', today::timestamp)::date - 7 * g) as wk from generate_series(7, 0, -1) g
  )
  select jsonb_build_object(
    'open_value',  coalesce((select sum(value) from d where kind = 'open'), 0),
    'open_count',  (select count(*) from d where kind = 'open'),
    'won_value',   coalesce((select sum(value) from d where kind = 'won' and closed_at >= since), 0),
    'won_count',   (select count(*) from d where kind = 'won' and closed_at >= since),
    'lost_count',  (select count(*) from d where kind = 'lost' and closed_at >= since),
    'contacts',    (select count(*) from public.contacts c where c.workspace_id = ws),
    -- open deals expected to close this calendar month, each counted at its stage's chance of winning
    'forecast_value', coalesce((select round(sum(coalesce(value, 0) * win_chance / 100.0), 2) from d
                                where kind = 'open' and expected_close >= month_start and expected_close < (month_start + interval '1 month')::date), 0),
    'forecast_count', (select count(*) from d where kind = 'open' and expected_close >= month_start and expected_close < (month_start + interval '1 month')::date),
    'stale_count', (select count(*) from d where kind = 'open' and touched < quiet),
    'lost_reasons', coalesce((
      select jsonb_agg(jsonb_build_object('reason', r, 'count', n) order by n desc, r) from (
        select coalesce(lost_reason, 'not_given') r, count(*) n from d where kind = 'lost' and closed_at >= since group by 1) x), '[]'::jsonb),
    'won_by_owner', coalesce((
      select jsonb_agg(jsonb_build_object('owner', coalesce(m.email, 'No owner'), 'value', x.v, 'count', x.n) order by x.v desc nulls last) from (
        select owner_id, sum(value) v, count(*) n from d where kind = 'won' and closed_at >= since group by owner_id) x
      left join public.members m on m.workspace_id = ws and m.user_id = x.owner_id), '[]'::jsonb),
    'by_stage', coalesce((
      select jsonb_agg(jsonb_build_object('name', s.name, 'kind', s.kind, 'count', coalesce(x.n, 0), 'value', coalesce(x.v, 0)) order by s.position)
      from public.pipeline_stages s
      left join (select stage_id, count(*) n, sum(value) v from public.deals where workspace_id = ws group by stage_id) x on x.stage_id = s.id
      where s.workspace_id = ws), '[]'::jsonb),
    'contacts_by_week', (
      select jsonb_agg(jsonb_build_object('week', w.wk, 'count', (
        select count(*) from public.contacts c
        where c.workspace_id = ws and (c.created_at at time zone tz)::date >= w.wk and (c.created_at at time zone tz)::date < w.wk + 7)) order by w.wk)
      from weeks w)
  ) into out;
  return out;
end;
$$;
