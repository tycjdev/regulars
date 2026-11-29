-- M3: the deals pipeline. Each workspace gets five stages (Lead → Contacted → Proposal → Won / Lost),
-- deals move between them, and every amount is shown in the workspace's own currency.
-- Same rules as before: row level security on everything, viewers can look but not change.

-- ---------------------------------------------------------------- currency per workspace
alter table public.workspaces
  add column currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$');

-- create_workspace now takes an optional currency (ISO code like 'PHP'); old calls still work.
drop function public.create_workspace(text);
create function public.create_workspace(ws_name text, ws_currency text default 'USD')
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
  insert into public.workspaces (name, created_by, currency)
    values (btrim(ws_name), uid, upper(coalesce(nullif(btrim(ws_currency), ''), 'USD')))
    returning * into ws;
  insert into public.members (workspace_id, user_id, role, email) values (ws.id, uid, 'owner', coalesce(em, ''));
  return ws;
end;
$$;

-- ---------------------------------------------------------------- stages
create type public.stage_kind as enum ('open', 'won', 'lost');

create table public.pipeline_stages (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 40),
  kind         public.stage_kind not null default 'open',
  position     int not null,
  created_at   timestamptz not null default now(),
  unique (id, workspace_id),
  unique (workspace_id, position) deferrable initially deferred
);

-- Every new workspace starts with the same five stages.
create function public.add_default_stages()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.pipeline_stages (workspace_id, name, kind, position) values
    (new.id, 'Lead', 'open', 0),
    (new.id, 'Contacted', 'open', 1),
    (new.id, 'Proposal', 'open', 2),
    (new.id, 'Won', 'won', 3),
    (new.id, 'Lost', 'lost', 4);
  return new;
end;
$$;
create trigger workspaces_default_stages after insert on public.workspaces
  for each row execute function public.add_default_stages();

-- ...and workspaces made before M3 get them now.
insert into public.pipeline_stages (workspace_id, name, kind, position)
select w.id, s.name, s.kind::public.stage_kind, s.position
from public.workspaces w
cross join (values ('Lead', 'open', 0), ('Contacted', 'open', 1), ('Proposal', 'open', 2), ('Won', 'won', 3), ('Lost', 'lost', 4))
  as s (name, kind, position)
where not exists (select 1 from public.pipeline_stages p where p.workspace_id = w.id);

-- ---------------------------------------------------------------- deals
-- Deals point at a contact and a company *in the same workspace*, like contacts do.
alter table public.contacts add constraint contacts_id_workspace_key unique (id, workspace_id);

create table public.deals (
  id              uuid primary key default gen_random_uuid(),
  workspace_id    uuid not null references public.workspaces (id) on delete cascade,
  title           text not null check (char_length(btrim(title)) between 1 and 140),
  value           numeric(14, 2) check (value is null or value >= 0),
  stage_id        uuid not null,
  position        double precision not null default 0,
  contact_id      uuid,
  organization_id uuid,
  expected_close  date,
  notes           text check (notes is null or char_length(notes) <= 5000),
  created_by      uuid references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  foreign key (stage_id, workspace_id) references public.pipeline_stages (id, workspace_id),
  foreign key (contact_id, workspace_id) references public.contacts (id, workspace_id) on delete set null (contact_id),
  foreign key (organization_id, workspace_id) references public.organizations (id, workspace_id) on delete set null (organization_id)
);
create index deals_workspace_stage_idx on public.deals (workspace_id, stage_id, position);
create index deals_contact_idx on public.deals (contact_id);
create index deals_organization_idx on public.deals (organization_id);

create trigger deals_touch before update on public.deals
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- row level security
alter table public.pipeline_stages enable row level security;
alter table public.deals           enable row level security;

create policy "members can view stages" on public.pipeline_stages
  for select to authenticated using (public.is_member(workspace_id));
create policy "admins can rename stages" on public.pipeline_stages
  for update to authenticated
  using (public.has_role(workspace_id, '{owner,admin}'))
  with check (public.has_role(workspace_id, '{owner,admin}'));

create policy "members can view deals" on public.deals
  for select to authenticated using (public.is_member(workspace_id));
create policy "editors can add deals" on public.deals
  for insert to authenticated with check (
    public.has_role(workspace_id, '{owner,admin,member}') and created_by = (select auth.uid())
  );
create policy "editors can edit deals" on public.deals
  for update to authenticated
  using (public.has_role(workspace_id, '{owner,admin,member}'))
  with check (public.has_role(workspace_id, '{owner,admin,member}'));
create policy "editors can delete deals" on public.deals
  for delete to authenticated using (public.has_role(workspace_id, '{owner,admin,member}'));

-- ---------------------------------------------------------------- permissions
revoke all on public.pipeline_stages, public.deals from anon;
grant select on public.pipeline_stages to authenticated;
grant update (name) on public.pipeline_stages to authenticated;
grant select, insert, delete on public.deals to authenticated;
grant update (title, value, stage_id, position, contact_id, organization_id, expected_close, notes) on public.deals to authenticated;

-- workspaces: owners and admins may change the name and the currency, nothing else.
revoke update on public.workspaces from authenticated;
grant update (name, currency) on public.workspaces to authenticated;

revoke execute on function public.create_workspace(text, text), public.add_default_stages() from public, anon;
grant execute on function public.create_workspace(text, text) to authenticated;

-- ---------------------------------------------------------------- live updates
-- Supabase Realtime streams changes to deals to everyone allowed to see them (it respects RLS).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.deals;
  end if;
end;
$$;
