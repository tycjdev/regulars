-- M2: contacts (people), organizations (the businesses they belong to), tags and custom fields.
-- Same rule as M1: every row carries workspace_id and row level security decides who sees it.
-- Viewers can look; owners, admins and members can add, edit and delete; only owners and admins
-- can change which custom fields exist.

-- ---------------------------------------------------------------- helpers
-- Tags are short labels like "vip" or "wholesale": at most 20 per row, each 1 to 30 characters.
create function public.tags_ok(tags text[])
returns boolean language sql immutable set search_path = '' as $$
  select cardinality(tags) <= 20
     and not exists (select 1 from unnest(tags) t where char_length(btrim(t)) not between 1 and 30);
$$;

-- Keep updated_at honest without trusting the app to set it.
create function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------- tables
create table public.organizations (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 120),
  website      text check (website is null or char_length(website) <= 200),
  phone        text check (phone is null or char_length(phone) <= 40),
  notes        text check (notes is null or char_length(notes) <= 5000),
  tags         text[] not null default '{}' check (public.tags_ok(tags)),
  created_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- lets contacts point at an organization *in the same workspace* (see the foreign key below)
  unique (id, workspace_id)
);
create index organizations_workspace_name_idx on public.organizations (workspace_id, lower(name));

create table public.contacts (
  id              uuid primary key default gen_random_uuid(),
  workspace_id    uuid not null references public.workspaces (id) on delete cascade,
  name            text not null check (char_length(btrim(name)) between 1 and 120),
  email           text check (email is null or (char_length(email) <= 200 and position('@' in email) > 1)),
  phone           text check (phone is null or char_length(phone) <= 40),
  title           text check (title is null or char_length(title) <= 120),
  organization_id uuid,
  notes           text check (notes is null or char_length(notes) <= 5000),
  tags            text[] not null default '{}' check (public.tags_ok(tags)),
  custom          jsonb not null default '{}' check (jsonb_typeof(custom) = 'object' and pg_column_size(custom) <= 8000),
  created_by      uuid references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  -- A contact can only belong to an organization from its own workspace. Deleting the
  -- organization keeps the contact and just clears the link.
  foreign key (organization_id, workspace_id) references public.organizations (id, workspace_id)
    on delete set null (organization_id)
);
create index contacts_workspace_name_idx on public.contacts (workspace_id, lower(name));
create index contacts_organization_idx on public.contacts (organization_id);
create index contacts_tags_idx on public.contacts using gin (tags);

-- The extra fields a business wants on its contacts ("Birthday", "Usual order"...).
-- Values live in contacts.custom, keyed by the field's id.
create type public.field_kind as enum ('text', 'number', 'date');
create table public.custom_fields (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  label        text not null check (char_length(btrim(label)) between 1 and 40),
  kind         public.field_kind not null default 'text',
  position     int not null default 0,
  created_at   timestamptz not null default now(),
  unique (workspace_id, label)
);

create trigger organizations_touch before update on public.organizations
  for each row execute function public.touch_updated_at();
create trigger contacts_touch before update on public.contacts
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- row level security
alter table public.organizations enable row level security;
alter table public.contacts      enable row level security;
alter table public.custom_fields enable row level security;

create policy "members can view organizations" on public.organizations
  for select to authenticated using (public.is_member(workspace_id));
create policy "editors can add organizations" on public.organizations
  for insert to authenticated with check (
    public.has_role(workspace_id, '{owner,admin,member}') and created_by = (select auth.uid())
  );
create policy "editors can edit organizations" on public.organizations
  for update to authenticated
  using (public.has_role(workspace_id, '{owner,admin,member}'))
  with check (public.has_role(workspace_id, '{owner,admin,member}'));
create policy "editors can delete organizations" on public.organizations
  for delete to authenticated using (public.has_role(workspace_id, '{owner,admin,member}'));

create policy "members can view contacts" on public.contacts
  for select to authenticated using (public.is_member(workspace_id));
create policy "editors can add contacts" on public.contacts
  for insert to authenticated with check (
    public.has_role(workspace_id, '{owner,admin,member}') and created_by = (select auth.uid())
  );
create policy "editors can edit contacts" on public.contacts
  for update to authenticated
  using (public.has_role(workspace_id, '{owner,admin,member}'))
  with check (public.has_role(workspace_id, '{owner,admin,member}'));
create policy "editors can delete contacts" on public.contacts
  for delete to authenticated using (public.has_role(workspace_id, '{owner,admin,member}'));

create policy "members can view fields" on public.custom_fields
  for select to authenticated using (public.is_member(workspace_id));
create policy "admins can add fields" on public.custom_fields
  for insert to authenticated with check (public.has_role(workspace_id, '{owner,admin}'));
create policy "admins can edit fields" on public.custom_fields
  for update to authenticated
  using (public.has_role(workspace_id, '{owner,admin}'))
  with check (public.has_role(workspace_id, '{owner,admin}'));
create policy "admins can delete fields" on public.custom_fields
  for delete to authenticated using (public.has_role(workspace_id, '{owner,admin}'));

-- ---------------------------------------------------------------- permissions
-- Rows never move between workspaces: workspace_id, created_by and created_at can't be updated.
revoke all on public.organizations, public.contacts, public.custom_fields from anon;
grant select, insert, delete on public.organizations, public.contacts, public.custom_fields to authenticated;
grant update (name, website, phone, notes, tags) on public.organizations to authenticated;
grant update (name, email, phone, title, organization_id, notes, tags, custom) on public.contacts to authenticated;
grant update (label, kind, position) on public.custom_fields to authenticated;

revoke execute on function public.tags_ok(text[]), public.touch_updated_at() from public, anon;
grant execute on function public.tags_ok(text[]) to authenticated;
