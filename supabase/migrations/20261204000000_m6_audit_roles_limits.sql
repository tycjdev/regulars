-- M6: who changed what (an audit log), changing someone's role, and limits that stop one workspace (or one
-- bot) from flooding the database. Everything here is enforced by the database, not the app.

-- ---------------------------------------------------------------- audit log
create table public.audit_log (
  id           bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  actor_id     uuid references auth.users (id) on delete set null,
  actor_email  text,
  action       text not null check (action in ('create', 'update', 'delete', 'import')),
  entity       text not null,
  entity_id    text,
  summary      text not null,
  changes      jsonb not null default '{}',
  at           timestamptz not null default now()
);
create index audit_log_workspace_at_idx on public.audit_log (workspace_id, at desc);

alter table public.audit_log enable row level security;
-- Owners and admins can read their workspace's log. Nobody can write, edit or delete it through the API:
-- only the database's own triggers add entries, so the log can't be faked or covered up.
create policy "admins can read the log" on public.audit_log
  for select to authenticated using (public.has_role(workspace_id, '{owner,admin}'));
revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to authenticated;

-- What changed in an update: only the columns that differ, old and new, ignoring bookkeeping columns.
create function public.audit_diff(o jsonb, n jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(k, jsonb_build_object('from', o->k, 'to', n->k)), '{}')
  from jsonb_object_keys(n) k
  where k not in ('updated_at', 'created_at', 'position', 'id', 'workspace_id', 'created_by')
    and (o->k) is distinct from (n->k);
$$;

create function public.audit_row()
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
  insert into public.audit_log (workspace_id, actor_id, actor_email, action, entity, entity_id, summary, changes)
  values (ws, uid, (select u.email from auth.users u where u.id = uid), act, entity,
          coalesce(rec->>'id', rec->>'user_id'), left(label, 200), diff);
  return null;
end;
$$;

create trigger audit_contacts after insert or update or delete on public.contacts for each row execute function public.audit_row('contact');
create trigger audit_organizations after insert or update or delete on public.organizations for each row execute function public.audit_row('company');
create trigger audit_deals after insert or update or delete on public.deals for each row execute function public.audit_row('deal');
create trigger audit_tasks after insert or update or delete on public.tasks for each row execute function public.audit_row('task');
create trigger audit_fields after insert or update or delete on public.custom_fields for each row execute function public.audit_row('field');
create trigger audit_members after insert or update or delete on public.members for each row execute function public.audit_row('member');
create trigger audit_workspaces after update on public.workspaces for each row execute function public.audit_row('workspace');

-- ---------------------------------------------------------------- changing roles
-- Owners and admins can change other people's roles, with three rules: nobody becomes owner this way,
-- owners can't be demoted, and only an owner can make someone an admin or demote an admin.
create function public.change_role(ws uuid, member_id uuid, new_role public.member_role)
returns void language plpgsql security definer set search_path = '' as $$
declare
  cur_role public.member_role;
begin
  if not public.has_role(ws, '{owner,admin}') then
    raise exception 'Only owners and admins can change roles.' using errcode = '42501';
  end if;
  if member_id = auth.uid() then
    raise exception 'You can’t change your own role.' using errcode = '42501';
  end if;
  if new_role = 'owner' then
    raise exception 'Ownership can’t be handed over here.' using errcode = '42501';
  end if;
  select m.role into cur_role from public.members m where m.workspace_id = ws and m.user_id = member_id;
  if cur_role is null then
    raise exception 'That person isn’t in this workspace.' using errcode = 'P0002';
  end if;
  if cur_role = 'owner' then
    raise exception 'Owners can’t be demoted.' using errcode = '42501';
  end if;
  if (new_role = 'admin' or cur_role = 'admin') and not public.has_role(ws, '{owner}') then
    raise exception 'Only the owner can add or remove admins.' using errcode = '42501';
  end if;
  update public.members set role = new_role where workspace_id = ws and user_id = member_id;
end;
$$;
revoke execute on function public.change_role(uuid, uuid, public.member_role) from public, anon;
grant execute on function public.change_role(uuid, uuid, public.member_role) to authenticated;

-- ---------------------------------------------------------------- limits (flood protection)
-- Generous for a real small business, but a runaway script or a bot hits a wall instead of filling the database.
-- Checked once per statement, so a bulk import costs one count, not one per row.
create function public.enforce_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  cap   int := tg_argv[0]::int;
  what  text := tg_argv[1];
  ws    uuid;
  n     int;
begin
  for ws in select distinct workspace_id from inserted loop
    execute format('select count(*) from %I.%I where workspace_id = $1', tg_table_schema, tg_table_name) into n using ws;
    if n > cap then
      raise exception 'This workspace has reached its limit of % %. Contact hello@tycj.dev if you need more.', cap, what
        using errcode = '54000';
    end if;
  end loop;
  return null;
end;
$$;
create trigger limit_contacts after insert on public.contacts referencing new table as inserted for each statement execute function public.enforce_limit('20000', 'contacts');
create trigger limit_organizations after insert on public.organizations referencing new table as inserted for each statement execute function public.enforce_limit('5000', 'companies');
create trigger limit_deals after insert on public.deals referencing new table as inserted for each statement execute function public.enforce_limit('10000', 'deals');
create trigger limit_tasks after insert on public.tasks referencing new table as inserted for each statement execute function public.enforce_limit('20000', 'tasks');
create trigger limit_activities after insert on public.activities referencing new table as inserted for each statement execute function public.enforce_limit('50000', 'timeline entries');
create trigger limit_fields after insert on public.custom_fields referencing new table as inserted for each statement execute function public.enforce_limit('50', 'custom fields');
create trigger limit_invites after insert on public.invites referencing new table as inserted for each statement execute function public.enforce_limit('200', 'invites');

-- One person can own at most 10 workspaces (billing will lower this to 1 free workspace in M7).
create function public.enforce_workspace_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.role = 'owner' and (select count(*) from public.members m where m.user_id = new.user_id and m.role = 'owner') > 10 then
    raise exception 'You can own up to 10 workspaces.' using errcode = '54000';
  end if;
  return null;
end;
$$;
create trigger limit_owned_workspaces after insert on public.members for each row execute function public.enforce_workspace_limit();

-- ---------------------------------------------------------------- import: one statement per table, one log entry
-- Runs with the database's rights so it can write its one log entry (users can't write the log directly);
-- the role check below is what keeps viewers and other businesses out.
create or replace function public.import_contacts(ws uuid, rows jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  clean jsonb := '[]';
  r jsonb;
  em text;
  seen text[] := '{}';
  skipped int := 0;
  created int;
  orgs_created int;
begin
  if uid is null then
    raise exception 'You need to be signed in.' using errcode = '28000';
  end if;
  if not public.has_role(ws, '{owner,admin,member}') then
    raise exception 'Only owners, admins and members can import.' using errcode = '42501';
  end if;
  if jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) > 5000 then
    raise exception 'Send between 1 and 5000 rows at a time.' using errcode = '22023';
  end if;

  -- 1. Drop duplicate emails (already in the workspace, or earlier in the file).
  for r in select * from jsonb_array_elements(rows) loop
    em := nullif(lower(btrim(r->>'email')), '');
    if em is not null and (em = any (seen) or exists (
        select 1 from public.contacts c where c.workspace_id = ws and lower(c.email) = em)) then
      skipped := skipped + 1;
      continue;
    end if;
    if em is not null then seen := seen || em; end if;
    clean := clean || jsonb_build_array(r || jsonb_build_object('email', em));
  end loop;

  perform set_config('regulars.bulk', 'on', true);

  -- 2. Companies that don't exist yet, created once each (matched ignoring capitalization).
  with names as (
    select distinct on (lower(btrim(x->>'company'))) btrim(x->>'company') as name
    from jsonb_array_elements(clean) x where nullif(btrim(x->>'company'), '') is not null
  ), added as (
    insert into public.organizations (workspace_id, name, created_by)
    select ws, n.name, uid from names n
    where not exists (select 1 from public.organizations o where o.workspace_id = ws and lower(o.name) = lower(n.name))
    returning 1
  ) select count(*) into orgs_created from added;

  -- 3. All the contacts in one statement.
  with added as (
    insert into public.contacts (workspace_id, name, email, phone, title, organization_id, notes, tags, custom, created_by)
    select ws, btrim(x->>'name'), x->>'email', nullif(btrim(x->>'phone'), ''), nullif(btrim(x->>'title'), ''),
           (select o.id from public.organizations o where o.workspace_id = ws and lower(o.name) = lower(btrim(x->>'company')) limit 1),
           nullif(btrim(x->>'notes'), ''),
           coalesce((select array_agg(distinct lower(btrim(t))) from jsonb_array_elements_text(coalesce(x->'tags', '[]'::jsonb)) t where btrim(t) <> ''), '{}'),
           coalesce(x->'custom', '{}'::jsonb), uid
    from jsonb_array_elements(clean) x
    returning 1
  ) select count(*) into created from added;

  perform set_config('regulars.bulk', 'off', true);
  insert into public.audit_log (workspace_id, actor_id, actor_email, action, entity, summary, changes)
  values (ws, uid, (select u.email from auth.users u where u.id = uid), 'import', 'contact',
          created || ' contacts imported',
          jsonb_build_object('created', created, 'skipped', skipped, 'companies_created', orgs_created));

  return jsonb_build_object('created', created, 'skipped', skipped, 'companies_created', orgs_created);
end;
$$;

revoke execute on function public.audit_row(), public.audit_diff(jsonb, jsonb), public.enforce_limit(), public.enforce_workspace_limit() from public, anon, authenticated;
