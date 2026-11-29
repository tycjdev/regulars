-- crm.tycj.dev is a permanent public demo: small limits that still let anyone try every feature, and billing that
-- stays in Paddle's test mode. Pro (bought with a test card) raises the limits, so the upgrade visibly does something.
-- Existing data is never deleted: a workspace over a new limit simply can't add more of that thing.

update public.plans set contacts = 100, companies = 50,  deals = 100, tasks = 200,  activities = 500,  fields = 5,  invites = 10, owned_workspaces = 2 where id = 'free';
update public.plans set contacts = 500, companies = 200, deals = 500, tasks = 1000, activities = 2000, fields = 20, invites = 50, owned_workspaces = 2 where id = 'pro';

-- Limit messages people can act on: what the plan includes, and what Pro would give.
create or replace function public.enforce_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  col  text := tg_argv[0];
  what text := tg_argv[1];
  ws   uuid;
  cur  text;
  cap  int;
  pro  int;
  n    int;
begin
  for ws in select distinct workspace_id from inserted loop
    cur := public.workspace_plan(ws);
    execute format('select p.%I from public.plans p where p.id = $1', col) into cap using cur;
    execute format('select count(*) from %I.%I where workspace_id = $1', tg_table_schema, tg_table_name) into n using ws;
    if n > cap then
      execute format('select p.%I from public.plans p where p.id = ''pro''', col) into pro;
      if cur = 'free' and pro > cap then
        raise exception 'The free demo includes % %. Upgrade to Pro on the Billing page (test card, no real charge) for up to %.', cap, what, pro
          using errcode = '54000';
      end if;
      raise exception 'This demo workspace has reached its limit of % %.', cap, what using errcode = '54000';
    end if;
  end loop;
  return null;
end;
$$;

create or replace function public.enforce_workspace_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare cap int := (select p.owned_workspaces from public.plans p where p.id = 'free');
begin
  if new.role = 'owner' and (select count(*) from public.members m where m.user_id = new.user_id and m.role = 'owner') > cap then
    raise exception 'In the demo, you can own up to % workspaces. You can still join other people''s workspaces.', cap using errcode = '54000';
  end if;
  return null;
end;
$$;
