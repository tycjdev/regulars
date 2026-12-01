-- M11 (part 3): the activity log keeps 90 days. Older entries are deleted every night, so a busy workspace's log
-- can't grow forever, and people's actions aren't kept longer than needed. The Activity page says so.
create function public.clean_old_audit()
returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  delete from public.audit_log where at < now() - interval '90 days';
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.clean_old_audit() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('regulars-clean-audit', '15 4 * * *', 'select public.clean_old_audit()');
  end if;
end;
$$;
