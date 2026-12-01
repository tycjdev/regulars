-- M11 (part 2): hand over a workspace, delete a workspace, and delete your own account.
-- Paid Pro subscriptions are charged to the owner's card through Paddle, so none of these may leave a running
-- subscription behind: cancel Pro first (one already set to cancel at the end of the period is fine).

create function public.has_running_subscription(ws uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.subscriptions s
                 where s.workspace_id = ws and s.status in ('active', 'trialing', 'past_due')
                   and coalesce(s.scheduled_change, '') <> 'cancel');
$$;
revoke execute on function public.has_running_subscription(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- hand over a workspace
create function public.transfer_ownership(ws uuid, new_owner uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  cap int := (select p.owned_workspaces from public.plans p where p.id = 'free');
begin
  if not public.has_role(ws, '{owner}') then
    raise exception 'Only the owner can hand over the workspace.' using errcode = '42501';
  end if;
  if new_owner = uid then
    raise exception 'You already own this workspace.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.members m where m.workspace_id = ws and m.user_id = new_owner) then
    raise exception 'Pick someone who is already on the team.' using errcode = 'P0002';
  end if;
  if public.has_running_subscription(ws) then
    raise exception 'Pro is paid with your card. Cancel it in Billing first; the new owner can upgrade again.' using errcode = '55000';
  end if;
  if (select count(*) from public.members m where m.user_id = new_owner and m.role = 'owner') >= cap then
    raise exception 'They already own % workspaces, the most anyone can.', cap using errcode = '54000';
  end if;
  update public.members set role = 'admin' where workspace_id = ws and user_id = uid;
  update public.members set role = 'owner' where workspace_id = ws and user_id = new_owner;
end;
$$;

-- ---------------------------------------------------------------- delete a workspace
create function public.delete_workspace(ws uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role(ws, '{owner}') then
    raise exception 'Only the owner can delete the workspace.' using errcode = '42501';
  end if;
  if public.has_running_subscription(ws) then
    raise exception 'This workspace is on Pro. Cancel it in Billing first, so your card isn''t charged for a workspace that''s gone.' using errcode = '55000';
  end if;
  delete from public.workspaces where id = ws;
end;
$$;

-- ---------------------------------------------------------------- delete your account
create function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid  uuid := auth.uid();
  busy text;
  paid text;
  stay uuid[];
begin
  if uid is null then
    raise exception 'You need to be signed in.' using errcode = '28000';
  end if;
  -- Workspaces you own that other people use need a new owner first.
  select string_agg('“' || w.name || '”', ', ' order by w.name) into busy
  from public.workspaces w join public.members m on m.workspace_id = w.id and m.user_id = uid and m.role = 'owner'
  where exists (select 1 from public.members o where o.workspace_id = w.id and o.user_id <> uid);
  if busy is not null then
    raise exception 'Hand over or delete % first: other people use it.', busy using errcode = '55000';
  end if;
  select string_agg('“' || w.name || '”', ', ' order by w.name) into paid
  from public.workspaces w join public.members m on m.workspace_id = w.id and m.user_id = uid and m.role = 'owner'
  where public.has_running_subscription(w.id);
  if paid is not null then
    raise exception 'Cancel Pro on % in Billing first.', paid using errcode = '55000';
  end if;

  -- Your email leaves the activity log; the entries stay, from "a deleted account".
  update public.audit_log set actor_email = null where actor_id = uid;
  update public.audit_log a set summary = 'a former member'
  where a.entity = 'member' and a.entity_id = uid::text;

  -- The workspaces you leave behind each get one plain line in their log, with no name.
  select array_agg(m.workspace_id) into stay from public.members m where m.user_id = uid and m.role <> 'owner';

  -- Workspaces only you use go with you; then the account itself (memberships go with it). The per-row log entries
  -- for these removals are skipped: they'd be written by an account that no longer exists.
  perform set_config('regulars.bulk', 'on', true);
  delete from public.workspaces w
  where exists (select 1 from public.members m where m.workspace_id = w.id and m.user_id = uid and m.role = 'owner');
  delete from auth.users where id = uid;
  perform set_config('regulars.bulk', 'off', true);

  insert into public.audit_log (workspace_id, actor_id, actor_email, action, entity, summary, changes)
  select ws, null, null, 'delete', 'member', 'a member deleted their account', '{}'::jsonb from unnest(coalesce(stay, '{}')) ws;
end;
$$;

revoke execute on function public.transfer_ownership(uuid, uuid), public.delete_workspace(uuid), public.delete_my_account() from public, anon;
grant execute on function public.transfer_ownership(uuid, uuid), public.delete_workspace(uuid), public.delete_my_account() to authenticated;
