-- M10 (part 5), from the review:
--   last touch    when each contact was last heard from, for a "gone quiet" filter (no AI needed)
--   stages        owners and admins can add, reorder and remove pipeline stages, not just rename them
--   field cleanup deleting a custom field also clears its values from every contact

-- ---------------------------------------------------------------- when each contact was last touched
-- The latest note, call, meeting or email on their timeline, or when they were added if there's nothing yet.
-- Runs as the caller, so it only ever sees contacts they're allowed to see.
create function public.contact_last_touch(ws uuid)
returns table (contact_id uuid, last_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select c.id, greatest(c.created_at, max(a.occurred_at))
  from public.contacts c
  left join public.activities a on a.contact_id = c.id and a.workspace_id = ws
  where c.workspace_id = ws
  group by c.id, c.created_at;
$$;
revoke execute on function public.contact_last_touch(uuid) from public, anon;
grant execute on function public.contact_last_touch(uuid) to authenticated;

-- ---------------------------------------------------------------- editing stages
-- Open stages come first, in the order the owner chooses; Won and Lost always stay at the end of the board.
-- At most 8 open stages, at least 1. A stage that still has deals can't be removed: move them first.

create function public.add_stage(ws uuid, stage_name text, chance int)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  nm  text := btrim(coalesce(stage_name, ''));
  pos int;
  sid uuid;
begin
  if not public.has_role(ws, '{owner,admin}') then
    raise exception 'Only owners and admins can change the stages.' using errcode = '42501';
  end if;
  if char_length(nm) not between 1 and 40 then
    raise exception 'A stage name is 1 to 40 characters.' using errcode = '22023';
  end if;
  if chance is null or chance not between 0 and 100 then
    raise exception 'The chance of winning is between 0 and 100.' using errcode = '22023';
  end if;
  if (select count(*) from public.pipeline_stages s where s.workspace_id = ws and s.kind = 'open') >= 8 then
    raise exception 'You can have up to 8 open stages.' using errcode = '23514';
  end if;
  -- the new stage goes just before Won and Lost, which move up one
  select coalesce(max(s.position), -1) + 1 into pos from public.pipeline_stages s where s.workspace_id = ws and s.kind = 'open';
  update public.pipeline_stages s set position = s.position + 1 where s.workspace_id = ws and s.position >= pos;
  insert into public.pipeline_stages (workspace_id, name, kind, position, win_chance)
  values (ws, nm, 'open', pos, chance) returning id into sid;
  return sid;
end;
$$;

-- direction: -1 moves the stage left (earlier on the board), 1 moves it right. Only open stages move.
create function public.move_stage(ws uuid, stage uuid, direction int)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me    public.pipeline_stages;
  other public.pipeline_stages;
begin
  if not public.has_role(ws, '{owner,admin}') then
    raise exception 'Only owners and admins can change the stages.' using errcode = '42501';
  end if;
  select * into me from public.pipeline_stages s where s.id = stage and s.workspace_id = ws;
  if me.id is null or me.kind <> 'open' then
    raise exception 'Won and Lost always stay at the end.' using errcode = '22023';
  end if;
  select * into other from public.pipeline_stages s
  where s.workspace_id = ws and s.kind = 'open'
    and case when direction < 0 then s.position < me.position else s.position > me.position end
  order by case when direction < 0 then -s.position else s.position end limit 1;
  if other.id is null then return; end if;   -- already first or last: nothing to do
  update public.pipeline_stages set position = other.position where id = me.id;
  update public.pipeline_stages set position = me.position where id = other.id;
end;
$$;

create function public.remove_stage(ws uuid, stage uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me public.pipeline_stages;
  n  int;
begin
  if not public.has_role(ws, '{owner,admin}') then
    raise exception 'Only owners and admins can change the stages.' using errcode = '42501';
  end if;
  select * into me from public.pipeline_stages s where s.id = stage and s.workspace_id = ws;
  if me.id is null then
    raise exception 'That stage isn’t in this workspace.' using errcode = 'P0002';
  end if;
  if me.kind <> 'open' then
    raise exception 'Won and Lost can be renamed, but not removed.' using errcode = '22023';
  end if;
  if (select count(*) from public.pipeline_stages s where s.workspace_id = ws and s.kind = 'open') <= 1 then
    raise exception 'The board needs at least one open stage.' using errcode = '22023';
  end if;
  select count(*) into n from public.deals d where d.stage_id = stage;
  if n > 0 then
    raise exception 'Move its % % to another stage first.', n, case when n = 1 then 'deal' else 'deals' end using errcode = '23503';
  end if;
  delete from public.pipeline_stages where id = stage;
  update public.pipeline_stages s set position = s.position - 1 where s.workspace_id = ws and s.position > me.position;
end;
$$;

revoke execute on function public.add_stage(uuid, text, int), public.move_stage(uuid, uuid, int), public.remove_stage(uuid, uuid) from public, anon;
grant execute on function public.add_stage(uuid, text, int), public.move_stage(uuid, uuid, int), public.remove_stage(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------- deleting a custom field clears its values
create function public.clear_field_values()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('regulars.bulk', 'on', true);   -- one field, not one log entry per contact
  update public.contacts c set custom = c.custom - old.id::text where c.workspace_id = old.workspace_id and c.custom ? old.id::text;
  perform set_config('regulars.bulk', 'off', true);
  return old;
end;
$$;
create trigger custom_fields_clear after delete on public.custom_fields
  for each row execute function public.clear_field_values();
revoke execute on function public.clear_field_values() from public, anon, authenticated;

-- ---------------------------------------------------------------- bulk actions on companies
-- Like bulk_contacts: tag, untag or delete many companies at once, only in this workspace, one activity log entry.
-- Deleting a company keeps its people and deals; they just lose the link to it.
create function public.bulk_companies(ws uuid, ids uuid[], op text, tag text default null)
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
    raise exception 'Only owners, admins and members can change companies.' using errcode = '42501';
  end if;
  if ids is null or cardinality(ids) = 0 or cardinality(ids) > 1000 then
    raise exception 'Pick between 1 and 1000 companies.' using errcode = '22023';
  end if;
  if op in ('add_tag', 'remove_tag') and char_length(t) not between 1 and 30 then
    raise exception 'A tag is 1 to 30 characters.' using errcode = '22023';
  end if;

  perform set_config('regulars.bulk', 'on', true);
  if op = 'add_tag' then
    update public.organizations o set tags = o.tags || t
    where o.workspace_id = ws and o.id = any (ids) and not (t = any (o.tags)) and cardinality(o.tags) < 20;
    get diagnostics n = row_count;
    what := 'tagged “' || t || '”';
  elsif op = 'remove_tag' then
    update public.organizations o set tags = array_remove(o.tags, t)
    where o.workspace_id = ws and o.id = any (ids) and t = any (o.tags);
    get diagnostics n = row_count;
    what := 'untagged “' || t || '”';
  elsif op = 'delete' then
    delete from public.organizations o where o.workspace_id = ws and o.id = any (ids);
    get diagnostics n = row_count;
    what := 'deleted';
  else
    raise exception 'Unknown bulk action.' using errcode = '22023';
  end if;
  perform set_config('regulars.bulk', 'off', true);

  if n > 0 then
    insert into public.audit_log (workspace_id, actor_id, actor_email, action, entity, summary, changes)
    values (ws, uid, (select u.email from auth.users u where u.id = uid), 'bulk', 'company',
            n || case when n = 1 then ' company ' else ' companies ' end || what,
            jsonb_build_object('op', op, 'count', n) || case when t <> '' then jsonb_build_object('tag', t) else '{}'::jsonb end);
  end if;
  return n;
end;
$$;
revoke execute on function public.bulk_companies(uuid, uuid[], text, text) from public, anon;
grant execute on function public.bulk_companies(uuid, uuid[], text, text) to authenticated;
