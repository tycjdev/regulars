-- M9: how much chat history is kept. Three settings, in the database rather than the code, so a business running its
-- own copy changes numbers, not code:
--   chats_per_person   each person keeps their most recent N chats per workspace; a new one replaces the oldest
--   messages_per_chat  a chat holds at most N messages (a question and its answer are 2); then start a new chat
--   chat_days          chats not used for N days are deleted every night (null = keep until the person deletes them)
-- The crm.tycj.dev demo keeps 10 chats, 50 messages each, for 10 days.

alter table public.ai_settings
  add column chats_per_person  int not null default 10 check (chats_per_person between 1 and 1000),
  add column messages_per_chat int not null default 50 check (messages_per_chat between 2 and 1000),
  add column chat_days         int          default 10 check (chat_days is null or chat_days between 1 and 3650);

-- The rules the page shows people. Anyone signed in may read them; nobody can change them through the API.
create function public.ai_chat_rules()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('chats', s.chats_per_person, 'messages', s.messages_per_chat, 'days', s.chat_days) from public.ai_settings s;
$$;
revoke execute on function public.ai_chat_rules() from public, anon;
grant execute on function public.ai_chat_rules() to authenticated, service_role;

-- A new chat replaces the person's oldest ones once they're at their limit (instead of refusing).
drop trigger ai_chats_limit on public.ai_chats;
drop function public.limit_ai_chats();
create function public.keep_recent_ai_chats()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  keep int := (select s.chats_per_person from public.ai_settings s);
begin
  delete from public.ai_chats c where c.id in (
    select x.id from public.ai_chats x
    where x.workspace_id = new.workspace_id and x.user_id = new.user_id
    order by x.updated_at desc
    offset keep - 1);
  return new;
end;
$$;
create trigger ai_chats_keep_recent before insert on public.ai_chats for each row execute function public.keep_recent_ai_chats();

-- A full chat takes no more messages.
create function public.limit_ai_messages()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.ai_messages m where m.chat_id = new.chat_id) >= (select s.messages_per_chat from public.ai_settings s) then
    raise exception 'This chat is full. Start a new chat to keep going.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger ai_messages_limit before insert on public.ai_messages for each row execute function public.limit_ai_messages();

-- Nightly: delete chats nobody has used for chat_days days (their messages go with them).
create function public.clean_old_ai_chats()
returns int language plpgsql security definer set search_path = '' as $$
declare
  days int := (select s.chat_days from public.ai_settings s);
  n int;
begin
  if days is null then return 0; end if;
  delete from public.ai_chats c where c.updated_at < now() - make_interval(days => days);
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.clean_old_ai_chats() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('regulars-clean-ai-chats', '30 3 * * *', 'select public.clean_old_ai_chats()');
  end if;
end;
$$;
