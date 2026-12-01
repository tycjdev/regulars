-- M11 (part 1): know when something breaks before a user tells you.
--   app_errors    one row per kind of error (its "fingerprint"), with a count and when it was first and last seen
--   report_error  the app reports an error here; anyone may call it, so it's capped and stores no secrets
--   alerts        an email the first time a new kind of error appears, and a short daily summary
-- Nobody reads these tables through the app: the owner gets the emails and can look in the Supabase dashboard.

create table public.ops_settings (
  id               int primary key default 1 check (id = 1),
  alert_email      text check (alert_email is null or position('@' in alert_email) > 1),   -- null: store errors, send nothing
  reports_per_day  int not null default 2000 check (reports_per_day between 0 and 100000),
  alerts_per_day   int not null default 20 check (alerts_per_day between 0 and 500)
);
insert into public.ops_settings default values;

create table public.app_errors (
  id          bigint generated always as identity primary key,
  fingerprint text not null unique,
  message     text not null,
  stack       text,
  page        text,
  release     text,
  user_agent  text,
  count       int not null default 1,
  first_seen  timestamptz not null default now(),
  last_seen   timestamptz not null default now()
);
create index app_errors_last_seen_idx on public.app_errors (last_seen desc);

create table public.ops_days (
  day     date primary key,
  reports int not null default 0,
  alerts  int not null default 0
);

alter table public.ops_settings enable row level security;
alter table public.app_errors   enable row level security;
alter table public.ops_days     enable row level security;
revoke all on public.ops_settings, public.app_errors, public.ops_days from anon, authenticated;

-- ---------------------------------------------------------------- sending an alert
-- Returns false (and sends nothing) when there's no alert address, no email key, or no web requests (the test database).
create function public.send_alert(subject text, html text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  dest text := (select s.alert_email from public.ops_settings s where s.id = 1);
  key  text;
begin
  if dest is null or to_regclass('vault.decrypted_secrets') is null or to_regnamespace('net') is null then
    return false;
  end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1' into key using 'resend_api_key';
  if key is null then return false; end if;
  execute 'select net.http_post(url := $1, headers := $2, body := $3)'
    using 'https://api.resend.com/emails',
          jsonb_build_object('Authorization', 'Bearer ' || key, 'Content-Type', 'application/json'),
          jsonb_build_object('from', 'Regulars alerts <alerts@mail.tycj.dev>', 'to', jsonb_build_array(dest),
                             'subject', left(subject, 150), 'html', html);
  return true;
end;
$$;

-- ---------------------------------------------------------------- reporting an error
create function public.report_error(fp text, msg text, stack text default null, page text default null,
                                    rel text default null, agent text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  cfg     public.ops_settings := (select s from public.ops_settings s where s.id = 1);
  today   date := (now() at time zone 'utc')::date;
  used    public.ops_days;
  is_new  boolean;
  f       text := left(btrim(coalesce(fp, '')), 200);
  m       text := left(btrim(coalesce(msg, '')), 500);
  -- the path only: whatever follows ? or # can carry tokens, so it's never stored
  p       text := left(split_part(split_part(coalesce(page, ''), '?', 1), '#', 1), 300);
begin
  if f = '' or m = '' then return; end if;
  insert into public.ops_days (day, reports) values (today, 1)
  on conflict (day) do update set reports = public.ops_days.reports + 1
  returning * into used;
  if used.reports > cfg.reports_per_day then return; end if;   -- a flood (or a bot) stops here

  insert into public.app_errors (fingerprint, message, stack, page, release, user_agent)
  values (f, m, left(stack, 4000), nullif(p, ''), left(rel, 40), left(agent, 300))
  on conflict (fingerprint) do update set count = public.app_errors.count + 1, last_seen = now(),
    message = excluded.message, page = coalesce(excluded.page, public.app_errors.page), release = coalesce(excluded.release, public.app_errors.release)
  returning (xmax = 0) into is_new;

  -- A new kind of error gets one email, up to the daily alert limit.
  if is_new and used.alerts < cfg.alerts_per_day then
    if public.send_alert('New error in Regulars: ' || m,
         '<p style="font:15px/1.5 sans-serif">A new kind of error just happened in Regulars.</p>'
         || '<p style="font:600 15px/1.5 sans-serif">' || public.html_escape(m) || '</p>'
         || '<p style="font:14px/1.5 sans-serif;color:#555">Page: ' || public.html_escape(coalesce(nullif(p, ''), 'unknown'))
         || '<br>Version: ' || public.html_escape(coalesce(rel, 'unknown')) || '</p>'
         || '<pre style="font:12px/1.4 monospace;background:#f4f6fb;padding:12px;white-space:pre-wrap">' || public.html_escape(left(coalesce(stack, ''), 1500)) || '</pre>') then
      update public.ops_days set alerts = alerts + 1 where day = today;
    end if;
  end if;
end;
$$;
revoke execute on function public.report_error(text, text, text, text, text, text) from public;
grant execute on function public.report_error(text, text, text, text, text, text) to anon, authenticated, service_role;
revoke execute on function public.send_alert(text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------- the daily summary
create function public.ops_summary()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  people bigint := 0;
begin
  -- Supabase's auth.users has created_at; the test database's stand-in doesn't, so this count is looked up at run time.
  if exists (select 1 from information_schema.columns where table_schema = 'auth' and table_name = 'users' and column_name = 'created_at') then
    execute 'select count(*) from auth.users where created_at > now() - interval ''1 day''' into people;
  end if;
  return jsonb_build_object(
    'errors_24h',      (select coalesce(sum(e.count), 0) from public.app_errors e where e.last_seen > now() - interval '1 day'),
    'new_kinds_24h',   (select count(*) from public.app_errors e where e.first_seen > now() - interval '1 day'),
    'top',             (select coalesce(jsonb_agg(jsonb_build_object('message', x.message, 'count', x.count) order by x.count desc), '[]')
                        from (select e.message, e.count from public.app_errors e where e.last_seen > now() - interval '1 day' order by e.count desc limit 5) x),
    'new_workspaces',  (select count(*) from public.workspaces w where w.created_at > now() - interval '1 day'),
    'new_people',      people);
end;
$$;

create function public.send_daily_summary()
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  s jsonb := public.ops_summary();
  rows text := '';
  t jsonb;
begin
  for t in select * from jsonb_array_elements(s->'top') loop
    rows := rows || '<li>' || public.html_escape(t->>'message') || ' <b>× ' || (t->>'count') || '</b></li>';
  end loop;
  return public.send_alert(
    'Regulars today: ' || (s->>'errors_24h') || ' errors, ' || (s->>'new_people') || ' new people',
    '<div style="font:15px/1.6 sans-serif"><p><b>Last 24 hours</b></p><ul>'
    || '<li>Errors: ' || (s->>'errors_24h') || ' (' || (s->>'new_kinds_24h') || ' new kinds)</li>'
    || '<li>New people: ' || (s->>'new_people') || '</li>'
    || '<li>New workspaces: ' || (s->>'new_workspaces') || '</li></ul>'
    || case when rows = '' then '<p>No errors. Nice.</p>' else '<p><b>Most frequent</b></p><ol>' || rows || '</ol>' end || '</div>');
end;
$$;
revoke execute on function public.ops_summary(), public.send_daily_summary() from public, anon, authenticated;

-- Old error rows and day counters are cleared after 30 days.
create function public.clean_ops()
returns void language sql security definer set search_path = '' as $$
  delete from public.app_errors where last_seen < now() - interval '30 days';
  delete from public.ops_days where day < (now() at time zone 'utc')::date - 30;
$$;
revoke execute on function public.clean_ops() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('regulars-daily-summary', '0 0 * * *', 'select public.send_daily_summary()');   -- 8 am Manila
    perform cron.schedule('regulars-clean-ops', '45 3 * * *', 'select public.clean_ops()');
  end if;
end;
$$;
