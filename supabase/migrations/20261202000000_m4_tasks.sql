-- M4: activity and tasks. A timeline of notes, calls and meetings for each customer, follow-up tasks with
-- due dates, and the data a morning reminder email needs (each workspace's timezone, and each person's choice).
-- Same rules as before: every row carries its workspace, RLS decides who sees it, viewers can look but not change.

-- ---------------------------------------------------------------- workspace timezone, personal email choice
-- A real timezone name ('Asia/Manila', 'America/Chicago'...). Checked against Postgres's own list, because a
-- made-up name would break the reminder job for everyone.
create function public.valid_timezone(tz text)
returns boolean language plpgsql immutable set search_path = '' as $$
begin
  perform now() at time zone tz;
  return char_length(tz) <= 64;
exception when others then
  return false;
end;
$$;
alter table public.workspaces
  add column timezone text not null default 'UTC' check (public.valid_timezone(timezone));
grant update (timezone) on public.workspaces to authenticated;

-- Everyone gets the morning email unless they turn it off. Each person can change only their own choice.
alter table public.members add column daily_digest boolean not null default true;
create policy "you can change your own email choice" on public.members
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
grant update (daily_digest) on public.members to authenticated;

-- Tasks can point at a deal, so deals need the same (id, workspace) key contacts got in M3.
alter table public.deals add constraint deals_id_workspace_key unique (id, workspace_id);

-- ---------------------------------------------------------------- activities (the timeline)
create type public.activity_kind as enum ('note', 'call', 'meeting', 'email');

create table public.activities (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  contact_id   uuid not null,
  kind         public.activity_kind not null default 'note',
  body         text not null check (char_length(btrim(body)) between 1 and 5000),
  occurred_at  timestamptz not null default now(),
  created_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  -- the contact must be in the same workspace; deleting the contact deletes its timeline
  foreign key (contact_id, workspace_id) references public.contacts (id, workspace_id) on delete cascade
);
create index activities_contact_idx on public.activities (contact_id, occurred_at desc);

-- ---------------------------------------------------------------- tasks
create table public.tasks (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  title        text not null check (char_length(btrim(title)) between 1 and 200),
  due_on       date,
  done_at      timestamptz,
  assignee_id  uuid,
  contact_id   uuid,
  deal_id      uuid,
  created_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- everything a task points at must be in the same workspace
  foreign key (workspace_id, assignee_id) references public.members (workspace_id, user_id) on delete set null (assignee_id),
  foreign key (contact_id, workspace_id) references public.contacts (id, workspace_id) on delete set null (contact_id),
  foreign key (deal_id, workspace_id) references public.deals (id, workspace_id) on delete set null (deal_id)
);
create index tasks_open_idx on public.tasks (workspace_id, due_on) where done_at is null;
create index tasks_assignee_idx on public.tasks (assignee_id) where done_at is null;
create index tasks_contact_idx on public.tasks (contact_id);

create trigger tasks_touch before update on public.tasks
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- row level security
alter table public.activities enable row level security;
alter table public.tasks      enable row level security;

create policy "members can view activity" on public.activities
  for select to authenticated using (public.is_member(workspace_id));
create policy "editors can log activity" on public.activities
  for insert to authenticated with check (
    public.has_role(workspace_id, '{owner,admin,member}') and created_by = (select auth.uid())
  );
create policy "authors and admins can edit activity" on public.activities
  for update to authenticated
  using (public.has_role(workspace_id, '{owner,admin}') or (created_by = (select auth.uid()) and public.has_role(workspace_id, '{member}')))
  with check (public.has_role(workspace_id, '{owner,admin,member}'));
create policy "authors and admins can delete activity" on public.activities
  for delete to authenticated
  using (public.has_role(workspace_id, '{owner,admin}') or (created_by = (select auth.uid()) and public.has_role(workspace_id, '{member}')));

create policy "members can view tasks" on public.tasks
  for select to authenticated using (public.is_member(workspace_id));
create policy "editors can add tasks" on public.tasks
  for insert to authenticated with check (
    public.has_role(workspace_id, '{owner,admin,member}') and created_by = (select auth.uid())
  );
create policy "editors can edit tasks" on public.tasks
  for update to authenticated
  using (public.has_role(workspace_id, '{owner,admin,member}'))
  with check (public.has_role(workspace_id, '{owner,admin,member}'));
create policy "editors can delete tasks" on public.tasks
  for delete to authenticated using (public.has_role(workspace_id, '{owner,admin,member}'));

revoke all on public.activities, public.tasks from anon;
grant select, insert, delete on public.activities, public.tasks to authenticated;
grant update (kind, body, occurred_at) on public.activities to authenticated;
grant update (title, due_on, done_at, assignee_id, contact_id, deal_id) on public.tasks to authenticated;

-- ---------------------------------------------------------------- morning reminders
-- One email per person, per workspace, per day: this log makes sure a reminder is never sent twice.
create table public.reminder_log (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  local_date   date not null,
  task_count   int not null,
  sent_at      timestamptz not null default now(),
  primary key (workspace_id, user_id, local_date)
);
alter table public.reminder_log enable row level security;  -- no policies: only the server can touch it
revoke all on public.reminder_log from anon, authenticated;

-- Who should get a morning email right now: people whose workspace clock reads 8 o'clock, who have open tasks
-- due today or overdue assigned to them, who haven't turned the email off, and who haven't had today's email.
-- `at` is a parameter so the tests can pretend it's any time of day.
create function public.reminders_due(at timestamptz default now())
returns table (workspace_id uuid, workspace_name text, user_id uuid, email text, local_date date, tasks jsonb)
language sql stable security definer set search_path = '' as $$
  select w.id, w.name, m.user_id, m.email, (at at time zone w.timezone)::date,
         jsonb_agg(jsonb_build_object('title', t.title, 'due_on', t.due_on,
                   'overdue', t.due_on < (at at time zone w.timezone)::date,
                   'contact', c.name) order by t.due_on, t.created_at)
  from public.workspaces w
  join public.members m on m.workspace_id = w.id and m.daily_digest
  join public.tasks t on t.workspace_id = w.id and t.assignee_id = m.user_id
       and t.done_at is null and t.due_on <= (at at time zone w.timezone)::date
  left join public.contacts c on c.id = t.contact_id
  where extract(hour from (at at time zone w.timezone)) = 8
    and not exists (select 1 from public.reminder_log r
                    where r.workspace_id = w.id and r.user_id = m.user_id
                      and r.local_date = (at at time zone w.timezone)::date)
  group by w.id, w.name, m.user_id, m.email;
$$;
revoke execute on function public.reminders_due(timestamptz) from public, anon, authenticated;

-- New workspaces start in the creator's own timezone (the app sends the browser's), so 8 am means 8 am for them.
drop function public.create_workspace(text, text);
create function public.create_workspace(ws_name text, ws_currency text default 'USD', ws_timezone text default 'UTC')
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
  insert into public.workspaces (name, created_by, currency, timezone)
    values (btrim(ws_name), uid, upper(coalesce(nullif(btrim(ws_currency), ''), 'USD')),
            case when public.valid_timezone(ws_timezone) then ws_timezone else 'UTC' end)
    returning * into ws;
  insert into public.members (workspace_id, user_id, role, email) values (ws.id, uid, 'owner', coalesce(em, ''));
  return ws;
end;
$$;
revoke execute on function public.create_workspace(text, text, text) from public, anon;
grant execute on function public.create_workspace(text, text, text) to authenticated;
