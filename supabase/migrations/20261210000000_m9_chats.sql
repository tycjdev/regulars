-- M9: saved "Ask Regulars" chats. Each person's chats are private to them (not even owners or admins can read
-- someone else's), kept until that person deletes them, and gone with the workspace.
-- Only the AI edge function writes chats and messages, after an answer succeeds; people can read and delete their own.

create table public.ai_chats (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  title        text not null check (char_length(title) between 1 and 120),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index ai_chats_owner_idx on public.ai_chats (workspace_id, user_id, updated_at desc);

create table public.ai_messages (
  id         bigint generated always as identity primary key,
  chat_id    uuid not null references public.ai_chats (id) on delete cascade,
  role       text not null check (role in ('user', 'assistant')),
  text       text not null check (char_length(text) between 1 and 4000),
  links      jsonb not null default '[]' check (jsonb_typeof(links) = 'array'),
  created_at timestamptz not null default now()
);
create index ai_messages_chat_idx on public.ai_messages (chat_id, id);

alter table public.ai_chats enable row level security;
alter table public.ai_messages enable row level security;

create policy "people read their own chats" on public.ai_chats
  for select to authenticated using (user_id = auth.uid() and public.is_member(workspace_id));
create policy "people delete their own chats" on public.ai_chats
  for delete to authenticated using (user_id = auth.uid() and public.is_member(workspace_id));
create policy "people read their own chat messages" on public.ai_messages
  for select to authenticated using (exists (
    select 1 from public.ai_chats c where c.id = chat_id and c.user_id = auth.uid() and public.is_member(c.workspace_id)));

revoke all on public.ai_chats, public.ai_messages from anon, authenticated;
grant select, delete on public.ai_chats to authenticated;
grant select on public.ai_messages to authenticated;

-- A person can keep up to 100 chats per workspace; past that, they delete some first.
create function public.limit_ai_chats()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.ai_chats c where c.workspace_id = new.workspace_id and c.user_id = new.user_id) >= 100 then
    raise exception 'You have 100 saved chats in this workspace. Delete a few to start a new one.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger ai_chats_limit before insert on public.ai_chats for each row execute function public.limit_ai_chats();

-- The person who leaves a workspace takes their chats with them.
create function public.drop_member_chats()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.ai_chats c where c.workspace_id = old.workspace_id and c.user_id = old.user_id;
  return old;
end;
$$;
create trigger members_drop_chats after delete on public.members for each row execute function public.drop_member_chats();
