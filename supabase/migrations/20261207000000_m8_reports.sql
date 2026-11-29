-- M8: reports. How the business is doing, on the home screen: pipeline value, what was won lately, win rate,
-- deals by stage, and new contacts per week. Computed by the database with the caller's own rights, so a report can
-- only ever count the caller's own workspace.

-- When a deal was won or lost. Set automatically when a deal moves into a Won or Lost stage and cleared if it moves
-- back to an open stage, so "won in the last 30 days" doesn't depend on the app remembering. A person can correct it
-- (an accidental drag, or a deal that really closed last week); the audit log records every correction.
alter table public.deals add column closed_at timestamptz;
grant update (closed_at) on public.deals to authenticated;  -- members who may edit a deal may correct its date

create function public.set_deal_closed_at()
returns trigger language plpgsql set search_path = '' as $$
declare
  new_kind public.stage_kind := (select s.kind from public.pipeline_stages s where s.id = new.stage_id);
  old_kind public.stage_kind;
  typed    boolean;  -- did the person set the date themselves in this save?
begin
  if tg_op = 'INSERT' then
    new.closed_at := case when new_kind = 'open' then null else coalesce(new.closed_at, now()) end;
  else
    old_kind := (select s.kind from public.pipeline_stages s where s.id = old.stage_id);
    typed := new.closed_at is not null and new.closed_at is distinct from old.closed_at;
    if new_kind = 'open' then
      new.closed_at := null;
    elsif old_kind is distinct from new_kind then
      new.closed_at := case when typed then new.closed_at else now() end;   -- just won (or lost): today, unless given
    elsif new.closed_at is null then
      new.closed_at := coalesce(old.closed_at, now());                       -- a closed deal always has a date
    end if;
  end if;
  if new.closed_at > now() + interval '1 day' then
    raise exception 'The closed date can''t be in the future.' using errcode = '22007';
  end if;
  return new;
end;
$$;
create trigger deals_closed_at before insert or update of stage_id, closed_at on public.deals
  for each row execute function public.set_deal_closed_at();

-- Deals already won or lost before this existed: the best guess is their last change.
update public.deals d set closed_at = d.updated_at
from public.pipeline_stages s where s.id = d.stage_id and s.kind <> 'open' and d.closed_at is null;

-- The whole report in one call. Weeks start on Monday in the workspace's own timezone.
create function public.workspace_report(ws uuid)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  tz    text;
  today date;
  since timestamptz := now() - interval '30 days';
  out   jsonb;
begin
  select w.timezone into tz from public.workspaces w where w.id = ws;
  if tz is null then
    raise exception 'Workspace not found.' using errcode = '42501';
  end if;
  today := (now() at time zone tz)::date;

  with d as (
    select d.value, d.closed_at, s.kind from public.deals d join public.pipeline_stages s on s.id = d.stage_id where d.workspace_id = ws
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
revoke execute on function public.workspace_report(uuid) from public, anon;
grant execute on function public.workspace_report(uuid) to authenticated;
