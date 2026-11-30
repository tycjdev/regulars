-- M10 (part 2): saved views and bulk actions.
--   saved views   a person's own named filters on a list ("Wholesale, no email yet"), kept in the database so they
--                 follow them to any device. Private: nobody else sees them, not even the owner.
--   bulk actions  tag, untag or delete many contacts at once, written to the activity log as one entry.

-- ---------------------------------------------------------------- saved views
create table public.saved_views (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id      uuid not null,
  page         text not null check (page in ('contacts')),
  name         text not null check (char_length(btrim(name)) between 1 and 40),
  filters      jsonb not null default '{}' check (jsonb_typeof(filters) = 'object' and pg_column_size(filters) <= 2000),
  created_at   timestamptz not null default now(),
  -- someone who leaves the team takes their views with them
  foreign key (workspace_id, user_id) references public.members (workspace_id, user_id) on delete cascade,
  unique (workspace_id, user_id, page, name)
);
create index saved_views_owner_idx on public.saved_views (workspace_id, user_id, page);

alter table public.saved_views enable row level security;
create policy "people see their own views" on public.saved_views
  for select to authenticated using (user_id = (select auth.uid()) and public.is_member(workspace_id));
create policy "people save their own views" on public.saved_views
  for insert to authenticated with check (user_id = (select auth.uid()) and public.is_member(workspace_id));
create policy "people delete their own views" on public.saved_views
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.saved_views from anon;
grant select, insert, delete on public.saved_views to authenticated;

-- Twenty views per person per list is plenty, and stops a script from filling the table.
create function public.limit_saved_views()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.saved_views v
      where v.workspace_id = new.workspace_id and v.user_id = new.user_id and v.page = new.page) >= 20 then
    raise exception 'You can keep up to 20 saved views here. Delete one to save another.' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger saved_views_limit before insert on public.saved_views
  for each row execute function public.limit_saved_views();
revoke execute on function public.limit_saved_views() from public, anon, authenticated;

-- ---------------------------------------------------------------- bulk actions on contacts
alter table public.audit_log drop constraint audit_log_action_check;
alter table public.audit_log add constraint audit_log_action_check check (action in ('create', 'update', 'delete', 'import', 'bulk'));

-- op: 'add_tag' or 'remove_tag' (with a tag), or 'delete'. Only contacts in this workspace are touched, whatever ids
-- are sent. Returns how many changed.
create function public.bulk_contacts(ws uuid, ids uuid[], op text, tag text default null)
returns int language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  t   text := lower(btrim(coalesce(tag, '')));
  n   int;
  what text;
begin
  if uid is null then
    raise exception 'You need to be signed in.' using errcode = '28000';
  end if;
  if not public.has_role(ws, '{owner,admin,member}') then
    raise exception 'Only owners, admins and members can change contacts.' using errcode = '42501';
  end if;
  if ids is null or cardinality(ids) = 0 or cardinality(ids) > 1000 then
    raise exception 'Pick between 1 and 1000 contacts.' using errcode = '22023';
  end if;
  if op in ('add_tag', 'remove_tag') and char_length(t) not between 1 and 30 then
    raise exception 'A tag is 1 to 30 characters.' using errcode = '22023';
  end if;

  perform set_config('regulars.bulk', 'on', true);
  if op = 'add_tag' then
    -- contacts already at 20 tags are left as they are rather than failing the whole batch
    update public.contacts c set tags = c.tags || t
    where c.workspace_id = ws and c.id = any (ids) and not (t = any (c.tags)) and cardinality(c.tags) < 20;
    get diagnostics n = row_count;
    what := 'tagged “' || t || '”';
  elsif op = 'remove_tag' then
    update public.contacts c set tags = array_remove(c.tags, t)
    where c.workspace_id = ws and c.id = any (ids) and t = any (c.tags);
    get diagnostics n = row_count;
    what := 'untagged “' || t || '”';
  elsif op = 'delete' then
    delete from public.contacts c where c.workspace_id = ws and c.id = any (ids);
    get diagnostics n = row_count;
    what := 'deleted';
  else
    raise exception 'Unknown bulk action.' using errcode = '22023';
  end if;
  perform set_config('regulars.bulk', 'off', true);

  if n > 0 then
    insert into public.audit_log (workspace_id, actor_id, actor_email, action, entity, summary, changes)
    values (ws, uid, (select u.email from auth.users u where u.id = uid), 'bulk', 'contact',
            n || case when n = 1 then ' contact ' else ' contacts ' end || what,
            jsonb_build_object('op', op, 'count', n) || case when t <> '' then jsonb_build_object('tag', t) else '{}'::jsonb end);
  end if;
  return n;
end;
$$;
revoke execute on function public.bulk_contacts(uuid, uuid[], text, text) from public, anon;
grant execute on function public.bulk_contacts(uuid, uuid[], text, text) to authenticated;
