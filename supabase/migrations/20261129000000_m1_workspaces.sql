-- M1: workspaces (a company using Regulars), their members, and invites.
-- Every table has row level security: the database itself decides who can see each row,
-- so one company's data can never reach another company, even if the app has a bug.

-- ---------------------------------------------------------------- types
create type public.member_role as enum ('owner', 'admin', 'member', 'viewer');

-- ---------------------------------------------------------------- tables
create table public.workspaces (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 1 and 80),
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);

create table public.members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  role         public.member_role not null default 'member',
  email        text not null,              -- copied from the account, for showing the team list
  created_at   timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index members_user_id_idx on public.members (user_id);

create table public.invites (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  email        text not null check (email = lower(email) and position('@' in email) > 1),
  role         public.member_role not null default 'member' check (role <> 'owner'),
  token        uuid not null unique default gen_random_uuid(),
  invited_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null default now() + interval '7 days',
  accepted_at  timestamptz,
  accepted_by  uuid references auth.users (id) on delete set null
);
-- one open invite per email per workspace
create unique index invites_one_open_per_email on public.invites (workspace_id, email) where accepted_at is null;

-- ---------------------------------------------------------------- helpers
-- "Is the signed-in user a member of this workspace?" Runs with elevated rights so policies
-- can call it without looping back into the members table's own policy.
create function public.is_member(ws uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m
    where m.workspace_id = ws and m.user_id = (select auth.uid())
  );
$$;

create function public.has_role(ws uuid, roles public.member_role[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m
    where m.workspace_id = ws and m.user_id = (select auth.uid()) and m.role = any (roles)
  );
$$;

-- ---------------------------------------------------------------- row level security
alter table public.workspaces enable row level security;
alter table public.members    enable row level security;
alter table public.invites    enable row level security;

-- workspaces: members can see; owners and admins can rename; only owners can delete.
-- New workspaces are created through create_workspace(), never inserted directly.
create policy "members can view their workspaces" on public.workspaces
  for select to authenticated using (public.is_member(id));
create policy "owners and admins can update" on public.workspaces
  for update to authenticated
  using (public.has_role(id, '{owner,admin}'))
  with check (public.has_role(id, '{owner,admin}'));
create policy "owners can delete" on public.workspaces
  for delete to authenticated using (public.has_role(id, '{owner}'));

-- members: you can see your teammates. Joining happens through create_workspace() or
-- accept_invite(). Anyone can leave; owners and admins can remove people; owners can't be removed.
create policy "members can view teammates" on public.members
  for select to authenticated using (public.is_member(workspace_id));
create policy "leave, or remove non-owners as admin" on public.members
  for delete to authenticated using (
    role <> 'owner'
    and (user_id = (select auth.uid()) or public.has_role(workspace_id, '{owner,admin}'))
  );

-- invites: only owners and admins can see, create, or cancel them.
create policy "admins can view invites" on public.invites
  for select to authenticated using (public.has_role(workspace_id, '{owner,admin}'));
create policy "admins can invite" on public.invites
  for insert to authenticated with check (
    public.has_role(workspace_id, '{owner,admin}') and invited_by = (select auth.uid())
  );
create policy "admins can cancel invites" on public.invites
  for delete to authenticated using (public.has_role(workspace_id, '{owner,admin}'));

-- ---------------------------------------------------------------- actions (RPC)
-- Create a workspace and make the creator its owner, in one step.
create function public.create_workspace(ws_name text)
returns public.workspaces language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  ws  public.workspaces;
  em  text;
begin
  if uid is null then
    raise exception 'You need to be signed in.' using errcode = '28000';
  end if;
  select u.email into em from auth.users u where u.id = uid;
  insert into public.workspaces (name, created_by) values (btrim(ws_name), uid) returning * into ws;
  insert into public.members (workspace_id, user_id, role, email) values (ws.id, uid, 'owner', coalesce(em, ''));
  return ws;
end;
$$;

-- What an invite link is for, so the accept page can show it. The token itself is the secret.
create function public.get_invite(invite_token uuid)
returns table (workspace_name text, role public.member_role, email text, expired boolean, accepted boolean)
language sql stable security definer set search_path = '' as $$
  select w.name, i.role, i.email, i.expires_at < now(), i.accepted_at is not null
  from public.invites i join public.workspaces w on w.id = i.workspace_id
  where i.token = invite_token and (select auth.uid()) is not null;
$$;

-- Accept an invite: the signed-in account's email must match the invited email.
create function public.accept_invite(invite_token uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  em  text;
  inv public.invites;
begin
  if uid is null then
    raise exception 'You need to be signed in.' using errcode = '28000';
  end if;
  select lower(u.email) into em from auth.users u where u.id = uid;
  select * into inv from public.invites i where i.token = invite_token for update;
  if not found then
    raise exception 'This invite link is not valid.' using errcode = 'P0002';
  end if;
  if inv.accepted_at is not null then
    raise exception 'This invite has already been used.' using errcode = 'P0001';
  end if;
  if inv.expires_at < now() then
    raise exception 'This invite has expired. Ask for a new one.' using errcode = 'P0001';
  end if;
  if inv.email <> em then
    raise exception 'This invite is for a different email address.' using errcode = '42501';
  end if;
  insert into public.members (workspace_id, user_id, role, email)
    values (inv.workspace_id, uid, inv.role, em)
    on conflict (workspace_id, user_id) do nothing;
  update public.invites set accepted_at = now(), accepted_by = uid where id = inv.id;
  return inv.workspace_id;
end;
$$;

-- ---------------------------------------------------------------- permissions
-- Signed-out visitors get nothing. Signed-in users get table access, filtered by the policies above.
revoke all on public.workspaces, public.members, public.invites from anon;
grant select, update, delete on public.workspaces to authenticated;
grant select, delete on public.members to authenticated;
grant select, insert, delete on public.invites to authenticated;

revoke execute on function public.is_member(uuid), public.has_role(uuid, public.member_role[]),
  public.create_workspace(text), public.get_invite(uuid), public.accept_invite(uuid) from public, anon;
grant execute on function public.is_member(uuid), public.has_role(uuid, public.member_role[]),
  public.create_workspace(text), public.get_invite(uuid), public.accept_invite(uuid) to authenticated;
