-- M10 (part 3): merge two contacts that are the same person.
-- The kept contact gets the other one's timeline, tasks and deals; its empty fields are filled from the other;
-- tags are combined; notes are joined. Then the other contact is deleted. One entry in the activity log says so.

alter table public.audit_log drop constraint audit_log_action_check;
alter table public.audit_log add constraint audit_log_action_check
  check (action in ('create', 'update', 'delete', 'import', 'bulk', 'merge'));

create function public.merge_contacts(ws uuid, keep uuid, other uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid  uuid := auth.uid();
  k    public.contacts;
  o    public.contacts;
  moved_activities int;
  moved_tasks int;
  moved_deals int;
begin
  if uid is null then
    raise exception 'You need to be signed in.' using errcode = '28000';
  end if;
  if not public.has_role(ws, '{owner,admin,member}') then
    raise exception 'Only owners, admins and members can merge contacts.' using errcode = '42501';
  end if;
  if keep = other then
    raise exception 'Pick two different contacts.' using errcode = '22023';
  end if;
  select * into k from public.contacts c where c.id = keep and c.workspace_id = ws for update;
  select * into o from public.contacts c where c.id = other and c.workspace_id = ws for update;
  if k.id is null or o.id is null then
    raise exception 'Both contacts have to be in this workspace.' using errcode = 'P0002';
  end if;

  perform set_config('regulars.bulk', 'on', true);
  update public.activities set contact_id = keep where workspace_id = ws and contact_id = other;
  get diagnostics moved_activities = row_count;
  update public.tasks set contact_id = keep where workspace_id = ws and contact_id = other;
  get diagnostics moved_tasks = row_count;
  update public.deals set contact_id = keep where workspace_id = ws and contact_id = other;
  get diagnostics moved_deals = row_count;

  update public.contacts c set
    email           = coalesce(k.email, o.email),
    phone           = coalesce(k.phone, o.phone),
    title           = coalesce(k.title, o.title),
    organization_id = coalesce(k.organization_id, o.organization_id),
    -- the kept contact's tags first, then the other's, at most 20
    tags            = (select coalesce(array_agg(t order by n), '{}') from (
                         select t, min(n) n from unnest(k.tags || o.tags) with ordinality u(t, n) group by t order by min(n) limit 20) x),
    -- the kept contact's answers win where both have one
    custom          = o.custom || k.custom,
    notes           = left(nullif(concat_ws(E'\n\n', nullif(btrim(k.notes), ''), nullif(btrim(o.notes), '')), ''), 5000)
  where c.id = keep;

  delete from public.contacts c where c.id = other;
  perform set_config('regulars.bulk', 'off', true);

  insert into public.audit_log (workspace_id, actor_id, actor_email, action, entity, entity_id, summary, changes)
  values (ws, uid, (select u.email from auth.users u where u.id = uid), 'merge', 'contact', keep::text,
          left(k.name || ' ← ' || o.name, 200),
          jsonb_build_object('merged', o.name, 'activities', moved_activities, 'tasks', moved_tasks, 'deals', moved_deals));

  return jsonb_build_object('activities', moved_activities, 'tasks', moved_tasks, 'deals', moved_deals);
end;
$$;
revoke execute on function public.merge_contacts(uuid, uuid, uuid) from public, anon;
grant execute on function public.merge_contacts(uuid, uuid, uuid) to authenticated;
